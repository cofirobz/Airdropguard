// Opt-in, LIVE-NETWORK verification for Critical #4 — checks that
// production actually returns the security headers configured in
// project/public/_headers. This makes a real HTTP request to the live
// site, so it is NOT part of the normal build/test pipeline and must be
// run manually, and only after a deploy has actually gone out.
//
// Uses Node's built-in fetch only — no new dependency.
//
// Run with:
//   node scripts/security-headers-production.test.ts
// (from the project/ directory; requires Node 18+ for global fetch).

const REQUIRED_DOCUMENT_HEADERS: Record<string, string | RegExp> = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'x-frame-options': 'DENY',
  'content-security-policy': /default-src 'self' https: data: blob:/,
};

const URLS_TO_CHECK = [
  'https://airdropguard.com/',
  'https://airdropguard.com/articles/layer-2-airdrops-2026',
  // Asset filenames are content-hashed per build and change on every
  // deploy, so there is no fixed path to hard-code here reliably. Discover
  // one at runtime instead, from whatever the homepage actually references.
];

let passed = 0;
let failed = 0;

function check(name: string, condition: boolean, detail?: string): void {
  if (condition) {
    passed += 1;
    console.log(`ok - ${name}`);
  } else {
    failed += 1;
    console.error(`not ok - ${name}${detail ? ` (${detail})` : ''}`);
  }
}

function checkHeaders(url: string, headers: Headers): void {
  for (const [headerName, expected] of Object.entries(REQUIRED_DOCUMENT_HEADERS)) {
    const actual = headers.get(headerName);
    const matches =
      actual !== null &&
      (expected instanceof RegExp ? expected.test(actual) : actual === expected);
    check(
      `${url} -> ${headerName}`,
      matches,
      actual === null ? 'header missing' : `got "${actual}"`,
    );
  }
}

async function checkDocument(url: string): Promise<void> {
  try {
    const res = await fetch(url, { method: 'GET', redirect: 'follow' });
    check(`${url} -> HTTP 200`, res.status === 200, `got HTTP ${res.status}`);
    checkHeaders(url, res.headers);

    if (url === URLS_TO_CHECK[0]) {
      // Discover one real hashed asset path from the homepage HTML so a
      // static asset gets checked too, without hard-coding a filename that
      // will go stale on the next build.
      const html = await res.clone().text().catch(() => '');
      const assetMatch = html.match(/\/assets\/[\w.-]+\.js/);
      if (assetMatch) {
        const assetUrl = new URL(assetMatch[0], url).toString();
        const assetRes = await fetch(assetUrl, { method: 'GET' });
        check(`${assetUrl} -> HTTP 200`, assetRes.status === 200, `got HTTP ${assetRes.status}`);
        check(
          `${assetUrl} -> x-frame-options`,
          assetRes.headers.get('x-frame-options') === 'DENY',
          `got "${assetRes.headers.get('x-frame-options')}"`,
        );
        check(
          `${assetUrl} -> cache-control is immutable`,
          (assetRes.headers.get('cache-control') || '').includes('immutable'),
          `got "${assetRes.headers.get('cache-control')}"`,
        );
      } else {
        console.warn(`(skipped asset check — no hashed /assets/*.js reference found in ${url})`);
      }
    }
  } catch (err) {
    check(`${url} -> reachable`, false, (err as Error).message);
  }
}

for (const url of URLS_TO_CHECK) {
  await checkDocument(url);
}

console.log(`\n${passed} passed, ${failed} failed, ${passed + failed} total`);
if (failed > 0) {
  process.exitCode = 1;
}
