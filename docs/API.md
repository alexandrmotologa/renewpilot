# RenewPilot API Reference

All endpoints run under Next.js App Router (`/api/*`) and validate payloads with Zod.

## `GET /api/health`

Returns service readiness, Supabase sync status, and configured server AI provider availability (without exposing secrets).

**Response (`200 OK`)**
```json
{
  "ok": true,
  "service": "renewpilot",
  "storageMode": "local",
  "aiConfigured": false
}
```

## `GET /api/workspace`

Loads the isolated workspace state (`accounts`, `offers`, `policy`, `auditLog`, `outbox`, `metrics`). Uses `x-renewpilot-workspace` header (defaults to `"default"`). Returns `storageMode: "local"` when Supabase environment variables are not configured.

## `POST /api/workspace`

Applies a validated workspace mutation on Supabase (or returns a clean `local` fallback indicator when Supabase is unconfigured).

Supported `action` types:
- `submit_offer`
- `decide_offer` (`approve`, `counter_offer`, `mark_renewed`, `reject`)
- `update_policy`
- `add_account`
- `update_account_telemetry`
- `update_outbox_status`
- `reset_workspace`

## `POST /api/ai/draft-qbr`

Synthesizes an Executive QBR Rescue Brief from account telemetry, SLA credit math, and optional pasted/uploaded QBR notes (max `20,000` characters). Supports optional BYOK headers (`x-renewpilot-provider`, `x-renewpilot-api-key`, `x-renewpilot-model`).

When server keys are used, requests are rate-limited (`5` per `2` minutes, `25` per day per hashed IP, `120` per day global). If no provider is configured, rate limits trigger, or an upstream error occurs, the endpoint returns HTTP `200` with `engine: "deterministic-fallback"` and structured `noticeReason`.

## `POST /api/ai/parse-note-file`

Accepts `multipart/form-data` with a `file` field (`PDF`, `DOCX`, `TXT`, or `MD`, max `4 MB`). Verifies binary magic bytes (`%PDF-` for PDF, `PK` ZIP signature for DOCX), extracts text via `unpdf` or `mammoth`, and returns trimmed text capped at `20,000` characters.

## `POST /api/webhooks/dispatch`

Dispatches an Outbox notification payload to a caller-supplied webhook URL (or `RENEWPILOT_OUTBOX_WEBHOOK_URL`). Enforces strict anti-SSRF validation:
- Only `http:` and `https:` schemes allowed
- Blocks embedded credentials, `localhost`, `.local`, `.internal`, `.home.arpa`, `.lan`, `metadata.google.internal`
- Blocks private/reserved IPv4 (`10.x`, `127.x`, `169.254.x`, `172.16-31.x`, `192.168.x`, `100.64-127.x`) and IPv6 (`::1`, `fc/fd`, `fe80`, `::ffff:*`) addresses, numeric IP hostnames, and hostnames whose DNS lookup resolves to private or reserved IP ranges
- Enforces an `8s` timeout and disables automatic redirects (`redirect: "manual"`)
