// Standalone regression test for Critical #3 — an article's "Official
// Sources" panel must never present AirdropGuard's own domain/social
// account as if it were the article subject's independent, external
// verification source.
//
// No test framework is installed in this repository, so this is a minimal,
// dependency-free script that imports the real functions from
// src/lib/articleTrust.ts directly and asserts on their real behaviour —
// it does not reimplement or simulate the guard logic. No live network
// calls are made.
//
// Run with:
//   node scripts/article-sources-regression.test.ts
// (from the project/ directory; requires Node 23.6+/24+ for built-in
//  TypeScript type stripping).

import assert from 'node:assert/strict';
import {
  DEFAULT_ARTICLE_TRUST_PROFILES,
  sourceLinks,
  type ArticleTrustProfile,
} from '../src/lib/articleTrust.ts';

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

function isSelfReferentialHref(href: string): boolean {
  return (
    href.includes('airdropguard.com') ||
    href.toLowerCase().includes('dropguardai')
  );
}

// ── A: no default profile's sourceLinks() output may contain a self-reference ──
for (const profile of DEFAULT_ARTICLE_TRUST_PROFILES) {
  test(`A: sourceLinks(${profile.articleKey}) contains no AirdropGuard self-reference`, () => {
    const links = sourceLinks(profile);
    for (const link of links) {
      assert.equal(
        isSelfReferentialHref(link.href),
        false,
        `sourceLinks(${profile.articleKey}) exposed a self-referential source: ${link.label} -> ${link.href}`,
      );
    }
  });
}

// ── B: explicit self-referential variants must all be rejected by the guard ──
function profileWithWebsite(href: string): ArticleTrustProfile {
  return {
    articleKey: 'test-profile',
    title: 'Test Profile',
    urlPath: '/articles/test-profile',
    publicationStatus: 'published',
    verificationStatus: 'human_reviewed',
    reviewedBy: 'Test',
    reviewedAt: null,
    lastUpdatedAt: null,
    estimatedReadMinutes: 5,
    sources: {
      officialDocsUrl: null,
      githubUrl: null,
      officialWebsiteUrl: href,
      officialXUrl: null,
      officialBlogUrl: null,
    },
  };
}

function profileWithX(href: string): ArticleTrustProfile {
  return {
    ...profileWithWebsite(''),
    sources: {
      officialDocsUrl: null,
      githubUrl: null,
      officialWebsiteUrl: null,
      officialXUrl: href,
      officialBlogUrl: null,
    },
  };
}

const SELF_REFERENTIAL_WEBSITE_VARIANTS = [
  'https://airdropguard.com',
  'https://www.airdropguard.com',
  'https://airdropguard.com/',
  'https://AIRDROPGUARD.COM',
  'https://airdropguard.com/articles/some-article',
  // Bypasses confirmed during final review and closed by this hardening pass:
  'https://airdropguard.com.', // trailing DNS-root "."
  'https://blog.airdropguard.com', // arbitrary subdomain
  'https://subdomain.airdropguard.com/path', // subdomain + path
  '//airdropguard.com', // protocol-relative
  'airdropguard.com', // no scheme at all
  'www.airdropguard.com', // no scheme, "www." prefix
  'https://AirDropGuard.com.', // mixed case + trailing dot together
];

for (const href of SELF_REFERENTIAL_WEBSITE_VARIANTS) {
  test(`B: officialWebsiteUrl=${JSON.stringify(href)} is excluded from sourceLinks()`, () => {
    const links = sourceLinks(profileWithWebsite(href));
    assert.equal(links.some((l) => l.label === 'Official Website'), false);
  });
}

const SELF_REFERENTIAL_X_VARIANTS = [
  'https://x.com/Dropguardai',
  'https://x.com/dropguardai',
  'https://x.com/Dropguardai/',
  'https://twitter.com/Dropguardai',
  // Bypasses confirmed during final review and closed by this hardening pass:
  'https://x.com/Dropguardai/status/123', // tweet permalink under the account
  'https://x.com/Dropguardai/anything', // any sub-path under the account
  'https://x.com/DROPGUARDAI', // uppercase handle
  'https://twitter.com/dropguardai/status/999', // twitter.com + sub-path
];

for (const href of SELF_REFERENTIAL_X_VARIANTS) {
  test(`B: officialXUrl=${JSON.stringify(href)} is excluded from sourceLinks()`, () => {
    const links = sourceLinks(profileWithX(href));
    assert.equal(links.some((l) => l.label === 'Official X Account'), false);
  });
}

// ── C: legitimate external sources must NOT be caught by the guard ──
const LEGITIMATE_WEBSITE_NEGATIVE_CONTROLS = [
  'https://ethereum.org',
  'https://example.com',
  // Must not be caught merely for containing "airdropguard.com" as a substring:
  'https://airdropguard.com.evil.com',
  'https://evilairdropguard.com',
];

for (const href of LEGITIMATE_WEBSITE_NEGATIVE_CONTROLS) {
  test(`C: officialWebsiteUrl=${JSON.stringify(href)} is preserved in sourceLinks() (negative control)`, () => {
    const links = sourceLinks(profileWithWebsite(href));
    const match = links.find((l) => l.label === 'Official Website');
    assert.ok(match, `expected a legitimate external Official Website link to survive the guard: ${href}`);
    assert.equal(match?.href, href);
  });
}

const LEGITIMATE_X_NEGATIVE_CONTROLS = [
  'https://x.com/SomeOtherAccount',
  'https://twitter.com/SomeOtherAccount/status/123',
  // Must not be caught merely for containing "dropguardai" as a substring:
  'https://x.com/dropguardaifoo',
  'https://x.com/foo-dropguardai',
];

for (const href of LEGITIMATE_X_NEGATIVE_CONTROLS) {
  test(`C: officialXUrl=${JSON.stringify(href)} is preserved in sourceLinks() (negative control)`, () => {
    const links = sourceLinks(profileWithX(href));
    const match = links.find((l) => l.label === 'Official X Account');
    assert.ok(match, `expected an unrelated X account to survive the guard: ${href}`);
    assert.equal(match?.href, href);
  });
}

// ── D: the four shipped default profiles must no longer expose the
//      specific self-referential values that were present before the fix ──
const AFFECTED_ARTICLE_KEYS = [
  'verify-crypto-airdrops-safely-2026',
  'best-ai-airdrop-scanner-tools',
  'crypto-airdrop-scam-detection-guide',
  'layer-2-airdrops-2026',
];

for (const articleKey of AFFECTED_ARTICLE_KEYS) {
  test(`D: ${articleKey}'s default profile has null officialWebsiteUrl/officialXUrl`, () => {
    const profile = DEFAULT_ARTICLE_TRUST_PROFILES.find((p) => p.articleKey === articleKey);
    assert.ok(profile, `expected a default profile for ${articleKey}`);
    assert.equal(profile?.sources.officialWebsiteUrl, null);
    assert.equal(profile?.sources.officialXUrl, null);
  });
}

console.log(`\n${passed} passed, ${failed} failed, ${passed + failed} total`);
if (failed > 0) {
  process.exitCode = 1;
}
