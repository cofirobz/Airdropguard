// Standalone regression test for Critical #5, Finding 1, Phase 2A:
// build-time static initial-HTML SEO for the homepage + 4 known article
// routes (vite.config.ts's staticSeoGeneratorPlugin).
//
// This tests the ACTUAL generated build artifacts in project/dist/ — not
// a reimplementation of the plugin's logic — so it must run AFTER
// `npm run build`. No test framework is installed in this repository, so
// this is a minimal, dependency-free script using only Node's built-in
// fs/path. No live network or browser calls are made.
//
// Run with:
//   npm run build && node scripts/critical5-phase2a-static-seo-regression.test.ts
// (from the project/ directory; requires Node 23.6+/24+ for built-in
//  TypeScript type stripping).

import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

let passed = 0;
let failed = 0;

function test(name: string, fn: () => void): void {
  try {
    fn();
    passed += 1;
    console.log(`ok - ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`not ok - ${name}`);
    console.error(`    ${(err as Error).message}`);
  }
}

const __dirname = dirname(fileURLToPath(import.meta.url));
const distDir = join(__dirname, '..', 'dist');

function readDist(relativePath: string): string {
  const fullPath = join(distDir, relativePath);
  if (!existsSync(fullPath)) {
    throw new Error(`expected dist file not found: ${relativePath} — did you run \`npm run build\` first?`);
  }
  return readFileSync(fullPath, 'utf8');
}

function stripHtmlComments(html: string): string {
  return html.replace(/<!--[\s\S]*?-->/g, '');
}

function countMatches(html: string, pattern: RegExp): number {
  const matches = stripHtmlComments(html).match(new RegExp(pattern, 'g'));
  return matches ? matches.length : 0;
}

// ══════════════════════ A: Homepage raw HTML ══════════════════════

const homeHtml = readDist('index.html');

test('A: dist/index.html contains the homepage title', () => {
  assert.match(homeHtml, /<title>AirdropGuard \| AI Crypto Airdrop Scanner &amp; Scam Protection<\/title>/);
});

test('A: dist/index.html contains the homepage description', () => {
  assert.match(
    homeHtml,
    /<meta name="description" content="Stop wasting time on scam airdrops\. Find high-quality crypto opportunities in seconds with AI analysis, human verification and wallet safety intelligence\." data-seo-prerendered="true" \/>/,
  );
});

test('A: dist/index.html contains canonical https://airdropguard.com/', () => {
  assert.match(homeHtml, /<link rel="canonical" href="https:\/\/airdropguard\.com\/" data-seo-prerendered="true" \/>/);
});

test('A: dist/index.html contains appropriate OG metadata (og:title, og:url, og:type=website)', () => {
  assert.match(homeHtml, /<meta property="og:title" content="AirdropGuard \| AI Crypto Airdrop Scanner &amp; Scam Protection" data-seo-prerendered="true" \/>/);
  assert.match(homeHtml, /<meta property="og:url" content="https:\/\/airdropguard\.com\/" data-seo-prerendered="true" \/>/);
  assert.match(homeHtml, /<meta property="og:type" content="website" data-seo-prerendered="true" \/>/);
});

// ══════════════════════ B: Article raw HTML ══════════════════════

const ARTICLE_FILES: Array<{ file: string; title: string; description: string; canonical: string }> = [
  {
    file: 'articles/how-to-verify-crypto-airdrops-safely-2026/index.html',
    title: 'How to Verify Crypto Airdrops Safely in 2026 | AirdropGuard',
    description:
      'Learn how to verify crypto airdrops safely in 2026 with a practical checklist, wallet safety rules, scam checks, and trusted research steps.',
    canonical: 'https://airdropguard.com/articles/how-to-verify-crypto-airdrops-safely-2026',
  },
  {
    file: 'articles/best-ai-airdrop-scanner-tools/index.html',
    title: 'Best AI Airdrop Scanner Tools | AirdropGuard',
    description:
      'Discover how to evaluate the best AI airdrop scanner tools with practical criteria for signal quality, scam detection, and wallet safety.',
    canonical: 'https://airdropguard.com/articles/best-ai-airdrop-scanner-tools',
  },
  {
    file: 'articles/crypto-airdrop-scam-detection-guide/index.html',
    title: 'Crypto Airdrop Scam Detection Guide | AirdropGuard',
    description:
      'Learn how to detect crypto airdrop scams with practical checks, wallet safety warnings, and a beginner-friendly risk workflow.',
    canonical: 'https://airdropguard.com/articles/crypto-airdrop-scam-detection-guide',
  },
  {
    file: 'articles/layer-2-airdrops-2026/index.html',
    // Static fallback title (DEFAULT_ARTICLE_TRUST_PROFILES) — see the
    // documented Layer-2 DB-title limitation in vite.config.ts and the
    // final report. The hydrated page still reflects the live DB title.
    title: 'Ethereum Layer 2 Airdrops in 2026: Security, ROI and Risk Framework | AirdropGuard',
    description:
      'Security-first strategy guide for Ethereum Layer 2 airdrops in 2026, with transparent verification and review provenance.',
    canonical: 'https://airdropguard.com/articles/layer-2-airdrops-2026',
  },
];

function escapeForRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/&/g, '&amp;');
}

for (const article of ARTICLE_FILES) {
  const html = readDist(article.file);
  const titleEsc = escapeForRegex(article.title);
  const descEsc = escapeForRegex(article.description);
  const canonicalEsc = escapeForRegex(article.canonical);

  test(`B: dist/${article.file} contains the correct article title`, () => {
    assert.match(html, new RegExp(`<title>${titleEsc}</title>`));
  });

  test(`B: dist/${article.file} contains the correct description`, () => {
    assert.match(html, new RegExp(`<meta name="description" content="${descEsc}" data-seo-prerendered="true" />`));
  });

  test(`B: dist/${article.file} contains the correct canonical`, () => {
    assert.match(html, new RegExp(`<link rel="canonical" href="${canonicalEsc}" data-seo-prerendered="true" />`));
  });

  test(`B: dist/${article.file} contains the correct OG metadata`, () => {
    assert.match(html, new RegExp(`<meta property="og:title" content="${titleEsc}" data-seo-prerendered="true" />`));
    assert.match(html, new RegExp(`<meta property="og:url" content="${canonicalEsc}" data-seo-prerendered="true" />`));
    assert.match(html, /<meta property="og:type" content="article" data-seo-prerendered="true" \/>/);
  });

  test(`B: dist/${article.file} contains the correct Twitter metadata`, () => {
    assert.match(html, new RegExp(`<meta name="twitter:title" content="${titleEsc}" data-seo-prerendered="true" />`));
    assert.match(html, new RegExp(`<meta name="twitter:description" content="${descEsc}" data-seo-prerendered="true" />`));
  });
}

// ══════════════════════ C: Generic SPA fallback ══════════════════════

const fallbackHtml = readDist('app-shell.html');

test('C: dist/app-shell.html contains NO prerendered SEO tags at all', () => {
  assert.equal(countMatches(fallbackHtml, /data-seo-prerendered="true"/), 0);
});

test('C: dist/app-shell.html does not contain homepage-specific metadata', () => {
  assert.equal(fallbackHtml.includes('AI Crypto Airdrop Scanner'), false);
  assert.equal(fallbackHtml.includes('<link rel="canonical"'), false);
});

test('C: dist/app-shell.html does not contain any article-specific metadata', () => {
  for (const article of ARTICLE_FILES) {
    assert.equal(fallbackHtml.includes(article.title), false, `fallback shell unexpectedly contains "${article.title}"`);
  }
});

test('C: dist/app-shell.html still has the generic Stage A title, byte-identical to the untouched build output (unchanged fallback behaviour)', () => {
  assert.match(fallbackHtml, /<title>AirdropGuard \| Verified Crypto Airdrops & Wallet Safety Tools<\/title>/);
});

// ══════════════════════ D: Retained infrastructure present in every variant ══════════════════════

for (const [label, html] of [
  ['index.html', homeHtml],
  ['app-shell.html', fallbackHtml],
  ['articles/layer-2-airdrops-2026/index.html', readDist('articles/layer-2-airdrops-2026/index.html')],
] as const) {
  test(`D: dist/${label} retains gridinsoft-key, favicon, JSON-LD, and the module script tag`, () => {
    assert.match(html, /<meta name="gridinsoft-key"/);
    assert.match(html, /<link rel="icon"/);
    assert.match(html, /"@type":\s*"Organization"/);
    assert.match(html, /"@type":\s*"WebSite"/);
    assert.match(html, /<script type="module"[^>]*src="\/assets\/[^"]+\.js"/);
  });

  test(`D: dist/${label} has exactly one <title> tag (singleton, no duplication possible)`, () => {
    assert.equal(countMatches(html, /<title>/), 1);
  });
}

// ══════════════════════ Routing: _redirects ══════════════════════

const redirects = readDist('_redirects');

test('_redirects: explicit rules exist for / and all 4 article routes, before the wildcard fallback', () => {
  const lines = redirects.trim().split('\n');
  const wildcardIndex = lines.findIndex((l) => l.trim().startsWith('/*'));
  assert.ok(wildcardIndex !== -1, 'expected a wildcard fallback rule');
  assert.match(lines[wildcardIndex], /\/app-shell\.html\s+200/);

  const expectedPaths = [
    '/',
    '/articles/how-to-verify-crypto-airdrops-safely-2026',
    '/articles/best-ai-airdrop-scanner-tools',
    '/articles/crypto-airdrop-scam-detection-guide',
    '/articles/layer-2-airdrops-2026',
  ];
  for (const requestPath of expectedPaths) {
    const ruleIndex = lines.findIndex((l) => l.trim().startsWith(`${requestPath} `) || l.trim().startsWith(`${requestPath}\t`));
    assert.ok(ruleIndex !== -1, `expected an explicit _redirects rule for ${requestPath}`);
    assert.ok(ruleIndex < wildcardIndex, `expected the rule for ${requestPath} to appear before the wildcard fallback`);
  }
});

console.log(`\n${passed} passed, ${failed} failed, ${passed + failed} total`);
if (failed > 0) {
  process.exitCode = 1;
}
