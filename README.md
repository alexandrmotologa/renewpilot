# RenewPilot

B2B SaaS customer renewal risk scoring, contractual SLA credit calculation, AI QBR rescue briefs, VP Revenue discount approval gates, and ARR forecast CSV export. Built with Next.js 16, React 19, TypeScript, Zod, and Supabase Postgres.

[Architecture](docs/ARCHITECTURE.md) | [API Reference](docs/API.md) | [Database Schema](docs/supabase_schema.sql) | [Master Plan](MASTER_PLAN.md) | [MIT License](LICENSE)

## Overview

B2B SaaS Revenue Operations and Customer Success teams lose ARR right before annual renewals due to undetected seat utilization drops, open critical incidents, inconsistent SLA credit math, and unapproved ad-hoc discounts. RenewPilot combines account telemetry, incident uptime records, and QBR call notes into deterministic financial math and controlled renewal workflows.

### Portfolio Positioning (0% Overlap)

Checked against all existing projects in `B:\workgit`:

- `feedbackloom`: Aggregates customer feature requests into ARR-weighted product PRDs.
- `convosim`: Runs synthetic multi-turn adversarial evaluations on conversational bots.
- `call2ops`: Compiles multi-speaker call transcripts into HubSpot and Linear tasks with verbal promise checks.
- `slaloom` and `incidentpilot`: Monitor internal infrastructure SRE error budgets and on-call logs.
- `expensepilot`, `reconcileai`, and `brief2scope`: Handle employee travel claims, vendor AP 3-way matching, and agency pre-sale SOW scoping.
- `renewpilot`: Governs post-sale B2B customer contract renewals, contractual uptime SLA credit tiers (`0%`, `5%`, `10%`, `20%`), account health scoring (`0-100`), Executive QBR rescue proposals, and VP Revenue discount approval gates.

## Core Capabilities

- **Account Health Scoring (`0-100`)**: Evaluates seat utilization ratio (`activeSeats / contractedSeats`), 30-day usage delta, and unresolved P1 tickets to classify accounts into `Healthy` (`>= 75`), `Watch` (`50-74`), or `High Churn Risk` (`< 50`).
- **Contractual SLA Credit Engine**: Computes exact monthly fee credits and annual renewal credit impact from measured uptime across configurable SLA tiers (`>= 99.9%` -> `0%`, `99.5%-99.89%` -> `5%`, `99.0%-99.49%` -> `10%`, `< 99.0%` -> `20%`).
- **VP Discount Guardrail (`10%` Autonomous Cap)**: Sums contractual SLA credits and proposed commercial discounts. Total concessions up to `10%` stay `Auto-Eligible`; anything above `10%` locks to `Needs VP Approval` and calculates exact Net Retained ARR.
- **One-Click Policy-Safe Offer**: Computes the exact remaining commercial discount headroom within policy caps (`max(0, 10% - slaCredit%)`) so account managers can propose margin-safe renewals without VP escalation.
- **Executive QBR Rescue Briefs & Intake**: Ingests QBR/support notes (`PDF`, `DOCX`, `TXT`, `MD`, or pasted text up to `20,000` characters) using `unpdf` and `mammoth`, synthesizes structured briefs via OpenAI, Anthropic, or Gemini with strict Zod validation and a deterministic NLP fallback, and exports printable A4 QBR proposals (`.md` / `.txt` / Print A4).
- **Renewal Timeline & ARR Forecast CSV**: Tracks 90-day renewal dates, routes VP escalations (`Approve`, `Counter-Offer`, `Mark Renewed`, `Reject`), dispatches SSRF-checked webhook notifications, and exports RFC-4180 CSV forecasts with spreadsheet formula-injection protection.

## Architecture & Security

- **Server-Side Persistence**: Isolated `renewpilot_*` tables in Supabase Postgres protected by a server secret header (`x-renewpilot-server-secret`) and Row Level Security, with per-session workspace isolation and automatic `localStorage` fallback when Supabase credentials are omitted.
- **Input & Abuse Controls**: `4 MB` upload limit with binary magic-byte checks (`%PDF-` and ZIP `PK` headers), `20,000`-character note limit, sliding-window AI rate limiting (`5` requests per `2` minutes, `25` per day per hashed IP, `120` per day global), and strict public-URL anti-SSRF validation for webhook dispatch.

## Local Development

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open `http://localhost:3000`. All core calculations, deterministic QBR brief drafting, printable A4 proposals, VP approval workflows, and CSV exports run locally without external API keys.

### Verification

```bash
npm test
npm run typecheck
npm run lint
npm run build
```
