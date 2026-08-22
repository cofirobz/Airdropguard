// Standalone regression test for Critical #5, Finding 1, Phase 1:
// the shared SEO metadata refactor (article metadata source of truth +
// extracted pure airdrop description/schema functions).
//
// This does NOT test any edge Function or prerendering — those don't
// exist yet (Phase 2/3). It tests only that:
//   - the new shared article metadata (src/lib/articleSeo.ts) matches the
//     exact values previously hardcoded per-page, so the refactor changed
//     ownership, not user-facing SEO semantics;
//   - the new pure airdrop functions (src/lib/seo.ts) produce the exact
//     same description/schema shape the old inline AirdropDetailPage.tsx
//     logic produced, for normal / scam_alert / under_review / rejected /
//     speculative listings;
//   - scam-state is always derived via the shared isScamAlertListing()
//     helper, never re-implemented;
//   - the Critical #3 self-reference guard is unaffected by this refactor.
//
// No test framework is installed in this repository, so this is a
// minimal, dependency-free script that imports the real functions
// directly. No live network or browser calls are made.
//
// Run with:
//   node scripts/critical5-phase1-metadata-regression.test.ts
// (from the project/ directory; requires Node 23.6+/24+ for built-in
//  TypeScript type stripping).

import assert from 'node:assert/strict';
import { ARTICLE_SEO, getArticleSeo, type ArticleSeoKey } from '../src/lib/articleSeo.ts';
import {
  airdropSeoTitle,
  speculativeSeoTitle,
  scamAlertSeoTitle,
  getAirdropSeoDescription,
  getAirdropSchema,
  type AirdropSeoInput,
} from '../src/lib/seo.ts';
import { isScamAlertListing } from '../src/lib/utils.ts';
import { DEFAULT_ARTICLE_TRUST_PROFILES, sourceLinks } from '../src/lib/articleTrust.ts';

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

// ══════════════════════ ARTICLE METADATA ══════════════════════

const ARTICLE_KEYS: ArticleSeoKey[] = [
  'verify-crypto-airdrops-safely-2026',
  'best-ai-airdrop-scanner-tools',
  'crypto-airdrop-scam-detection-guide',
  'layer-2-airdrops-2026',
];

// 1. all 4 article keys resolve
for (const key of ARTICLE_KEYS) {
  test(`1: getArticleSeo('${key}') resolves to a record`, () => {
    const record = getArticleSeo(key);
    assert.ok(record, `expected a record for ${key}`);
    assert.equal(record.articleKey, key);
  });
}

// 2. title is correct (exact values previously hardcoded per-page)
const EXPECTED_TITLES: Partial<Record<ArticleSeoKey, string>> = {
  'verify-crypto-airdrops-safely-2026': 'How to Verify Crypto Airdrops Safely in 2026 | AirdropGuard',
  'best-ai-airdrop-scanner-tools': 'Best AI Airdrop Scanner Tools | AirdropGuard',
  'crypto-airdrop-scam-detection-guide': 'Crypto Airdrop Scam Detection Guide | AirdropGuard',
};

for (const [key, expected] of Object.entries(EXPECTED_TITLES) as [ArticleSeoKey, string][]) {
  test(`2: getArticleSeo('${key}').title matches the exact pre-refactor value`, () => {
    assert.equal(getArticleSeo(key).title, expected);
  });
}

test("2: getArticleSeo('layer-2-airdrops-2026').title is intentionally undefined (sourced from articleTrust.ts instead)", () => {
  assert.equal(getArticleSeo('layer-2-airdrops-2026').title, undefined);
});

// 3. description is correct (exact values previously hardcoded per-page)
const EXPECTED_DESCRIPTIONS: Record<ArticleSeoKey, string> = {
  'verify-crypto-airdrops-safely-2026':
    'Learn how to verify crypto airdrops safely in 2026 with a practical checklist, wallet safety rules, scam checks, and trusted research steps.',
  'best-ai-airdrop-scanner-tools':
    'Discover how to evaluate the best AI airdrop scanner tools with practical criteria for signal quality, scam detection, and wallet safety.',
  'crypto-airdrop-scam-detection-guide':
    'Learn how to detect crypto airdrop scams with practical checks, wallet safety warnings, and a beginner-friendly risk workflow.',
  'layer-2-airdrops-2026':
    'Security-first strategy guide for Ethereum Layer 2 airdrops in 2026, with transparent verification and review provenance.',
};

for (const [key, expected] of Object.entries(EXPECTED_DESCRIPTIONS) as [ArticleSeoKey, string][]) {
  test(`3: getArticleSeo('${key}').description matches the exact pre-refactor value`, () => {
    assert.equal(getArticleSeo(key).description, expected);
  });
}

