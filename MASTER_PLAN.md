# `renewpilot`: Architecture, Engineering & Vercel Deployment Master Plan

> **B2B SaaS Renewal Risk, Contractual SLA Credit Calculator & Account Rescue Autopilot**  
> **Target Positioning:** Revenue Operations AI Engineer, B2B SaaS Automation Architect, Applied AI Product Engineer  
> **Ecosystem Synergy:** Distinct post-sale customer renewal & SLA financial governance cockpit (`0%` overlap with [feedbackloom](https://github.com/alexandrmotologa/feedbackloom) feature PRDs, [convosim](https://github.com/alexandrmotologa/convosim) bot testing, or [hr-autopilot](https://github.com/alexandrmotologa/hr-autopilot) HR workflows)

---

## 1. Executive Summary & Strategic Positioning

### 1.1 Real-World Business Problem
B2B SaaS Account Managers and Customer Success teams lose ARR unnecessarily right before annual contract renewals:
1. **Invisible Silent Churn**: Customers drop active seats or log critical incidents 60 days before renewal, yet CSMs notice only when the client sends a cancellation notice 3 days before auto-renewal.
2. **Manual SLA Credit Disputes**: When uptime dips below `99.9%`, teams argue over spreadsheets trying to calculate exact contractual credit tiers (`5%` vs. `15%` vs. `25%`) instead of proactively offering a fair renewal credit.
3. **Uncontrolled Discount Giving**: Under pressure to save an account, reps grant arbitrary 30% lifetime discounts without Finance/VP margin sign-off, eroding SaaS unit economics.

### 1.2 Differentiation from Existing Portfolio (`0% Overlap`)
Positioned against related repositories:
- **[feedbackloom](https://github.com/alexandrmotologa/feedbackloom)**: Aggregates raw support/feature requests into ARR-weighted Product PRDs (Go + React + HDBSCAN).
- **[convosim](https://github.com/alexandrmotologa/convosim)**: Runs synthetic multi-turn adversarial chats and FSM policy evaluations against conversational AI bots.
- **[hr-autopilot](https://github.com/alexandrmotologa/hr-autopilot)**: Handles HR onboarding, leave overlap analysis, and employee offboarding workflows.
- **[incidentpilot](https://github.com/alexandrmotologa/incidentpilot)**: Autonomous on-call SRE incident log and trace correlator.
- **[expensepilot](https://github.com/alexandrmotologa/expensepilot) / [reconcileai](https://github.com/alexandrmotologa/reconcileai) / [brief2scope](https://github.com/alexandrmotologa/brief2scope)**: Employee travel receipts, vendor AP 3-way matching, and agency pre-sale SOW scoping.
- **[contracthub](https://github.com/alexandrmotologa/contracthub)**: API schema compatibility linting.
- **`renewpilot`** *(This Project)*: Post-sale **B2B Customer Renewal & Contractual SLA Financial Governance Cockpit** combining seat utilization decay, P1 incident counts, measured uptime vs. tiered SLA credit math, AI-drafted Executive QBR Rescue Briefs, strict VP Revenue discount approval gates, ARR forecast CSV export, and Outbox notifications.

### 1.3 Portfolio, GitHub & LinkedIn Positioning
- **GitHub Metadata Coupling (12 Topics across 4 dimensions)**:
  - *Primary Domain*: `revops`, `customer-success`, `churn-prevention`
  - *Protocols / Formats*: `sla-monitoring`, `csv-export`, `json-schema`
  - *Engineering Patterns*: `risk-scoring`, `human-in-the-loop`, `deterministic-fallback`
  - *Stack / Category*: `nextjs`, `typescript`, `supabase`
- **90-Second Demo Hook**: Inspect a `24,000 EUR` ARR account whose seat utilization dropped `42%` after two `99.4%` uptime incidents, watch `renewpilot` compute the exact contractual `10%` SLA credit (`2,400 EUR`), draft an Executive QBR rescue offer within policy caps, and enforce VP Revenue sign-off before dispatching a custom 20% retention discount.

## 2. System Architecture

```
+-----------------------------------------------------------------------+
|             Account Signals & Renewal Contract Layer                  |
|   Account Telemetry + Uptime Incidents + Renewal Notes / QBR Upload   |
+-----------------------------------------------------------------------+
                                   |
                                   v
+-----------------------------------------------------------------------+
|              Churn Risk, SLA Credit & Offer Engine                    |
|                                                                       |
|  +-----------------------------+     +-----------------------------+  |
|  | Deterministic Health & SLA  |---->| Rescue Brief & Offer AI     |  |
|  | - Seat Utilization Delta    |     | - Gemini Server Key / BYOK  |  |
|  | - Ticket & Incident Weights |     | - Zod strict schema         |  |
|  | - Tiered SLA Credit Math    |     | - Executive QBR Summary     |  |
|  | - Max Auto-Discount Guard   |     | - Deterministic NLP fallback|  |
|  +-----------------------------+     +-----------------------------+  |
+-------------------------------------|---------------------------------+
                                      |
             +------------------------+------------------------+
             v                                                 v
+-------------------------------+         +-----------------------------+
|  Supabase Postgres + Outbox   |         |  VP Approval Gate & Export  |
|  - Accounts, Contracts, QBRs  |         |  - Approve Standard Offer / |
|  - Policy Discount Thresholds |         |    VP Sign-Off Discount     |
|  - Slack / Email / Webhook    |         |  - Printable A4 QBR + CSV   |
+-------------------------------+         +-----------------------------+
```

---

## 3. Mathematical, Algorithmic & Domain Rules

### 3.1 Deterministic Account Health & Churn Risk Score ($0 \dots 100$)
Given account telemetry over the trailing 30 days:
- `seatUtilizationRatio`: $\text{activeSeats} / \text{contractedSeats}$
- `usageTrendDelta`: percentage change vs. prior 30 days
- `unresolvedP1Tickets`: count of open critical bugs/tickets
- `daysToRenewal`: calendar days until renewal lock date

$$\text{HealthScore} = \text{clamp}_{0}^{100}\Big(100 - 45 \cdot \max(0, 0.75 - \text{seatUtilizationRatio}) - 25 \cdot \max(0, -\text{usageTrendDelta}) - 12 \cdot \text{unresolvedP1Tickets}\Big)$$
- Risk Tiers: `HEALTHY` ($\ge 75$), `WATCH` ($50 \dots 74$), `HIGH_CHURN_RISK` ($< 50$).

### 3.2 Contractual SLA Credit & Discount Guardrail
Given annual recurring revenue $\text{ARR}$, contractual monthly fee $M_{\text{fee}} = \text{ARR} / 12$, and measured uptime $U\%$:
- Tiered SLA Credit Schedule (configurable in Policy Settings, monotonic thresholds `100 > tier1 > tier2 > tier3 >= 80`):
  - $U \ge 99.9\%$: `0%` credit
  - $99.5\% \le U < 99.9\%$: `5%` credit
  - $99.0\% \le U < 99.5\%$: `10%` credit
  - $U < 99.0\%$: `20%` credit
- Edge-case rules:
  - When `contractedSeats <= 0`, `seatUtilizationRatio` evaluates to `0` (division-by-zero guard).
  - When multiple SLA incidents exist for a billing period, `worstUptime = min(incidents.measuredUptimePercent)` sets the contractual tier.
  - Both monthly fee credit (`M_fee * slaCreditPercent / 100`) and annual renewal invoice credit (`ARR * slaCreditPercent / 100`) are computed and displayed transparently.
- **Discount Authority Gate**: Combined retention concession (`totalConcessionPercent = slaCreditPercent + commercialDiscountPercent`) up to `policy.maxAutoDiscountPercent` (default `10%`) is `"AUTO_ELIGIBLE"`; any combined concession above `10%` locks to `"NEEDS_VP_APPROVAL"` and computes exact **Net Retained ARR** (`ARR * (1 - totalConcessionPercent / 100)`).

### 3.3 Security & Cost Guardrails
- `20,000`-char limit on uploaded or pasted QBR/ticket notes, `4 MB` max file size with binary magic-byte verification (`%PDF-` for PDF, `PK` ZIP container for DOCX).
- Per-IP sliding-window rate limiting (`5` requests per `2` minutes, `25` per day per hashed IP, `120` per day global) + anti-SSRF validation for webhook dispatch.
- RFC-4180 CSV export with spreadsheet formula-injection neutralization.

## 4. Core Workflows, Human Gates & UI Routes

1. **`/` - Revenue & Renewal Command Center**:
   - Clickable KPI cards: ARR Up For Renewal (60d), High-Risk Accounts, SLA Credits Calculated, Net Retained ARR.
   - Autopilot vs. Human Responsibility Matrix + Audit Trail + Integration Outbox.
2. **`/rescue` - Churn Audit, SLA Credit & Rescue Offer Studio**:
   - Pick an account (10 seeded B2B accounts across SaaS/FinTech/Logistics) or upload QBR/support call notes (`PDF`/`DOCX`/`TXT`).
   - Adjust proposed retention discount slider (`0%-30%`) and watch verdict flip live between `AUTO_ELIGIBLE` and `NEEDS_VP_APPROVAL` with exact Net ARR impact.
   - Generates printable A4 **Executive QBR & Renewal Proposal** (`.txt` / `.md` / Print A4).
3. **`/pipeline` - Renewal Calendar & Approval Queue**:
   - Sortable 90-day renewal timeline, pending VP discount escalation queue (`Approve` / `Counter-Offer` / `Mark Renewed`), and ARR forecast CSV export.
4. **`/policies` - SLA Tiers, Churn Weights & Account Registry**:
   - Configure SLA uptime tiers, max autonomous discount percentage (`10%`), and manage account contract metadata.

## 5. Additional High-Impact Features & UX Polish
- **One-Click "Apply Policy-Safe Offer"**: Suggests the exact SLA credit + capped discount that preserves ARR margin without requiring VP escalation, alongside the custom escalation option.
- **English-Only SaaS UI (`EN`)**: Clean B2B RevOps cockpit without `[EN | RO]` language switcher boilerplate.
- **Authentic Product Chrome**: No `"2-Min Demo Guide"` drawer, no side Q&A chatbot drawer, and no `"Reset Demo"` button in the top navigation bar (session-scoped state in Supabase / `localStorage`, with optional sample restore tucked inside Settings).
- **Responsive & Accessible**: Verified `320px`-`1920px`, zero wrapped buttons, Escape + click-outside modal dismissal, `accesslumens` WCAG AA.

## 6. Directory Structure & Persistence

```text
renewpilot/
├── src/
│   ├── app/
│   │   ├── page.tsx                         # Revenue & Renewal Command Center
│   │   ├── rescue/page.tsx                  # Churn Audit, SLA Math & Rescue Offer
│   │   ├── pipeline/page.tsx                # 90-Day Renewal Timeline & VP Queue
│   │   ├── policies/page.tsx                # SLA Tiers, Accounts & CSV Export
│   │   └── api/
│   │       ├── health/route.ts
│   │       ├── workspace/route.ts
│   │       ├── webhooks/dispatch/route.ts
│   │       └── ai/
│   │           └── draft-qbr/route.ts
│   ├── components/
│   │   ├── layout/                          # AppShell, SettingsModal
│   │   └── shared/                          # HitlBadge, ActionLoader, PrintableDoc, AuditOutbox
│   └── lib/
│       ├── ai/                              # client.ts, fallback.ts, rate-limit.ts, request-config.ts
│       ├── domain/                          # health-score.ts, sla-credit.ts, renewal-offer.ts
│       ├── data/seed.ts                     # 10 B2B SaaS accounts, incidents & contracts
│       ├── storage/                         # types.ts, supabase-server.ts, local-store.ts, store.tsx
│       └── utils/                           # download.ts, security.ts
├── docs/
│   ├── ARCHITECTURE.md
│   ├── API.md
│   ├── supabase_schema.sql
│   └── images/
├── tests/
├── .env.example
├── package.json
├── README.md
└── MASTER_PLAN.md
```

## 7. Implementation & Verification Roadmap

1. **Phase 1 - Health Score, SLA Credit & ARR Margin Engine (`src/lib/domain/`)**:
   - Implement Zod schemas (`AccountContract`, `TelemetrySnapshot`, `SlaIncident`, `RenewalOffer`, `RevOpsPolicy`).
   - Build `health-score.ts`, `sla-credit.ts`, and `renewal-offer.ts` + Vitest tests verifying tiered SLA credits and discount gates.
2. **Phase 2 - Dual AI QBR Synthesis & Guardrails (`src/lib/ai/`, `src/app/api/`)**:
   - Implement QBR draft generator (`/api/ai/draft-qbr`), file intake parser, rate limits, and anti-SSRF webhook dispatch.
3. **Phase 3 - Supabase Sync & Product UI (`src/lib/storage/`, `src/app/`)**:
   - Implement isolated Supabase Postgres workspace sync + per-session isolation + `localStorage` fallback.
   - Build all 4 routes with interactive discount slider, A4 QBR printables, ARR CSV export, and Outbox events.
4. **Phase 4 - Verification, Launch & Screenshots**:
   - Pass full Vitest, TypeScript, ESLint, Next build, responsive audit, and `accesslumens` WCAG AA checks.
   - Publish GitHub repo with 12 coupled topics, real screenshots/GIF, and live Vercel deployment.
