// Standalone regression test for Critical #5, Finding 1, Phase 2A (retry —
// Option D architecture, after the Phase 2A v1 outage/revert).
//
// Phase 2A v1 (commit af1d6b6) caused a site-wide infinite redirect loop
// that ONLY manifested at the HTTP-routing layer — the original test only
// ever inspected files on disk and could not have caught it. This version
// has two parts:
//   A. File/structure checks (same style as before, extended with explicit
//      checks that the specific v1 failure pattern cannot exist).
//   B. A REAL HTTP-routing test, run against an actual `wrangler pages dev`
//      instance serving the real built dist/ output — the same Workers
//      runtime Cloudflare Pages itself uses — so redirect-loop behaviour
//      that a plain file-content check cannot see is exercised directly.
//
// This must run AFTER `npm run build`, and requires `wrangler` reachable
// via `npx` (no new permanent dependency is added — nothing here touches
// package.json/package-lock.json). If wrangler cannot be started, Part B
// is skipped with an explicit, loud warning rather than silently passing.
//
// Run with:
//   npm run build && node scripts/critical5-phase2a-static-seo-regression.test.ts
// (from the project/ directory; requires Node 23.6+/24+ for built-in
//  TypeScript type stripping).

import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { spawn, type ChildProcess } from 'node:child_process';

let passed = 0;
let failed = 0;
let skipped = 0;

