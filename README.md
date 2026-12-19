<p align="center">
  <img src="docs/images/logo.png?raw=true" alt="RenewPilot Sentinel Falcon Logo" width="130" style="border-radius: 24px;" />
</p>

<h1 align="center">RenewPilot</h1>

<p align="center">
  B2B SaaS customer renewal risk scoring, contractual SLA credit calculation, AI QBR rescue briefs, VP Revenue discount approval gates, and ARR forecast CSV export.
</p>

<p align="center">
  <a href="https://renewpilot-snowy.vercel.app">Live Demo</a> &bull;
  <a href="docs/ARCHITECTURE.md">Architecture</a> &bull;
  <a href="docs/API.md">API Reference</a> &bull;
  <a href="docs/supabase_schema.sql">Supabase Schema</a> &bull;
  <a href="MASTER_PLAN.md">Master Plan</a> &bull;
  <a href="LICENSE">MIT License</a>
</p>

<p align="center">
  <img src="docs/images/renewpilot_demo.gif?raw=true" alt="RenewPilot End-to-End Renewal Rescue Demo" width="900" style="border-radius: 12px; border: 1px solid #e2e8f0;" />
</p>

## Overview

B2B SaaS Revenue Operations and Customer Success teams lose ARR right before annual renewals due to undetected seat utilization drops, open critical incidents, inconsistent SLA credit math, and unapproved ad-hoc discounts. RenewPilot combines account telemetry, incident uptime records, and QBR call notes into deterministic financial math and controlled renewal workflows.

### Portfolio Positioning (0% Overlap)

Positioned against related tools with zero functional overlap:

- [feedbackloom](https://github.com/alexandrmotologa/feedbackloom): Aggregates customer feature requests into ARR-weighted product PRDs.
- [convosim](https://github.com/alexandrmotologa/convosim): Runs synthetic multi-turn adversarial evaluations on conversational bots.
- [incidentpilot](https://github.com/alexandrmotologa/incidentpilot): Correlates internal on-call SRE incident logs and traces.
- [expensepilot](https://github.com/alexandrmotologa/expensepilot), [reconcileai](https://github.com/alexandrmotologa/reconcileai), and [brief2scope](https://github.com/alexandrmotologa/brief2scope): Handle employee travel claims, vendor AP 3-way matching, and agency pre-sale SOW scoping.
- `renewpilot`: Governs post-sale B2B customer contract renewals, contractual uptime SLA credit tiers (`0%`, `5%`, `10%`, `20%`), account health scoring (`0-100`), Executive QBR rescue proposals, and VP Revenue discount approval gates.

## Core Capabilities

- **Account Health Scoring (`0-100`)**: Evaluates seat utilization ratio (`activeSeats / contractedSeats` with zero-seat guards), 30-day usage delta, and unresolved P1 tickets to classify accounts into `Healthy` (`>= 75`), `Watch` (`50-74`), or `High Churn Risk` (`< 50`).
- **Contractual SLA Credit Engine**: Computes monthly fee credits and annual renewal credit impact from measured uptime across configurable SLA tiers (`>= 99.9%` -> `0%`, `99.5%-99.89%` -> `5%`, `99.0%-99.49%` -> `10%`, `< 99.0%` -> `20%`).
- **VP Discount Guardrail (`10%` Autonomous Cap)**: Sums contractual SLA credits and proposed commercial discounts. Total concessions up to `10%` stay `Auto-Eligible`; anything above `10%` locks to `Needs VP Approval` and calculates exact Net Retained ARR.
- **Policy-Safe Offer Headroom**: Computes the remaining commercial discount headroom within policy caps (`max(0, 10% - slaCredit%)`), while flagging mandatory `20%` SLA credit breaches for VP Revenue sign-off.
- **Executive QBR Rescue Briefs & Intake**: Ingests QBR/support notes (`PDF`, `DOCX`, `TXT`, `MD`, or pasted text up to `20,000` characters) using `unpdf` and `mammoth`, synthesizes structured briefs via OpenAI, Anthropic, or Gemini with strict Zod validation and a deterministic NLP fallback, tracks stale-brief drift when inputs change, and exports printable A4 QBR proposals (`.md` / `.txt` / Print A4).
- **Renewal Timeline & ARR Forecast CSV**: Tracks 90-day renewal dates with window filters (`All`, `30d`, `60d`, `90d`), routes VP escalations (`Approve`, `Counter-Offer`, `Mark Renewed`, `Reject`), dispatches DNS-validated anti-SSRF webhook notifications, and exports RFC-4180 CSV forecasts with spreadsheet formula-injection protection.

## Screenshots

| Revenue Command Center | Rescue Offer Studio |
| :---: | :---: |
| <img src="docs/images/command_center.png?raw=true" alt="RenewPilot Revenue Command Center" width="440" /> | <img src="docs/images/rescue_studio.png?raw=true" alt="RenewPilot Rescue Studio" width="440" /> |

| VP Approval Queue & Pipeline | SLA Policy & Account Registry |
| :---: | :---: |
| <img src="docs/images/pipeline_vp_queue.png?raw=true" alt="RenewPilot VP Approval Queue" width="440" /> | <img src="docs/images/policies_sla.png?raw=true" alt="RenewPilot SLA Policy Editor" width="440" /> |

<p align="center">
  <img src="docs/images/mobile_responsive.png?raw=true" alt="RenewPilot Mobile Responsive Layout" width="280" />
</p>

## Architecture & Security

- **Server-Side Persistence**: Isolated `renewpilot_*` tables in Supabase Postgres protected by a server secret header (`x-renewpilot-server-secret`) and Row Level Security, with per-session workspace isolation and automatic `localStorage` fallback when Supabase credentials are omitted.
- **Input & Abuse Controls**: `4 MB` upload limit with binary magic-byte checks (`%PDF-` and ZIP `PK` headers), `20,000`-character note limit, sliding-window AI rate limiting (`5` requests per `2` minutes, `25` per day per hashed IP, `120` per day global), and DNS-resolved public-URL anti-SSRF validation for webhook dispatch.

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
