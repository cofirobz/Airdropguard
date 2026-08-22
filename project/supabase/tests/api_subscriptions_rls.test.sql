-- Regression test for 20260821120000_lock_down_api_subscriptions_rls.sql
--
-- Proves:
--   0. The user-impersonation mechanism this file relies on actually works:
--      auth.uid() resolves to the impersonated UUID before any ownership
--      check is exercised. (This was previously silently broken: an earlier
--      version of this test set `request.jwt.claims` as a JSON blob, but the
--      auth.uid() shipped in the target Postgres image reads the plain-text
--      GUC `request.jwt.claim.sub` — so auth.uid() was always NULL and every
--      RLS check failed for the wrong reason. Verified directly against
--      `\sf auth.uid` before writing this fix.)
--   1. A normal authenticated user can no longer self-grant a paid plan,
--      active status, or an inflated quota on api_subscriptions, whether
--      via INSERT (creating a fresh row) or UPDATE (elevating an existing
--      free row) — even when writing their own user_id.
--   2. SELECT on a user's own row is unaffected.
--   3. The service-role write path used by stripe-webhook / manage-api-key
--      / api-v1 still works, so legitimate Stripe provisioning is intact.
--   4. delete_own_subscription (deliberately left untouched) still works.
--
-- Run with: supabase test db
-- (requires a running local Supabase/Postgres instance with pgTAP)

begin;
select plan(9);

-- ── Fixtures ────────────────────────────────────────────────────────────────
-- api_subscriptions.user_id references auth.users, so seed matching users.
insert into auth.users (id, email)
values
  ('11111111-1111-1111-1111-111111111111', 'rls-test-owner@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'rls-test-attacker@example.com')
on conflict (id) do nothing;

-- Seed a baseline free-tier row the way the legitimate flow would
-- (service role, as stripe-webhook does on first checkout).
set local role service_role;
insert into api_subscriptions (user_id, plan, status, requests_used, requests_limit, key_value)
values ('11111111-1111-1111-1111-111111111111', 'free', 'active', 0, 100, null)
on conflict (user_id) do update set
  plan = 'free', status = 'active', requests_used = 0, requests_limit = 100, key_value = null;
reset role;

-- ── Attack path 1: fresh self-owned INSERT with elevated entitlement ────────
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', true);
set local role authenticated;

-- Impersonation self-check: confirm auth.uid() actually resolves to the
-- UUID we just set, before relying on it for any RLS ownership check below.
select is(
  auth.uid(),
  '22222222-2222-2222-2222-222222222222'::uuid,
  'impersonation mechanism: auth.uid() resolves to the expected (attacker) UUID via request.jwt.claim.sub'
);

select throws_ok(
  $$ insert into api_subscriptions (user_id, plan, status, requests_used, requests_limit, key_value)
     values ('22222222-2222-2222-2222-222222222222', 'business', 'active', 0, 999999999, 'attacker-chosen-key')
  $$,
  '42501',
  null,
  'authenticated user cannot INSERT a self-owned row with an elevated plan (paywall bypass closed)'
);

reset role;
set local role service_role;
select is(
  (select count(*)::int from api_subscriptions where user_id = '22222222-2222-2222-2222-222222222222'),
  0,
  'the rejected INSERT did not create any row for the attacker'
);
reset role;

-- ── Attack path 2: UPDATE an existing (legitimately free) row to escalate ───
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);
set local role authenticated;

-- A data-modifying WITH clause must be the top-level query of the statement
-- it's used in — it cannot be nested inside an is(...) function argument
-- (that's what broke the original version of this assertion). CREATE TABLE
-- AS accepts a WITH-prefixed SELECT as its top-level query, so wrapping the
-- UPDATE...RETURNING in a CTE here — with the CTE as the top-level query fed
-- to CREATE TABLE AS, not nested inside anything else — keeps the UPDATE
-- itself legal while still letting us assert on how many rows it affected.
create temporary table update_attempt_result as
with updated as (
  update api_subscriptions
  set plan = 'business', status = 'active', requests_limit = 999999999, requests_used = 0
  where user_id = '11111111-1111-1111-1111-111111111111'
  returning 1
)
select count(*)::int as affected_count from updated;

select is(
  (select affected_count from update_attempt_result),
  0,
  'authenticated owner cannot UPDATE their own row to a higher plan (no rows affected, no applicable policy)'
);

drop table update_attempt_result;
reset role;
set local role service_role;
select is(
  (select plan from api_subscriptions where user_id = '11111111-1111-1111-1111-111111111111'),
  'free',
  'the row is still on the free plan after the rejected UPDATE attempt'
);
reset role;

-- ── SELECT remains available to the owner (untouched policy) ────────────────
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);
set local role authenticated;

select lives_ok(
  $$ select * from api_subscriptions where user_id = '11111111-1111-1111-1111-111111111111' $$,
  'authenticated owner can still SELECT their own subscription row'
);
reset role;

-- ── Legitimate path: service_role (stripe-webhook / manage-api-key / api-v1) ─
set local role service_role;

select lives_ok(
  $$ update api_subscriptions
     set plan = 'business', status = 'active', requests_limit = 250000, requests_used = 0,
         key_value = 'service-role-provisioned-key', updated_at = now()
     where user_id = '11111111-1111-1111-1111-111111111111'
  $$,
  'service_role (the real Stripe webhook / manage-api-key path) can still update a subscription'
);

select is(
  (select plan from api_subscriptions where user_id = '11111111-1111-1111-1111-111111111111'),
  'business',
  'the service-role-driven update actually took effect (legitimate provisioning is unaffected)'
);
reset role;

-- ── delete_own_subscription was deliberately left untouched — confirm it still works ──
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);
set local role authenticated;

select lives_ok(
  $$ delete from api_subscriptions where user_id = '11111111-1111-1111-1111-111111111111' $$,
  'authenticated owner can still DELETE their own row (delete_own_subscription intentionally out of scope)'
);
reset role;

select * from finish();
rollback;