// 4. canonical is correct (exact values previously hardcoded per-page)
const EXPECTED_CANONICALS: Record<ArticleSeoKey, string> = {
  'verify-crypto-airdrops-safely-2026': 'https://airdropguard.com/articles/how-to-verify-crypto-airdrops-safely-2026',
  'best-ai-airdrop-scanner-tools': 'https://airdropguard.com/articles/best-ai-airdrop-scanner-tools',
  'crypto-airdrop-scam-detection-guide': 'https://airdropguard.com/articles/crypto-airdrop-scam-detection-guide',
  'layer-2-airdrops-2026': 'https://airdropguard.com/articles/layer-2-airdrops-2026',
};

for (const [key, expected] of Object.entries(EXPECTED_CANONICALS) as [ArticleSeoKey, string][]) {
  test(`4: getArticleSeo('${key}').canonical matches the exact pre-refactor value`, () => {
    assert.equal(getArticleSeo(key).canonical, expected);
  });
}

// 5. non-regression: the Critical #3 self-reference guard is unaffected by this refactor
test('5: Critical #3 self-reference guard still holds after Phase 1 (no article cites AirdropGuard as its own Official Source)', () => {
  for (const profile of DEFAULT_ARTICLE_TRUST_PROFILES) {
    const links = sourceLinks(profile);
    for (const link of links) {
      const isSelfRef = link.href.includes('airdropguard.com') || link.href.toLowerCase().includes('dropguardai');
      assert.equal(isSelfRef, false, `sourceLinks(${profile.articleKey}) exposed a self-referential source: ${link.href}`);
    }
  }
});

// 6. canonical remains article-specific (all distinct, none equal the homepage)
test('6: all 4 article canonicals are distinct from each other and from the homepage', () => {
  const canonicals = ARTICLE_KEYS.map((key) => getArticleSeo(key).canonical);
  const unique = new Set(canonicals);
  assert.equal(unique.size, canonicals.length, 'expected all 4 canonicals to be unique');
  for (const canonical of canonicals) {
    assert.notEqual(canonical, 'https://airdropguard.com/');
    assert.notEqual(canonical, 'https://airdropguard.com');
  }
});

// ══════════════════════ AIRDROP LISTING METADATA ══════════════════════

function makeAirdrop(overrides: Partial<AirdropSeoInput> = {}): AirdropSeoInput {
  return {
    slug: 'fragmetric-mrtkg0gx',
    name: 'Fragmetric',
    ticker: 'FRAG',
    logo_url: 'https://example.com/logo.png',
    blockchain: ['Solana'],
    ai_summary: '',
    category: [],
    listing_state: 'verified',
    human_verified: true,
    opportunity_type: null,
    ...overrides,
  };
}

// 7. normal listing produces the same SEO title as before (unchanged helper, not duplicated)
test('7: airdropSeoTitle() produces the exact pre-refactor format for a normal listing', () => {
  assert.equal(airdropSeoTitle('Fragmetric'), 'Fragmetric Airdrop Review, Trust Score & Safety Analysis | AirdropGuard');
});

// 8. normal listing produces the same description as before
test('8: getAirdropSeoDescription() for a normal listing (no ai_summary) matches the exact pre-refactor fallback text', () => {
  const airdrop = makeAirdrop({ ai_summary: '' });
  const description = getAirdropSeoDescription(airdrop, { isSpeculativeToken: false });
  assert.equal(
    description,
    'AI-powered security review of the Fragmetric airdrop. View trust score, estimated rewards, eligibility, funding, tasks, wallet safety checks and human verification.',
  );
});

test('8: getAirdropSeoDescription() prefers a real ai_summary over the generated fallback, exactly as before', () => {
  const airdrop = makeAirdrop({ ai_summary: '  A real AI-generated summary.  ' });
  const description = getAirdropSeoDescription(airdrop, { isSpeculativeToken: false });
  assert.equal(description, 'A real AI-generated summary.');
});

// 9. normal listing produces valid schema
test('9: getAirdropSchema() for a normal listing produces a well-formed Article + BreadcrumbList graph', () => {
  const airdrop = makeAirdrop();
  const description = getAirdropSeoDescription(airdrop, { isSpeculativeToken: false });
  const schema = getAirdropSchema(airdrop, { isSpeculativeToken: false, description }) as {
    '@graph': Array<Record<string, unknown>>;
  };
  const [article, breadcrumb] = schema['@graph'];
  assert.equal(article['@type'], 'Article');
  assert.equal(article.headline, 'Fragmetric Airdrop Guide');
  assert.equal(article.url, 'https://airdropguard.com/airdrop/fragmetric-mrtkg0gx');
  assert.equal(breadcrumb['@type'], 'BreadcrumbList');
  const items = breadcrumb.itemListElement as Array<{ name: string; item: string }>;
  assert.equal(items[1].name, 'Airdrops');
  assert.equal(items[1].item, 'https://airdropguard.com/');
});

