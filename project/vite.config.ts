import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';
import { SITEMAP_BASE_URL, STATIC_SITEMAP_ROUTES } from './scripts/sitemap.config.mjs';
import { getArticleSeo, type ArticleSeoKey } from './src/lib/articleSeo';
import { homeSeoTitle, canonicalFromPath, SEO_SITE_NAME, SEO_SITE_URL } from './src/lib/seo';
import { DEFAULT_ARTICLE_TRUST_PROFILES } from './src/lib/articleTrust';

type AirdropRecord = Record<string, unknown> & {
  slug?: string;
  updated_at?: string;
};

type AffiliateRecord = {
  slug?: string;
  created_at?: string;
};

const NEGATIVE_STATE_VALUES = new Set([
  'rejected',
  'blacklisted',
  'hidden',
  'archived',
  'pending',
  'under_review',
  'draft',
  'replaced_demo',
  'scam_alert',
]);

const NEGATIVE_STATE_FIELDS = ['review_status', 'listing_state', 'status', 'visibility'];
const NEGATIVE_BOOL_FIELDS = [
  'is_hidden',
  'hidden',
  'is_archived',
  'archived',
  'is_blacklisted',
  'blacklisted',
  'is_rejected',
  'rejected',
];

function toLowerString(value: unknown): string {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function isTrue(value: unknown): boolean {
  return value === true || value === 1 || value === '1' || value === 'true';
}

function isNotDemo(value: unknown): boolean {
  return value !== true;
}

function isRealLiveAirdrop(row: AirdropRecord): boolean {
  if (!row.slug || typeof row.slug !== 'string') return false;

  if ('is_demo' in row && !isNotDemo(row.is_demo)) return false;

  for (const field of NEGATIVE_STATE_FIELDS) {
    if (!(field in row)) continue;
    const value = toLowerString(row[field]);
    if (value && NEGATIVE_STATE_VALUES.has(value)) return false;
  }

  for (const field of NEGATIVE_BOOL_FIELDS) {
    if (!(field in row)) continue;
    if (isTrue(row[field])) return false;
  }

  return true;
}

function normalizeAirdrops(rows: AirdropRecord[]): Array<{ slug: string; updated_at: string }> {
  const seen = new Set<string>();
  const out: Array<{ slug: string; updated_at: string }> = [];

  for (const row of rows) {
    if (!isRealLiveAirdrop(row)) continue;
    const slug = String(row.slug).trim();
    if (!slug || seen.has(slug)) continue;
    seen.add(slug);
    out.push({ slug, updated_at: typeof row.updated_at === 'string' ? row.updated_at : '' });
  }

  return out;
}

function buildSitemapXml(
  airdropSlugs: Array<{ slug: string; updated_at: string }>,
  affiliateSlugs: Array<{ slug: string; created_at: string }>
): string {
  const today = new Date().toISOString().split('T')[0];

  const entries = [
    ...STATIC_SITEMAP_ROUTES.map(
      (p) =>
        `<url>
<loc>${SITEMAP_BASE_URL}${p.path}</loc>
<changefreq>${p.changefreq}</changefreq>
<priority>${p.priority}</priority>
</url>`
    ),
    ...airdropSlugs.map((a) => {
      const lastmod = a.updated_at ? a.updated_at.split('T')[0] : today;
      return `<url>
<loc>${SITEMAP_BASE_URL}/airdrop/${a.slug}</loc>
<lastmod>${lastmod}</lastmod>
<changefreq>weekly</changefreq>
<priority>0.8</priority>
</url>`;
    }),
    ...affiliateSlugs.map((a) => {
      const lastmod = a.created_at ? a.created_at.split('T')[0] : today;
      return `<url>
<loc>${SITEMAP_BASE_URL}/tools/${a.slug}</loc>
<lastmod>${lastmod}</lastmod>
<changefreq>weekly</changefreq>
<priority>0.7</priority>
</url>`;
    }),
  ].join('\n\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">

${entries}

</urlset>`;
}

function getEnvValue(envContent: string, key: string) {
  return (
    envContent.match(new RegExp(`^${key}=(.+)$`, 'm'))?.[1]?.trim() ||
    process.env[key] ||
    ''
  ).replace(/^["']|["']$/g, '');
}

function sitemapGeneratorPlugin() {
  return {
    name: 'sitemap-generator',
    apply: 'build' as const,
    async closeBundle() {
      const distSitemap = path.resolve(__dirname, 'dist/sitemap.xml');
      const envPath = path.resolve(__dirname, '.env');
      const envContent = fs.existsSync(envPath) ? fs.readFileSync(envPath, 'utf8') : '';

      const supabaseUrl = getEnvValue(envContent, 'VITE_SUPABASE_URL');
      const anonKey = getEnvValue(envContent, 'VITE_SUPABASE_ANON_KEY');

      let airdrops: Array<{ slug: string; updated_at: string }> = [];
      let affiliates: Array<{ slug: string; created_at: string }> = [];

      if (supabaseUrl && anonKey) {
        try {
          const res = await fetch(
            `${supabaseUrl}/rest/v1/airdrops?select=*&order=updated_at.desc.nullslast`,
            {
              headers: {
                apikey: anonKey,
                Authorization: `Bearer ${anonKey}`,
              },
            }
          );

          if (res.ok) {
            const rows = (await res.json()) as AirdropRecord[];
            airdrops = normalizeAirdrops(rows);
          } else {
            console.warn(`[sitemap] Supabase returned ${res.status} — static pages only.`);
          }

          const affiliateRes = await fetch(
            `${supabaseUrl}/rest/v1/affiliate_links_public?select=slug,created_at&order=created_at.desc.nullslast`,
            {
              headers: {
                apikey: anonKey,
                Authorization: `Bearer ${anonKey}`,
              },
            }
          );

          if (affiliateRes.ok) {
            const affiliateRows = (await affiliateRes.json()) as AffiliateRecord[];
            const seen = new Set<string>();
            affiliates = affiliateRows
              .filter((row) => typeof row.slug === 'string' && row.slug.trim().length > 0)
              .map((row) => ({
                slug: String(row.slug).trim(),
                created_at: typeof row.created_at === 'string' ? row.created_at : '',
              }))
              .filter((row) => {
                if (seen.has(row.slug)) return false;
                seen.add(row.slug);
                return true;
              });
          } else {
            console.warn(`[sitemap] Affiliate fetch returned ${affiliateRes.status} — skipping tool URLs.`);
          }
        } catch (e) {
          console.warn(`[sitemap] Could not fetch dynamic sitemap content: ${e} — static pages only.`);
        }
      } else {
        console.warn('[sitemap] No Supabase credentials found — static pages only.');
      }

      fs.mkdirSync(path.dirname(distSitemap), { recursive: true });
      fs.writeFileSync(distSitemap, buildSitemapXml(airdrops, affiliates), 'utf8');
      console.log(
        `[sitemap] Generated with ${airdrops.length} airdrop URL(s) and ${affiliates.length} tool URL(s) → dist/sitemap.xml`
      );
    },
  };
}

// ── Critical #5, Finding 1, Phase 2A: static initial-HTML SEO ────────────────
//
// This app is a pure client-side SPA (see project/src/main.tsx +
// project/public/_redirects). Every route previously received the exact
// same static index.html, so a non-JS crawler/social-preview bot saw only
// the generic <title> and no route-specific canonical/description/OG/
// Twitter metadata (Stage A intentionally removed the old, WRONG duplicate
// static tags rather than leaving them; this phase adds back CORRECT,
// per-route ones without reintroducing that duplication).
//
// Homepage and the 4 known article routes get their own real, distinct
// index.html files with the correct metadata baked in. Every other route
// (including /airdrop/:slug, which Phase 2B will handle separately) falls
// back to `app-shell.html` — a byte-identical copy of the generic,
// route-agnostic shell — so an unmatched route never inherits the
// homepage's or an article's specific metadata.
//
// Every prerendered tag is marked `data-seo-prerendered="true"` and is
// removed by project/src/main.tsx before React mounts, so
// react-helmet-async's own tags become the sole copy once the app
// hydrates — see main.tsx for why this is required (Helmet has no
// awareness of tags it did not itself render, so without this removal
// step the correct prerendered tag and Helmet's own correct tag would
// coexist as two DOM nodes).

type StaticSeoRoute = {
  requestPath: string;
  outputPath: string; // relative to dist/
  title: string;
  description: string;
  canonical: string;
  type: 'website' | 'article';
};

function fullTitleFor(title: string): string {
  return title.includes(SEO_SITE_NAME) ? title : `${title} | ${SEO_SITE_NAME}`;
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const STATIC_ARTICLE_ROUTES: Array<{ key: ArticleSeoKey; requestPath: string }> = [
  { key: 'verify-crypto-airdrops-safely-2026', requestPath: '/articles/how-to-verify-crypto-airdrops-safely-2026' },
  { key: 'best-ai-airdrop-scanner-tools', requestPath: '/articles/best-ai-airdrop-scanner-tools' },
  { key: 'crypto-airdrop-scam-detection-guide', requestPath: '/articles/crypto-airdrop-scam-detection-guide' },
  { key: 'layer-2-airdrops-2026', requestPath: '/articles/layer-2-airdrops-2026' },
];

function buildStaticSeoRoutes(): StaticSeoRoute[] {
  const routes: StaticSeoRoute[] = [
    {
      requestPath: '/',
      outputPath: 'index.html',
      title: homeSeoTitle(),
      description:
        'Stop wasting time on scam airdrops. Find high-quality crypto opportunities in seconds with AI analysis, human verification and wallet safety intelligence.',
      canonical: canonicalFromPath('/'),
      type: 'website',
    },
  ];

  for (const { key, requestPath } of STATIC_ARTICLE_ROUTES) {
    const seo = getArticleSeo(key);
    // layer-2-airdrops-2026 has no static `title` in articleSeo.ts by design
    // (its title is admin-editable via article_verification_profiles, so a
    // static copy here would risk becoming a second, stale source of
    // truth — see articleSeo.ts). The build has no Supabase credentials
    // (confirmed: the sitemap generator above already logs this), so the
    // best it can do is fall back to the same static default the app
    // itself falls back to before a live profile loads
    // (DEFAULT_ARTICLE_TRUST_PROFILES). This is a disclosed, narrow
    // limitation: if the title is ever edited in the DB, only this
    // pre-hydration raw-HTML title would lag until the next deploy — the
    // hydrated page (what every real visitor and JS-executing crawler
    // sees) is unaffected and always reflects the live value.
    const title =
      seo.title ?? DEFAULT_ARTICLE_TRUST_PROFILES.find((p) => p.articleKey === key)?.title ?? SEO_SITE_NAME;

    routes.push({
      requestPath,
      outputPath: `${requestPath.replace(/^\//, '')}/index.html`,
      title,
      description: seo.description,
      canonical: seo.canonical,
      type: 'article',
    });
  }

  return routes;
}

function injectSeoIntoHtml(html: string, route: StaticSeoRoute): string {
  const fullTitle = fullTitleFor(route.title);
  const ogImage = `${SEO_SITE_URL}/airdrop_guards.png`;

  const tags = [
    `<meta name="description" content="${escapeHtmlAttr(route.description)}" data-seo-prerendered="true" />`,
    `<meta name="robots" content="index,follow,max-image-preview:large" data-seo-prerendered="true" />`,
    `<link rel="canonical" href="${escapeHtmlAttr(route.canonical)}" data-seo-prerendered="true" />`,
    `<meta property="og:site_name" content="${SEO_SITE_NAME}" data-seo-prerendered="true" />`,
    `<meta property="og:title" content="${escapeHtmlAttr(fullTitle)}" data-seo-prerendered="true" />`,
    `<meta property="og:description" content="${escapeHtmlAttr(route.description)}" data-seo-prerendered="true" />`,
    `<meta property="og:image" content="${ogImage}" data-seo-prerendered="true" />`,
    `<meta property="og:url" content="${escapeHtmlAttr(route.canonical)}" data-seo-prerendered="true" />`,
    `<meta property="og:type" content="${route.type}" data-seo-prerendered="true" />`,
    `<meta name="twitter:card" content="summary_large_image" data-seo-prerendered="true" />`,
    `<meta name="twitter:title" content="${escapeHtmlAttr(fullTitle)}" data-seo-prerendered="true" />`,
    `<meta name="twitter:description" content="${escapeHtmlAttr(route.description)}" data-seo-prerendered="true" />`,
    `<meta name="twitter:image" content="${ogImage}" data-seo-prerendered="true" />`,
    `<meta name="twitter:url" content="${escapeHtmlAttr(route.canonical)}" data-seo-prerendered="true" />`,
  ].join('\n  ');

  return html.replace(/<title>[^<]*<\/title>/, `<title>${escapeHtmlAttr(fullTitle)}</title>\n  ${tags}`);
}

function staticSeoGeneratorPlugin() {
  return {
    name: 'static-seo-generator',
    apply: 'build' as const,
    closeBundle() {
      const distDir = path.resolve(__dirname, 'dist');
      const baseHtml = fs.readFileSync(path.resolve(distDir, 'index.html'), 'utf8');
      const routes = buildStaticSeoRoutes();

      // Generic fallback shell: byte-identical to the plain build output,
      // no route-specific tags. This becomes the wildcard _redirects
      // target so every unmatched route keeps today's already-correct
      // (Stage A) behavior — no route-specific metadata, no duplication.
      fs.writeFileSync(path.resolve(distDir, 'app-shell.html'), baseHtml, 'utf8');

      for (const route of routes) {
        const outputPath = path.resolve(distDir, route.outputPath);
        fs.mkdirSync(path.dirname(outputPath), { recursive: true });
        fs.writeFileSync(outputPath, injectSeoIntoHtml(baseHtml, route), 'utf8');
      }

      // Cloudflare Pages follows _redirects rules even when a static file
      // exists at the exact matching path — a wildcard rule does not
      // implicitly yield to a more specific static asset. Explicit,
      // higher-precedence rules for each known static route are therefore
      // required; without them the wildcard below would swallow every one
      // of them and serve the generic shell instead of the real file.
      const explicitRules = routes.map((route) => `${route.requestPath}  /${route.outputPath}  200`).join('\n');
      const redirectsContent = `${explicitRules}\n/*  /app-shell.html  200\n`;
      fs.writeFileSync(path.resolve(distDir, '_redirects'), redirectsContent, 'utf8');

      console.log(
        `[static-seo] Generated ${routes.length} static SEO route(s) + app-shell.html fallback; rewrote _redirects`
      );
    },
  };
}

export default defineConfig({
  plugins: [react(), sitemapGeneratorPlugin(), staticSeoGeneratorPlugin()],

  build: {
    target: 'es2020',
    cssCodeSplit: true,
    sourcemap: false,
    minify: 'esbuild',
    chunkSizeWarningLimit: 700,
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ['react', 'react-dom', 'react-router-dom'],
          supabase: ['@supabase/supabase-js'],
          helmet: ['react-helmet-async'],
          icons: ['lucide-react'],
        },
      },
    },
  },
});