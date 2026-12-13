# RenewPilot Architecture

## 1. System Layers

RenewPilot separates deterministic financial rules, AI synthesis with strict schema validation, and isolated workspace persistence:

1. **Domain Engine (`src/lib/domain/`)**:
   - `health-score.ts`: Pure deterministic computation of `seatUtilizationRatio`, component penalties, integer `healthScore` (`0-100`), and risk tier (`HEALTHY`, `WATCH`, `HIGH_CHURN_RISK`). Guards against `contractedSeats <= 0` and negative ticket counts.
   - `sla-credit.ts`: Validates monotonic SLA uptime tiers (`100 > tier1 > tier2 > tier3 >= 80`), selects worst billing-period uptime across active incidents, and computes `slaCreditPercent`, `monthlyFeeEur`, `monthlySlaCreditEur`, and `annualCreditImpactEur`.
   - `renewal-offer.ts`: Combines `slaCreditPercent` and `commercialDiscountPercent` into `totalConcessionPercent` (capped at `30%` commercial discount), checks against `policy.maxAutoDiscountPercent` (default `10%`), assigns `AUTO_ELIGIBLE` or `NEEDS_VP_APPROVAL`, and provides `resolveAccountProjection` so Command Center and CSV forecasts exclude commercial discounts from `rejected` offers.
   - `qbr-doc.ts`: Formats structured QBR Executive Rescue Proposals for A4 printing and `.md`/`.txt` export.
   - `csv.ts`: Generates RFC-4180 ARR forecast CSV exports with formula-injection neutralization (`=`, `+`, `-`, `@`, `\t`, `\r` prefixed with `'`).

2. **AI Synthesis & Guardrails (`src/lib/ai/`)**:
   - `client.ts`: Resolves server keys (`OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`) or BYOK credentials from Settings, enforces a `12s` abort timeout, parses JSON strictly through Zod (`QbrDraftSchema`), and classifies provider failures cleanly (`provider_quota`, `provider_auth`, `provider_unavailable`).
   - `fallback.ts`: Deterministic QBR note analyzer and brief generator extracting seat delta, P1 counts, uptime mentions, competitor risks, and tailored rescue action steps when AI keys are absent, rate-limited, or unavailable.
   - `rate-limit.ts`: Sliding-window rate limiter (`5` requests / `2` min, `25` / day per hashed IP, `120` / day global) backed by `renewpilot_rate_limits` in Supabase or an in-memory map locally.

3. **Persistence & Sync (`src/lib/storage/`)**:
   - `store.tsx`: React context managing workspace state, optimistic updates, toast notifications, and `localStorage` vs. Supabase sync (`x-renewpilot-workspace` header).
   - `supabase-server.ts`: Server-side REST adapter talking to isolated `renewpilot_*` tables via `x-renewpilot-server-secret`.
   - `local-store.ts`: Deterministic state reducer (`applySubmitOffer`, `applyDecideOffer`, `applyUpdatePolicy`, `applyAddAccount`, `applyUpdateAccountTelemetry`, `applyUpdateOutboxStatus`) shared identically by browser local fallback and server Supabase mutations.

4. **UI Routes (`src/app/`)**:
   - `/`: Revenue & Renewal Command Center (clickable KPIs, portfolio table, Autopilot vs. Human Responsibility Matrix, Audit Log & Outbox).
   - `/rescue`: Churn Audit, SLA Credit Math & Rescue Offer Studio (account telemetry controls, QBR file/note intake, discount slider, policy-safe offer button, AI QBR synthesis, A4 printable modal).
   - `/pipeline`: 90-Day Renewal Calendar & VP Approval Queue (`Approve`, `Counter-Offer`, `Mark Renewed`, `Reject`, ARR Forecast CSV export).
   - `/policies`: SLA Tiers, Churn Weights & Customer Account Registry.
