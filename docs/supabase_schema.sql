-- Isolated schema and tables for RenewPilot on shared or dedicated Supabase Postgres.
-- Run once via Supabase SQL Editor or migration, then configure environment variables:
--   SUPABASE_URL, SUPABASE_API_KEY, RENEWPILOT_SERVER_DB_SECRET

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

CREATE SCHEMA IF NOT EXISTS renewpilot_internal;
REVOKE ALL ON SCHEMA renewpilot_internal FROM PUBLIC;
GRANT USAGE ON SCHEMA renewpilot_internal TO anon, authenticated, service_role;

CREATE TABLE IF NOT EXISTS renewpilot_internal.app_config (
  key text PRIMARY KEY,
  secret_hash text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON TABLE renewpilot_internal.app_config FROM PUBLIC, anon, authenticated;
ALTER TABLE renewpilot_internal.app_config ENABLE ROW LEVEL SECURITY;

-- Populate server secret hash (lowercase hex SHA-256 of RENEWPILOT_SERVER_DB_SECRET):
-- INSERT INTO renewpilot_internal.app_config (key, secret_hash)
-- VALUES ('server_secret', '<SHA256_OF_RENEWPILOT_SERVER_DB_SECRET>')
-- ON CONFLICT (key) DO UPDATE SET secret_hash = EXCLUDED.secret_hash, updated_at = now();

CREATE OR REPLACE FUNCTION renewpilot_internal.verify_server_secret()
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  provided text;
  expected_hash text;
BEGIN
  provided := coalesce(current_setting('request.headers', true)::jsonb ->> 'x-renewpilot-server-secret', '');
  IF provided = '' THEN
    RETURN false;
  END IF;
  SELECT secret_hash INTO expected_hash
  FROM renewpilot_internal.app_config
  WHERE key = 'server_secret'
  LIMIT 1;
  IF expected_hash IS NULL THEN
    RETURN false;
  END IF;
  RETURN encode(extensions.digest(convert_to(provided, 'UTF8'), 'sha256'), 'hex') = expected_hash;
END;
$$;

REVOKE ALL ON FUNCTION renewpilot_internal.verify_server_secret() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION renewpilot_internal.verify_server_secret() TO anon, authenticated, service_role;

CREATE TABLE IF NOT EXISTS public.renewpilot_workspaces (
  id text PRIMARY KEY,
  version int NOT NULL DEFAULT 1,
  policy jsonb NOT NULL,
  metrics jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.renewpilot_accounts (
  workspace_id text NOT NULL REFERENCES public.renewpilot_workspaces(id) ON DELETE CASCADE,
  id text NOT NULL,
  company_name text NOT NULL,
  industry text NOT NULL,
  account_owner text NOT NULL,
  csm_email text NOT NULL,
  executive_sponsor text NOT NULL,
  arr_eur numeric(12, 2) NOT NULL,
  contracted_seats int NOT NULL,
  active_seats int NOT NULL,
  usage_trend_delta numeric(6, 4) NOT NULL,
  unresolved_p1_tickets int NOT NULL DEFAULT 0,
  measured_uptime_percent numeric(6, 3) NOT NULL,
  days_to_renewal int NOT NULL,
  renewal_date text NOT NULL,
  incidents jsonb NOT NULL DEFAULT '[]'::jsonb,
  notes text NOT NULL DEFAULT '',
  sort_order int NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (workspace_id, id)
);

CREATE TABLE IF NOT EXISTS public.renewpilot_offers (
  workspace_id text NOT NULL REFERENCES public.renewpilot_workspaces(id) ON DELETE CASCADE,
  id text NOT NULL,
  account_id text NOT NULL,
  company_name text NOT NULL,
  industry text NOT NULL,
  account_owner text NOT NULL,
  arr_eur numeric(12, 2) NOT NULL,
  days_to_renewal int NOT NULL,
  renewal_date text NOT NULL,
  health_score int NOT NULL,
  risk_tier text NOT NULL,
  measured_uptime_percent numeric(6, 3) NOT NULL,
  sla_credit_percent numeric(5, 2) NOT NULL,
  monthly_fee_eur numeric(12, 2) NOT NULL,
  monthly_sla_credit_eur numeric(12, 2) NOT NULL,
  annual_credit_impact_eur numeric(12, 2) NOT NULL,
  commercial_discount_percent numeric(5, 2) NOT NULL,
  total_concession_percent numeric(5, 2) NOT NULL,
  total_concession_eur numeric(12, 2) NOT NULL,
  net_retained_arr_eur numeric(12, 2) NOT NULL,
  gate_verdict text NOT NULL,
  status text NOT NULL,
  qbr_brief jsonb,
  source_notes text NOT NULL DEFAULT '',
  ai_engine text NOT NULL DEFAULT 'deterministic-fallback',
  decided_by text,
  decided_at text,
  decision_note text,
  created_at text NOT NULL,
  PRIMARY KEY (workspace_id, id)
);

CREATE TABLE IF NOT EXISTS public.renewpilot_audit_log (
  workspace_id text NOT NULL REFERENCES public.renewpilot_workspaces(id) ON DELETE CASCADE,
  id text NOT NULL,
  timestamp text NOT NULL,
  actor text NOT NULL,
  actor_name text NOT NULL,
  workflow text NOT NULL,
  summary text NOT NULL,
  minutes_saved int NOT NULL DEFAULT 0,
  PRIMARY KEY (workspace_id, id)
);

CREATE TABLE IF NOT EXISTS public.renewpilot_outbox (
  workspace_id text NOT NULL REFERENCES public.renewpilot_workspaces(id) ON DELETE CASCADE,
  id text NOT NULL,
  timestamp text NOT NULL,
  channel text NOT NULL,
  recipient text NOT NULL,
  subject text NOT NULL,
  body_preview text NOT NULL,
  payload_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  delivery_status text NOT NULL,
  workflow text NOT NULL,
  PRIMARY KEY (workspace_id, id)
);

CREATE TABLE IF NOT EXISTS public.renewpilot_rate_limits (
  key text PRIMARY KEY,
  window_hits bigint[] NOT NULL DEFAULT '{}'::bigint[],
  day_key text NOT NULL,
  day_count int NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.renewpilot_workspaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.renewpilot_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.renewpilot_offers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.renewpilot_audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.renewpilot_outbox ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.renewpilot_rate_limits ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.renewpilot_workspaces TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.renewpilot_accounts TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.renewpilot_offers TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.renewpilot_audit_log TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.renewpilot_outbox TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.renewpilot_rate_limits TO anon, authenticated, service_role;

CREATE POLICY renewpilot_workspaces_server_only ON public.renewpilot_workspaces
  FOR ALL TO anon, authenticated
  USING (renewpilot_internal.verify_server_secret())
  WITH CHECK (renewpilot_internal.verify_server_secret());

CREATE POLICY renewpilot_accounts_server_only ON public.renewpilot_accounts
  FOR ALL TO anon, authenticated
  USING (renewpilot_internal.verify_server_secret())
  WITH CHECK (renewpilot_internal.verify_server_secret());

CREATE POLICY renewpilot_offers_server_only ON public.renewpilot_offers
  FOR ALL TO anon, authenticated
  USING (renewpilot_internal.verify_server_secret())
  WITH CHECK (renewpilot_internal.verify_server_secret());

CREATE POLICY renewpilot_audit_server_only ON public.renewpilot_audit_log
  FOR ALL TO anon, authenticated
  USING (renewpilot_internal.verify_server_secret())
  WITH CHECK (renewpilot_internal.verify_server_secret());

CREATE POLICY renewpilot_outbox_server_only ON public.renewpilot_outbox
  FOR ALL TO anon, authenticated
  USING (renewpilot_internal.verify_server_secret())
  WITH CHECK (renewpilot_internal.verify_server_secret());

CREATE POLICY renewpilot_rate_limits_server_only ON public.renewpilot_rate_limits
  FOR ALL TO anon, authenticated
  USING (renewpilot_internal.verify_server_secret())
  WITH CHECK (renewpilot_internal.verify_server_secret());