async function test(name: string, fn: () => void | Promise<void>): Promise<void> {
  try {
    await fn();
    passed += 1;
    console.log(`ok - ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`not ok - ${name}`);
    console.error(`    ${(err as Error).message}`);
  }
}

function skip(name: string, reason: string): void {
  skipped += 1;
  console.warn(`skip - ${name} (${reason})`);
}

const __dirname = dirname(fileURLToPath(import.meta.url));
const projectDir = join(__dirname, '..');
const distDir = join(projectDir, 'dist');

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

function escapeForRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/&/g, '&amp;');
}

// ══════════════════════ PART A: FILE / STRUCTURE ══════════════════════

await test('A: dist/index.html exists and is NEVER overwritten with route-specific tags (remains the generic SPA fallback)', () => {
  const html = readDist('index.html');
  assert.equal(countMatches(html, /data-seo-prerendered="true"/), 0, 'dist/index.html must stay generic — it is the wildcard fallback target');
});

await test('A: dist/home.html exists with homepage-specific metadata', () => {
  const html = readDist('home.html');
  assert.match(html, /<title>AirdropGuard \| AI Crypto Airdrop Scanner &amp; Scam Protection<\/title>/);
  assert.match(html, /<link rel="canonical" href="https:\/\/airdropguard\.com\/" data-seo-prerendered="true" \/>/);
});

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
    title: 'Ethereum Layer 2 Airdrops in 2026: Security, ROI and Risk Framework | AirdropGuard',
    description:
      'Security-first strategy guide for Ethereum Layer 2 airdrops in 2026, with transparent verification and review provenance.',
    canonical: 'https://airdropguard.com/articles/layer-2-airdrops-2026',
  },
];

for (const article of ARTICLE_FILES) {
  const html = readDist(article.file);
  const titleEsc = escapeForRegex(article.title);
  const descEsc = escapeForRegex(article.description);
  const canonicalEsc = escapeForRegex(article.canonical);

  await test(`A: dist/${article.file} contains correct title/description/canonical/OG/Twitter`, () => {
    assert.match(html, new RegExp(`<title>${titleEsc}</title>`));
    assert.match(html, new RegExp(`<meta name="description" content="${descEsc}" data-seo-prerendered="true" />`));
    assert.match(html, new RegExp(`<link rel="canonical" href="${canonicalEsc}" data-seo-prerendered="true" />`));
    assert.match(html, new RegExp(`<meta property="og:title" content="${titleEsc}" data-seo-prerendered="true" />`));
    assert.match(html, new RegExp(`<meta property="og:url" content="${canonicalEsc}" data-seo-prerendered="true" />`));
    assert.match(html, new RegExp(`<meta name="twitter:title" content="${titleEsc}" data-seo-prerendered="true" />`));
  });

  await test(`A: dist/${article.file} has exactly one of each metadata tag (no duplication in the source file itself)`, () => {
    assert.equal(countMatches(html, /<link rel="canonical"/), 1);
    assert.equal(countMatches(html, /<meta name="description"/), 1);
    assert.equal(countMatches(html, /<meta property="og:title"/), 1);
    assert.equal(countMatches(html, /<meta property="og:url"/), 1);
    assert.equal(countMatches(html, /<meta name="twitter:title"/), 1);
  });
}

await test('A: no app-shell.html exists anywhere in dist/ (the exact v1 failure artifact)', () => {
  assert.equal(existsSync(join(distDir, 'app-shell.html')), false);
});

const redirects = readDist('_redirects');
const redirectLines = redirects.trim().split('\n').map((l) => l.trim()).filter(Boolean);

await test('A: the wildcard fallback rule is the ORIGINAL, unmodified `/*  /index.html  200` (byte-for-byte, not a new .html file)', () => {
  const wildcardLine = redirectLines.find((l) => l.startsWith('/*'));
  assert.ok(wildcardLine, 'expected a wildcard fallback rule');
  assert.match(wildcardLine as string, /^\/\*\s+\/index\.html\s+200$/);
});

await test('A: no _redirects rule points at "app-shell" in any form', () => {
  for (const line of redirectLines) {
    assert.equal(/app-shell/i.test(line), false, `unexpected app-shell reference: ${line}`);
  }
});

await test('A: every explicit rule (all rules except the trailing wildcard) appears BEFORE the wildcard', () => {
  const wildcardIndex = redirectLines.findIndex((l) => l.startsWith('/*'));
  assert.ok(wildcardIndex !== -1);
  assert.equal(wildcardIndex, redirectLines.length - 1, 'the wildcard must be the last rule so explicit rules take precedence');
});

await test('A: explicit rules exist for / and all 4 article routes, with structurally safe (non-recursive) targets', () => {
  const expectedRules: Array<{ path: string; targetPattern: RegExp }> = [
    { path: '/', targetPattern: /^\/home$/ }, // extensionless — verified via wrangler pages dev not to self-loop
    { path: '/articles/how-to-verify-crypto-airdrops-safely-2026', targetPattern: /^\/articles\/how-to-verify-crypto-airdrops-safely-2026\/index\.html$/ },
    { path: '/articles/best-ai-airdrop-scanner-tools', targetPattern: /^\/articles\/best-ai-airdrop-scanner-tools\/index\.html$/ },
    { path: '/articles/crypto-airdrop-scam-detection-guide', targetPattern: /^\/articles\/crypto-airdrop-scam-detection-guide\/index\.html$/ },
    { path: '/articles/layer-2-airdrops-2026', targetPattern: /^\/articles\/layer-2-airdrops-2026\/index\.html$/ },
  ];

  for (const { path: requestPath, targetPattern } of expectedRules) {
    const line = redirectLines.find((l) => l.startsWith(`${requestPath} `) || l.startsWith(`${requestPath}\t`));
    assert.ok(line, `expected an explicit rule for ${requestPath}`);
    const parts = (line as string).split(/\s+/).filter(Boolean);
    assert.equal(parts[0], requestPath);
    assert.match(parts[1], targetPattern, `rule target for ${requestPath} does not match the expected safe form: ${line}`);
    assert.equal(parts[2], '200');
    // None of these targets is the wildcard's own fallback target and none
    // is a bare, non-index-named flat .html file placed behind a wildcard
    // (the exact v1 defect) — each is either extensionless or a genuine
    // nested index.html, both empirically verified safe in Part B below.
    assert.notEqual(parts[1], '/app-shell.html');
  }
});

// ══════════════════════ PART B: REAL HTTP ROUTING (wrangler pages dev) ══════════════════════

const WRANGLER_PORT = 18789;
const BASE_URL = `http://localhost:${WRANGLER_PORT}`;

const REQUIRED_ROUTES = [
  '/',
  '/articles/how-to-verify-crypto-airdrops-safely-2026',
  '/articles/how-to-verify-crypto-airdrops-safely-2026/',
  '/articles/best-ai-airdrop-scanner-tools',
  '/articles/best-ai-airdrop-scanner-tools/',
  '/articles/crypto-airdrop-scam-detection-guide',
  '/articles/crypto-airdrop-scam-detection-guide/',
  '/articles/layer-2-airdrops-2026',
  '/articles/layer-2-airdrops-2026/',
  '/scam-alerts',
  '/pricing',
  '/wallet-checker',
  '/airdrop/fragmetric-mrtkg0gx',
];

async function fetchNoRedirect(url: string): Promise<Response> {
  return fetch(url, { redirect: 'manual' });
}

// Follows redirects manually (rather than trusting fetch's built-in
// follower) so we can detect a genuine infinite loop ourselves — a real
// loop would otherwise just hang or eventually throw a generic "too many
// redirects" error from the runtime, which is harder to attribute clearly.
async function traceRoute(path: string): Promise<{ finalStatus: number; hops: string[]; looped: boolean }> {
  let url = `${BASE_URL}${path}`;
  const seen = new Set<string>();
  const hops: string[] = [path];
  const MAX_HOPS = 5;

  for (let i = 0; i < MAX_HOPS; i++) {
    if (seen.has(url)) {
      return { finalStatus: -1, hops, looped: true };
    }
    seen.add(url);

    const res = await fetchNoRedirect(url);
    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      if (!location) return { finalStatus: res.status, hops, looped: false };
      const nextUrl = new URL(location, url).toString();
      if (nextUrl === url) {
        // A rule redirecting a URL to itself is a one-hop infinite loop.
        return { finalStatus: -1, hops: [...hops, location], looped: true };
      }
      url = nextUrl;
      hops.push(location);
      continue;
    }
    return { finalStatus: res.status, hops, looped: false };
  }
  return { finalStatus: -1, hops, looped: true };
}

async function isWranglerReady(): Promise<boolean> {
  try {
    const res = await fetch(`${BASE_URL}/`, { signal: AbortSignal.timeout(2000) });
    return res.status > 0;
  } catch {
    return false;
  }
}

async function waitForWrangler(proc: ChildProcess, timeoutMs: number): Promise<boolean> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (proc.exitCode !== null) return false;
    if (await isWranglerReady()) return true;
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}

// `npx wrangler pages dev` spawns a chain of child processes (npx -> the
// wrangler CLI -> workerd, the actual Workers runtime). On Windows,
// ChildProcess#kill() only signals the single spawned process, not its
// descendants, so a plain `.kill()` here reliably leaks a live workerd
// instance (and the whole chain above it) on every run. `taskkill /T`
// (Windows) / killing the process group (POSIX, via `detached: true` +
// killing the negative pid) terminates the entire tree.
function killProcessTree(proc: ChildProcess): void {
  if (proc.pid == null) return;
  if (process.platform === 'win32') {
    spawn('taskkill', ['/pid', String(proc.pid), '/T', '/F'], { stdio: 'ignore' });
  } else {
    try {
      process.kill(-proc.pid, 'SIGKILL');
    } catch {
      proc.kill('SIGKILL');
    }
  }
}

async function runHttpTests(): Promise<void> {
  let wrangler: ChildProcess | null = null;
  try {
    wrangler = spawn('npx', ['wrangler', 'pages', 'dev', 'dist', '--port', String(WRANGLER_PORT)], {
      cwd: projectDir,
      stdio: 'ignore',
      shell: true,
      detached: process.platform !== 'win32',
    });
  } catch (err) {
    skip('B: HTTP routing tests', `could not spawn wrangler: ${(err as Error).message}`);
    return;
  }

  const ready = await waitForWrangler(wrangler, 45000);
  if (!ready) {
    skip(
      'B: HTTP routing tests',
      'wrangler pages dev did not become ready within 45s — this environment could not run the real Cloudflare Pages routing simulation. THIS IS A LIMITATION, NOT A PASS: routing behaviour was NOT verified by this run.',
    );
    killProcessTree(wrangler);
    return;
  }

  try {
    for (const routePath of REQUIRED_ROUTES) {
      const { finalStatus, hops, looped } = await traceRoute(routePath);

      await test(`B: ${routePath} does not enter a redirect loop`, () => {
        assert.equal(looped, false, `redirect loop detected: ${hops.join(' -> ')}`);
      });

      await test(`B: ${routePath} resolves to HTTP 200 within <= 3 redirect hops (actual hops: ${hops.length - 1})`, () => {
        assert.equal(finalStatus, 200, `final status was ${finalStatus}, hop chain: ${hops.join(' -> ')}`);
        assert.ok(hops.length - 1 <= 3, `too many redirect hops (${hops.length - 1}): ${hops.join(' -> ')}`);
      });

      await test(`B: ${routePath} response body is non-empty`, async () => {
        const res = await fetch(`${BASE_URL}${routePath}`);
        const body = await res.text();
        assert.ok(body.length > 0, 'expected a non-empty response body');
      });
    }

    // Explicit no-self-redirect check, directly targeting the exact v1 defect.
    for (const routePath of ['/', '/articles/layer-2-airdrops-2026']) {
      await test(`B: ${routePath} — no redirect Location header ever points back to a previously-visited URL`, async () => {
        const { hops, looped } = await traceRoute(routePath);
        assert.equal(looped, false);
        const unique = new Set(hops);
        assert.equal(unique.size, hops.length, `a hop repeated a prior URL: ${hops.join(' -> ')}`);
      });
    }

    // Confirm the generic fallback is untouched: unrelated routes must
    // serve the SAME generic title as production today, never a homepage
    // or article's prerendered metadata.
    await test('B: /scam-alerts, /pricing and /airdrop/:slug all receive the generic fallback, not homepage/article metadata', async () => {
      for (const routePath of ['/scam-alerts', '/pricing', '/airdrop/fragmetric-mrtkg0gx']) {
        const res = await fetch(`${BASE_URL}${routePath}`);
        const body = await res.text();
        assert.equal(body.includes('data-seo-prerendered'), false, `${routePath} unexpectedly received prerendered metadata`);
      }
    });

    // Confirm no publicly-visible final URL ever exposes a raw .html path.
    await test('B: no required route\'s final URL exposes a raw .html path', async () => {
      for (const routePath of REQUIRED_ROUTES) {
        const { hops } = await traceRoute(routePath);
        const finalHop = hops[hops.length - 1];
        assert.equal(/\.html$/.test(finalHop), false, `${routePath} exposed a raw .html URL: ${finalHop}`);
      }
    });
  } finally {
    killProcessTree(wrangler);
  }
}

await runHttpTests();

console.log(`\n${passed} passed, ${failed} failed, ${skipped} skipped, ${passed + failed} total (+ ${skipped} skipped)`);
if (failed > 0) {
  process.exitCode = 1;
}
if (skipped > 0) {
  console.warn('\nWARNING: one or more test categories were SKIPPED, not passed. Do not treat a skip as a pass.');
}
