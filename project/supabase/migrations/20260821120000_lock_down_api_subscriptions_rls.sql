-- Security fix: close the api_subscriptions self-service entitlement escalation.
--
-- insert_own_subscription and update_own_subscription (added in
-- 20260609185009_add_api_subscription_system.sql) validate row ownership
-- (auth.uid() = user_id) but place no constraint on which values may be
-- written. plan, status, requests_limit, requests_used and key_value all
-- directly encode paid API entitlement, so any authenticated user could
-- upsert their own row with plan:'business', status:'active',
-- requests_limit:999999999 and a self-chosen key_value to obtain an
-- unmetered paid-tier API key without ever completing a Stripe checkout,
-- and reset requests_used to defeat metering at will.
--
-- No legitimate code path needs these policies: every real write to this
-- table (stripe-webhook, manage-api-key, stripe-checkout, stripe-portal,
-- api-v1) uses the Supabase service-role key, which bypasses RLS
-- regardless of what policies exist for the authenticated role. No
-- frontend code writes to this table (CustomerDashboard.tsx and
-- AdminPage.tsx only ever select from it). Dropping these two policies
-- removes pure attack surface with no functional impact.
--
-- select_own_subscription and delete_own_subscription are intentionally
-- left untouched: SELECT is required by existing frontend reads, and
-- DELETE is not part of this escalation vector.

DROP POLICY IF EXISTS "insert_own_subscription" ON api_subscriptions;
DROP POLICY IF EXISTS "update_own_subscription" ON api_subscriptions;