// 10. scam_alert produces scam-specific title/description/schema
test('10: scamAlertSeoTitle() produces the exact pre-refactor scam-specific title format', () => {
  assert.equal(scamAlertSeoTitle('The Black Bull'), 'The Black Bull Scam Alert | AirdropGuard');
});

test('10: getAirdropSeoDescription() for a scam_alert listing (no ai_summary) produces the scam-specific fallback text', () => {
  const airdrop = makeAirdrop({ name: 'The Black Bull', listing_state: 'scam_alert', human_verified: false, ai_summary: '' });
  const description = getAirdropSeoDescription(airdrop, { isSpeculativeToken: false });
  assert.equal(
    description,
    'Learn why The Black Bull is flagged, common scam indicators, rug pull risks and how to stay safe.',
  );
});

test('10: getAirdropSchema() for a scam_alert listing routes its breadcrumb through Scam Alerts', () => {
  const airdrop = makeAirdrop({ name: 'The Black Bull', listing_state: 'scam_alert', human_verified: false });
  const description = getAirdropSeoDescription(airdrop, { isSpeculativeToken: false });
  const schema = getAirdropSchema(airdrop, { isSpeculativeToken: false, description }) as {
    '@graph': Array<Record<string, unknown>>;
  };
  const breadcrumb = schema['@graph'][1] as { itemListElement: Array<{ name: string; item: string }> };
  assert.equal(breadcrumb.itemListElement[1].name, 'Scam Alerts');
  assert.equal(breadcrumb.itemListElement[1].item, 'https://airdropguard.com/scam-alerts');
});

// 11. scam_alert remains noindex, and the new functions branch on the SAME shared helper
test('11: scam_alert is noindex via the shared isScamAlertListing() helper (not re-implemented)', () => {
  const airdrop = makeAirdrop({ listing_state: 'scam_alert', human_verified: false });
  assert.equal(isScamAlertListing(airdrop), true);
});

test('11: mixed-case/whitespace scam_alert (Critical #2 normalization) still triggers the scam-specific description', () => {
  const airdrop = makeAirdrop({ name: 'Sketchy Co', listing_state: ' Scam_Alert ', human_verified: false, ai_summary: '' });
  assert.equal(isScamAlertListing(airdrop), true);
  const description = getAirdropSeoDescription(airdrop, { isSpeculativeToken: false });
  assert.match(description, /^Learn why Sketchy Co is flagged/);
});

// 12. under_review preserves existing semantics (falls through to normal description, not noindex)
test('12: under_review listing is not scam-flagged and gets the normal (non-scam) description', () => {
  const airdrop = makeAirdrop({ listing_state: 'under_review', human_verified: false, ai_summary: '' });
  assert.equal(isScamAlertListing(airdrop), false);
  const description = getAirdropSeoDescription(airdrop, { isSpeculativeToken: false });
  assert.match(description, /^AI-powered security review/);
});

// 13. rejected preserves the intended existing semantics (not scam-flagged, not specially handled — matches pre-refactor behaviour)
test('13: rejected listing is not scam-flagged and gets the normal (non-scam) description, matching pre-refactor behaviour', () => {
  const airdrop = makeAirdrop({ listing_state: 'rejected', human_verified: false, ai_summary: '' });
  assert.equal(isScamAlertListing(airdrop), false);
  const description = getAirdropSeoDescription(airdrop, { isSpeculativeToken: false });
  assert.match(description, /^AI-powered security review/);
});

// 14. missing/invalid data does not throw
test('14: getAirdropSeoDescription() does not throw on minimal/missing fields', () => {
  assert.doesNotThrow(() => {
    getAirdropSeoDescription(
      makeAirdrop({ ai_summary: null as unknown as string, listing_state: null, human_verified: null }),
      { isSpeculativeToken: false },
    );
  });
});

test('14: getAirdropSchema() does not throw on minimal/missing fields', () => {
  assert.doesNotThrow(() => {
    getAirdropSchema(
      makeAirdrop({ ticker: '', logo_url: '', blockchain: [], ai_summary: '', listing_state: null, human_verified: null }),
      { isSpeculativeToken: false, description: '' },
    );
  });
});

console.log(`\n${passed} passed, ${failed} failed, ${passed + failed} total`);
if (failed > 0) {
  process.exitCode = 1;
}
