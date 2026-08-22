// Standalone regression test for Critical #5, Stage A:
//   1. Finding 3 — a scam_alert listing's detail page must be noindex,
//      derived from the same shared classification helper used elsewhere
//      (isScamAlertListing), not a re-implemented check.
//   2. Finding 2 — the static shell (project/index.html) must no longer
//      define its own canonical/description/og:*/twitter:* tags, since
//      every route's <SEO> component (react-helmet-async) already renders
//      these; a static duplicate was causing two conflicting tags to
//      coexist in the DOM after hydration.
//
// No test framework is installed in this repository, so this is a minimal,
// dependency-free script that imports the real functions from
// src/lib/utils.ts directly, and reads the real project/index.html file —
// it does not reimplement or simulate either behaviour. No live network or
// browser calls are made (the post-hydration DOM check for this fix was
// instead performed manually via a live Playwright session, since adding
// a browser-automation dependency to this repo was out of scope).
//
// Run with:
//   node scripts/critical5-seo-regression.test.ts
// (from the project/ directory; requires Node 23.6+/24+ for built-in
//  TypeScript type stripping).

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { isScamAlertListing, isListingVerified } from '../src/lib/utils.ts';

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

// ── Finding 3: scam-alert noindex, via the shared classification helper ──

test('A: listing_state=scam_alert -> isScamAlertListing() === true (the value AirdropDetailPage passes as noindex)', () => {
  const listing = { opportunity_type: null, listing_state: 'scam_alert' as const, category: [], human_verified: false };
  assert.equal(isScamAlertListing(listing), true);
});

test('A: listing_state=scam_alert (mixed case/whitespace) -> isScamAlertListing() === true', () => {
  const listing = { opportunity_type: null, listing_state: ' Scam_Alert ', category: [], human_verified: false };
  assert.equal(isScamAlertListing(listing), true);
});

test('B: listing_state=verified + human_verified=true -> isScamAlertListing() === false (noindex must stay false)', () => {
  const listing = { opportunity_type: null, listing_state: 'verified' as const, category: [], human_verified: true };
  assert.equal(isScamAlertListing(listing), false);
  assert.equal(isListingVerified(listing), true);
});

test('B: listing_state=under_review -> isScamAlertListing() === false (normal, non-scam listing unaffected)', () => {
  const listing = { opportunity_type: null, listing_state: 'under_review' as const, category: [], human_verified: false };
  assert.equal(isScamAlertListing(listing), false);
});

// Confirms AirdropDetailPage.tsx imports and calls the shared helper by
// name, rather than a re-implemented inline listing_state check.
test('C: AirdropDetailPage.tsx sources noindex from the shared isScamAlertListing() helper', () => {
  const __dirname = dirname(fileURLToPath(import.meta.url));
  const source = readFileSync(join(__dirname, '../src/pages/AirdropDetailPage.tsx'), 'utf8');
  assert.match(source, /import\s*\{[^}]*\bisScamAlertListing\b[^}]*\}\s*from\s*['"]\.\.\/lib\/utils['"]/);
  assert.match(source, /noindex=\{isScamAlertListing\(airdrop\)\}/);
});

// ── Finding 2: no static duplicate SEO tags remain in project/index.html ──

const __dirname2 = dirname(fileURLToPath(import.meta.url));
const indexHtml = readFileSync(join(__dirname2, '../index.html'), 'utf8');

const REMOVED_STATIC_TAGS: Array<{ label: string; pattern: RegExp }> = [
  { label: 'meta name="description"', pattern: /<meta\s+name="description"/i },
  { label: 'link rel="canonical"', pattern: /<link\s+rel="canonical"/i },
  { label: 'meta property="og:title"', pattern: /<meta\s+property="og:title"/i },
  { label: 'meta property="og:description"', pattern: /<meta\s+property="og:description"/i },
  { label: 'meta property="og:type"', pattern: /<meta\s+property="og:type"/i },
  { label: 'meta property="og:url"', pattern: /<meta\s+property="og:url"/i },
  { label: 'meta property="og:image"', pattern: /<meta\s+property="og:image"/i },
  { label: 'meta name="twitter:card"', pattern: /<meta\s+name="twitter:card"/i },
  { label: 'meta name="twitter:title"', pattern: /<meta\s+name="twitter:title"/i },
  { label: 'meta name="twitter:description"', pattern: /<meta\s+name="twitter:description"/i },
  { label: 'meta name="twitter:image"', pattern: /<meta\s+name="twitter:image"/i },
];

for (const { label, pattern } of REMOVED_STATIC_TAGS) {
  test(`D: project/index.html no longer contains a static ${label} tag (SEO.tsx is the sole owner)`, () => {
    assert.equal(pattern.test(indexHtml), false, `found a static ${label} tag in index.html`);
  });
}

// Sanity: things that were NOT supposed to be removed must still be present.
test('E: project/index.html still has a <title> (kept as a DOM-singleton, non-duplicating pre-hydration fallback)', () => {
  assert.match(indexHtml, /<title>[^<]+<\/title>/);
});

test('E: project/index.html still has the static Organization/WebSite JSON-LD block (non-conflicting, not removed)', () => {
  assert.match(indexHtml, /"@type":\s*"Organization"/);
  assert.match(indexHtml, /"@type":\s*"WebSite"/);
});

test('E: project/index.html still has the gridinsoft-key verification meta tag (unrelated, not removed)', () => {
  assert.match(indexHtml, /<meta\s+name="gridinsoft-key"/i);
});

console.log(`\n${passed} passed, ${failed} failed, ${passed + failed} total`);
if (failed > 0) {
  process.exitCode = 1;
}
