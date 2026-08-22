// Standalone regression test for the airdrop classification logic
// (Critical #2 — a scam-flagged listing must never be classified/displayed
// as Verified, and the scam warning must never be suppressible).
//
// No test framework is installed in this repository, so this is a minimal,
// dependency-free script that imports the real functions from src/lib/utils.ts
// directly and asserts on their real behaviour — it does not reimplement or
// simulate the classification logic.
//
// Run with:
//   node scripts/classification-regression.test.ts
// (from the project/ directory; requires Node 23.6+/24+ for built-in
//  TypeScript type stripping — this repo's Node is v24, which supports it
//  unflagged).

import assert from 'node:assert/strict';
import {
  getOpportunityType,
  getOpportunityTypeKey,
  isMainAirdropListing,
  isListingVerified,
} from '../src/lib/utils.ts';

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

// ── A: opportunity_type disagrees with listing_state — scam_alert must win ──
test('A: opportunity_type=confirmed_airdrop + listing_state=scam_alert -> getOpportunityType() === "Scam Alert"', () => {
  const listing = { opportunity_type: 'confirmed_airdrop' as const, listing_state: 'scam_alert' as const, category: [], human_verified: false };
  assert.equal(getOpportunityType(listing), 'Scam Alert');
});

// ── B: the Speculative Token category short-circuit must not hide a scam flag ──
test('B: opportunity_type=null + category=[Speculative Token] + listing_state=scam_alert -> getOpportunityType() === "Scam Alert"', () => {
  const listing = { opportunity_type: null, category: ['Speculative Token' as const], listing_state: 'scam_alert' as const, human_verified: false };
  assert.equal(getOpportunityType(listing), 'Scam Alert');
});

// ── C: the same scam inputs must be excluded from the main airdrop feed ──
test('C: scam listing via opportunity_type mismatch -> isMainAirdropListing() === false', () => {
  const listing = { opportunity_type: 'confirmed_airdrop' as const, listing_state: 'scam_alert' as const, category: [], human_verified: false };
  assert.equal(isMainAirdropListing(listing), false);
});

test('C: scam listing via Speculative Token category -> isMainAirdropListing() === false', () => {
  const listing = { opportunity_type: null, category: ['Speculative Token' as const], listing_state: 'scam_alert' as const, human_verified: false };
  assert.equal(isMainAirdropListing(listing), false);
});

// ── D: the legitimate verified path must keep working, unchanged ──
test('D: listing_state=verified + human_verified=true -> isListingVerified() === true', () => {
  assert.equal(isListingVerified({ listing_state: 'verified', human_verified: true }), true);
});

test('D: listing_state=verified + human_verified=true -> getOpportunityType() === "Confirmed Airdrop"', () => {
  const listing = { opportunity_type: null, category: [], listing_state: 'verified' as const, human_verified: true };
  assert.equal(getOpportunityType(listing), 'Confirmed Airdrop');
});

// ── E: human_verified must never override a scam_alert listing_state ──
test('E: listing_state=scam_alert + human_verified=true -> isListingVerified() === false', () => {
  assert.equal(isListingVerified({ listing_state: 'scam_alert', human_verified: true }), false);
});

// ── F: existing intended behaviour for other states must be preserved ──
test('F: listing_state=under_review + human_verified=true -> isListingVerified() === true (unchanged semantics)', () => {
  assert.equal(isListingVerified({ listing_state: 'under_review', human_verified: true }), true);
});

// ── Case/whitespace normalization: the scam_alert guard must catch every
//    variant of the stored value, not just an exact lowercase match ──
const SCAM_ALERT_VARIANTS = ['scam_alert', 'Scam_Alert', 'SCAM_ALERT', ' scam_alert ', ' Scam_Alert '];

for (const variant of SCAM_ALERT_VARIANTS) {
  test(`normalization: listing_state=${JSON.stringify(variant)} + opportunity_type=confirmed_airdrop -> getOpportunityType() === "Scam Alert"`, () => {
    const listing = { opportunity_type: 'confirmed_airdrop' as const, listing_state: variant, category: [], human_verified: false };
    assert.equal(getOpportunityType(listing), 'Scam Alert');
  });

  test(`normalization: listing_state=${JSON.stringify(variant)} -> isMainAirdropListing() === false`, () => {
    const listing = { opportunity_type: 'confirmed_airdrop' as const, listing_state: variant, category: [], human_verified: false };
    assert.equal(isMainAirdropListing(listing), false);
  });

  test(`normalization: listing_state=${JSON.stringify(variant)} + human_verified=true -> isListingVerified() === false`, () => {
    assert.equal(isListingVerified({ listing_state: variant, human_verified: true }), false);
  });
}

// ── Extra: getOpportunityTypeKey (the other function named in the fix) must agree ──
test('extra: getOpportunityTypeKey agrees with getOpportunityType for the same scam mismatch', () => {
  const listing = { opportunity_type: 'confirmed_airdrop' as const, listing_state: 'scam_alert' as const, category: [], human_verified: false };
  assert.equal(getOpportunityTypeKey(listing), 'scam_alert');
});

// ── Extra: the already-correct scam-tagged case must stay correct after the fix ──
test('extra: opportunity_type=scam_alert + listing_state=scam_alert -> getOpportunityType() === "Scam Alert" (no regression)', () => {
  const listing = { opportunity_type: 'scam_alert' as const, listing_state: 'scam_alert' as const, category: [], human_verified: false };
  assert.equal(getOpportunityType(listing), 'Scam Alert');
});

console.log(`\n${passed} passed, ${failed} failed, ${passed + failed} total`);
if (failed > 0) {
  process.exitCode = 1;
}
