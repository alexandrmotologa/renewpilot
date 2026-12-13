import { computeHealthScore } from "../domain/health-score";
import { evaluateRenewalOffer } from "../domain/renewal-offer";
import {
  AccountContract,
  AuditEvent,
  DEFAULT_REVOPS_POLICY,
  OutboxMessage,
  RenewalOffer,
  RenewAppState,
} from "../storage/types";

export const SEED_ACCOUNTS: AccountContract[] = [
  {
    id: "acct-nordicpay",
    companyName: "NordicPay Ledger AB",
    industry: "FinTech",
    accountOwner: "Elena Vance",
    csmEmail: "elena.vance@renewpilot.io",
    executiveSponsor: "Henrik Lindholm (VP Finance)",
    arrEur: 24000,
    contractedSeats: 50,
    activeSeats: 19,
    usageTrendDelta: -0.42,
    unresolvedP1Tickets: 2,
    measuredUptimePercent: 99.4,
    daysToRenewal: 24,
    renewalDate: "2027-01-06",
    incidents: [
      {
        id: "inc-np-1",
        date: "2026-11-18",
        summary: "SEPA ledger reconciliation batch delayed 4h 12m during settlement window",
        measuredUptimePercent: 99.4,
        severity: "P1",
        resolved: false,
      },
      {
        id: "inc-np-2",
        date: "2026-11-29",
        summary: "Webhook signature verifier returned 502 timeouts across Nordic cluster",
        measuredUptimePercent: 99.45,
        severity: "P1",
        resolved: false,
      },
    ],
    notes:
      "QBR prep call with Henrik Lindholm: active treasury seats dropped 42% after November settlement delays. Two P1 tickets remain open with engineering. Client requested a contractual 10% SLA credit plus an extra retention discount before signing the 2027 renewal.",
  },
  {
    id: "acct-apex-treasury",
    companyName: "Apex Treasury Tech",
    industry: "FinTech",
    accountOwner: "Marcus Chen",
    csmEmail: "marcus.chen@renewpilot.io",
    executiveSponsor: "Claire Dubois (CFO)",
    arrEur: 48000,
    contractedSeats: 80,
    activeSeats: 38,
    usageTrendDelta: -0.31,
    unresolvedP1Tickets: 2,
    measuredUptimePercent: 98.8,
    daysToRenewal: 14,
    renewalDate: "2026-12-27",
    incidents: [
      {
        id: "inc-ap-1",
        date: "2026-11-11",
        summary: "EU FX rate ingestion outage lasted 8h 40m prior to quarter-end close",
        measuredUptimePercent: 98.8,
        severity: "P1",
        resolved: false,
      },
    ],
    notes:
      "Urgent renewal in 14 days. Uptime dropped to 98.8% during November close, triggering the 20% SLA credit tier. CFO evaluating alternative vendor unless root cause is resolved.",
  },
  {
    id: "acct-kinetix-ops",
    companyName: "Kinetix Fleet Telemetry",
    industry: "Logistics",
    accountOwner: "Elena Vance",
    csmEmail: "elena.vance@renewpilot.io",
    executiveSponsor: "Tomasz Kowalski (COO)",
    arrEur: 54000,
    contractedSeats: 120,
    activeSeats: 54,
    usageTrendDelta: -0.28,
    unresolvedP1Tickets: 1,
    measuredUptimePercent: 99.3,
    daysToRenewal: 18,
    renewalDate: "2026-12-31",
    incidents: [
      {
        id: "inc-kn-1",
        date: "2026-11-22",
        summary: "GPS stream ingestion lag exceeded 15 minutes across Central Europe corridor",
        measuredUptimePercent: 99.3,
        severity: "P1",
        resolved: false,
      },
    ],
    notes:
      "COO asked for an 18% total renewal concession (10% contractual SLA credit plus 8% multi-year price freeze discount). Escalated for VP Revenue review.",
  },
  {
    id: "acct-polaris-hr",
    companyName: "Polaris People Ops",
    industry: "B2B SaaS",
    accountOwner: "Sofia Rossi",
    csmEmail: "sofia.rossi@renewpilot.io",
    executiveSponsor: "Nadia Benali (VP People)",
    arrEur: 18000,
    contractedSeats: 40,
    activeSeats: 26,
    usageTrendDelta: -0.18,
    unresolvedP1Tickets: 1,
    measuredUptimePercent: 99.1,
    daysToRenewal: 29,
    renewalDate: "2027-01-11",
    incidents: [
      {
        id: "inc-pl-1",
        date: "2026-11-05",
        summary: "SAML SSO assertion failure blocked European onboarding admins for 6h",
        measuredUptimePercent: 99.1,
        severity: "P1",
        resolved: false,
      },
    ],
    notes:
      "SSO incident affected HR onboarding week. Usage recovered partially after hotfix, though 1 P1 ticket on SCIM group sync remains open.",
  },
  {
    id: "acct-medisync",
    companyName: "MediSync Cloud GmbH",
    industry: "HealthTech",
    accountOwner: "Marcus Chen",
    csmEmail: "marcus.chen@renewpilot.io",
    executiveSponsor: "Dr. Lukas Weber (CTO)",
    arrEur: 42000,
    contractedSeats: 60,
    activeSeats: 41,
    usageTrendDelta: -0.12,
    unresolvedP1Tickets: 1,
    measuredUptimePercent: 99.6,
    daysToRenewal: 38,
    renewalDate: "2027-01-20",
    incidents: [
      {
        id: "inc-ms-1",
        date: "2026-10-28",
        summary: "HL7 audit archive export paused for 3h 10m during maintenance rollover",
        measuredUptimePercent: 99.6,
        severity: "P2",
        resolved: true,
      },
    ],
    notes:
      "CTO requested 5% SLA credit for October maintenance overrun plus 5% early-renewal incentive. Total concession stays within 10% auto-eligible cap.",
  },
  {
    id: "acct-veridian-bio",
    companyName: "Veridian BioAnalytics",
    industry: "HealthTech",
    accountOwner: "Sofia Rossi",
    csmEmail: "sofia.rossi@renewpilot.io",
    executiveSponsor: "Hannah Sterling (Head of Ops)",
    arrEur: 29500,
    contractedSeats: 45,
    activeSeats: 29,
    usageTrendDelta: -0.15,
    unresolvedP1Tickets: 1,
    measuredUptimePercent: 99.85,
    daysToRenewal: 44,
    renewalDate: "2027-01-26",
    incidents: [
      {
        id: "inc-vb-1",
        date: "2026-11-14",
        summary: "Report scheduler queued lab exports for 95 minutes",
        measuredUptimePercent: 99.85,
        severity: "P2",
        resolved: false,
      },
    ],
    notes:
      "Lab operations team lowered seat consumption in Q4 following team reorganization. Minor SLA dip to 99.85% puts them in the 5% credit tier.",
  },
  {
    id: "acct-vanguard-freight",
    companyName: "Vanguard Freight Systems",
    industry: "Logistics",
    accountOwner: "Elena Vance",
    csmEmail: "elena.vance@renewpilot.io",
    executiveSponsor: "David Alverez (SVP Supply Chain)",
    arrEur: 68000,
    contractedSeats: 150,
    activeSeats: 72,
    usageTrendDelta: -0.35,
    unresolvedP1Tickets: 2,
    measuredUptimePercent: 98.7,
    daysToRenewal: 49,
    renewalDate: "2027-01-31",
    incidents: [
      {
        id: "inc-vf-1",
        date: "2026-11-19",
        summary: "EDI customs manifest gateway outage lasted 9h 20m",
        measuredUptimePercent: 98.7,
        severity: "P1",
        resolved: false,
      },
    ],
    notes:
      "High-ARR enterprise renewal at risk after November EDI outage. Account has two open P1 tickets and dropped below 50% seat activation.",
  },
  {
    id: "acct-clearledger",
    companyName: "ClearLedger EU",
    industry: "FinTech",
    accountOwner: "Marcus Chen",
    csmEmail: "marcus.chen@renewpilot.io",
    executiveSponsor: "Amelie Laurent (VP Operations)",
    arrEur: 36000,
    contractedSeats: 50,
    activeSeats: 46,
    usageTrendDelta: 0.08,
    unresolvedP1Tickets: 0,
    measuredUptimePercent: 99.94,
    daysToRenewal: 52,
    renewalDate: "2027-02-03",
    incidents: [],
    notes:
      "Strong adoption across Paris and Brussels finance teams. Zero SLA breaches and 92% seat utilization.",
  },
  {
    id: "acct-stratos-erp",
    companyName: "Stratos Industrial ERP",
    industry: "Manufacturing",
    accountOwner: "Sofia Rossi",
    csmEmail: "sofia.rossi@renewpilot.io",
    executiveSponsor: "Karl Becker (IT Director)",
    arrEur: 84000,
    contractedSeats: 200,
    activeSeats: 178,
    usageTrendDelta: 0.12,
    unresolvedP1Tickets: 0,
    measuredUptimePercent: 99.97,
    daysToRenewal: 67,
    renewalDate: "2027-02-18",
    incidents: [],
    notes:
      "Enterprise manufacturing deployment tracking ahead of seat commitment with 99.97% uptime. Candidate for 25-seat expansion addendum.",
  },
  {
    id: "acct-harborline",
    companyName: "Harborline Customs AI",
    industry: "Logistics",
    accountOwner: "Marcus Chen",
    csmEmail: "marcus.chen@renewpilot.io",
    executiveSponsor: "Pieter Van Dijk (Director of Trade)",
    arrEur: 31200,
    contractedSeats: 60,
    activeSeats: 51,
    usageTrendDelta: 0.04,
    unresolvedP1Tickets: 0,
    measuredUptimePercent: 99.92,
    daysToRenewal: 79,
    renewalDate: "2027-03-02",
    incidents: [],
    notes:
      "Steady port brokerage usage at 85% active seats. No unresolved P1 incidents or SLA credits owed.",
  },
];

function buildSeedOffer(
  id: string,
  account: AccountContract,
  commercialDiscountPercent: number,
  status: RenewalOffer["status"],
  createdAt: string,
  decidedBy: string | null = null,
  decidedAt: string | null = null,
  decisionNote: string | null = null
): RenewalOffer {
  const health = computeHealthScore(account, DEFAULT_REVOPS_POLICY);
  const evaluation = evaluateRenewalOffer({
    arrEur: account.arrEur,
    measuredUptimePercent: account.measuredUptimePercent,
    commercialDiscountPercent,
    policy: DEFAULT_REVOPS_POLICY,
  });

  return {
    id,
    accountId: account.id,
    companyName: account.companyName,
    industry: account.industry,
    accountOwner: account.accountOwner,
    arrEur: account.arrEur,
    daysToRenewal: account.daysToRenewal,
    renewalDate: account.renewalDate,
    healthScore: health.healthScore,
    riskTier: health.riskTier,
    measuredUptimePercent: account.measuredUptimePercent,
    slaCreditPercent: evaluation.sla.slaCreditPercent,
    monthlyFeeEur: evaluation.sla.monthlyFeeEur,
    monthlySlaCreditEur: evaluation.sla.monthlySlaCreditEur,
    annualCreditImpactEur: evaluation.sla.annualCreditImpactEur,
    commercialDiscountPercent: evaluation.commercialDiscountPercent,
    totalConcessionPercent: evaluation.totalConcessionPercent,
    totalConcessionEur: evaluation.totalConcessionEur,
    netRetainedArrEur: evaluation.netRetainedArrEur,
    gateVerdict: evaluation.gateVerdict,
    status,
    qbrBrief: {
      executiveSummary: `${account.companyName} holds ${account.arrEur.toLocaleString("en-US")} EUR ARR renewing in ${account.daysToRenewal} days. Health score is ${health.healthScore}/100 with ${Math.round(health.seatUtilizationPercent)}% active seat utilization and ${evaluation.sla.slaCreditPercent}% contractual SLA credit triggered at ${account.measuredUptimePercent.toFixed(2)}% uptime.`,
      rootCauseDrivers: [
        `Active seat utilization stands at ${account.activeSeats}/${account.contractedSeats} seats (${Math.round(health.seatUtilizationPercent)}%).`,
        `Trailing 30-day usage trend shifted ${(account.usageTrendDelta * 100).toFixed(0)}%.`,
        `${account.unresolvedP1Tickets} unresolved P1 ticket(s) impacting operational confidence.`,
      ],
      slaCreditJustification: `Measured uptime of ${account.measuredUptimePercent.toFixed(2)}% falls into the ${evaluation.sla.slaCreditPercent}% contractual SLA credit tier (${evaluation.sla.monthlySlaCreditEur.toFixed(2)} EUR/month baseline, ${evaluation.sla.annualCreditImpactEur.toFixed(2)} EUR annual renewal impact).`,
      recommendedRescuePlan: [
        "Assign dedicated solutions engineer to close open P1 tickets before renewal lock.",
        "Host bi-weekly adoption review with department champions to recover seat utilization.",
        "Present transparent SLA credit memo paired with 12-month renewal lock.",
      ],
      customerEmailDraft: `Hi ${account.executiveSponsor.split(" (")[0]},\n\nAhead of our ${account.renewalDate} renewal, we completed a full telemetry and uptime review for ${account.companyName}. Because uptime dipped to ${account.measuredUptimePercent.toFixed(2)}%, we are proactively applying your contractual ${evaluation.sla.slaCreditPercent}% SLA credit alongside our engineering resolution plan.\n\nBest regards,\n${account.accountOwner}`,
    },
    sourceNotes: account.notes,
    aiEngine: "deterministic-fallback",
    decidedBy,
    decidedAt,
    decisionNote,
    createdAt,
  };
}

export function createSeedState(): RenewAppState {
  const kinetix = SEED_ACCOUNTS.find((a) => a.id === "acct-kinetix-ops")!;
  const medisync = SEED_ACCOUNTS.find((a) => a.id === "acct-medisync")!;
  const clearledger = SEED_ACCOUNTS.find((a) => a.id === "acct-clearledger")!;

  const offers: RenewalOffer[] = [
    buildSeedOffer(
      "off-kinetix-1",
      kinetix,
      8,
      "pending_vp_approval",
      "2026-12-12T10:15:00.000Z"
    ),
    buildSeedOffer(
      "off-medisync-1",
      medisync,
      5,
      "auto_approved",
      "2026-12-11T15:40:00.000Z",
      "Policy Autopilot",
      "2026-12-11T15:40:00.000Z",
      "Total 10.0% concession stays within autonomous policy cap."
    ),
    buildSeedOffer(
      "off-clearledger-1",
      clearledger,
      0,
      "renewed",
      "2026-12-10T09:20:00.000Z",
      "Marcus Chen",
      "2026-12-10T14:05:00.000Z",
      "Full 36,000 EUR ARR renewed on standard terms."
    ),
  ];

  const auditLog: AuditEvent[] = [
    {
      id: "aud-1",
      timestamp: "2026-12-12T10:15:00.000Z",
      actor: "csm",
      actorName: "Elena Vance",
      workflow: "vp_gate",
      summary:
        "Submitted Kinetix Fleet Telemetry renewal offer (18.0% total concession) to VP Revenue Approval Queue.",
      minutesSaved: 35,
    },
    {
      id: "aud-2",
      timestamp: "2026-12-11T15:40:00.000Z",
      actor: "autopilot",
      actorName: "RenewPilot Policy Engine",
      workflow: "sla_credit",
      summary:
        "Auto-approved MediSync Cloud GmbH offer (5.0% SLA credit + 5.0% commercial discount = 10.0% within cap).",
      minutesSaved: 28,
    },
    {
      id: "aud-3",
      timestamp: "2026-12-10T14:05:00.000Z",
      actor: "csm",
      actorName: "Marcus Chen",
      workflow: "qbr_draft",
      summary: "Marked ClearLedger EU renewed at 36,000 EUR Net Retained ARR.",
      minutesSaved: 20,
    },
  ];

  const outbox: OutboxMessage[] = [
    {
      id: "out-1",
      timestamp: "2026-12-12T10:15:00.000Z",
      channel: "slack",
      recipient: "#revops-vp-approvals",
      subject: "VP Sign-Off Needed: Kinetix Fleet Telemetry (18.0% Concession)",
      bodyPreview:
        "Kinetix Fleet Telemetry (54,000 EUR ARR) requires VP Revenue approval for 10% SLA credit + 8% discount (44,280 EUR Net ARR).",
      payloadJson: {
        event: "vp_approval_required",
        offerId: "off-kinetix-1",
        accountId: "acct-kinetix-ops",
        totalConcessionPercent: 18,
        netRetainedArrEur: 44280,
      },
      deliveryStatus: "queued",
      workflow: "vp_gate",
    },
    {
      id: "out-2",
      timestamp: "2026-12-11T15:40:00.000Z",
      channel: "email",
      recipient: "dr.weber@medisync.example",
      subject: "MediSync Cloud GmbH QBR & 2027 Renewal Proposal",
      bodyPreview:
        "Policy-safe renewal offer approved with 5% contractual SLA credit and 5% early renewal incentive (37,800 EUR Net ARR).",
      payloadJson: {
        event: "offer_auto_approved",
        offerId: "off-medisync-1",
        accountId: "acct-medisync",
        netRetainedArrEur: 37800,
      },
      deliveryStatus: "dispatched",
      workflow: "sla_credit",
    },
  ];

  return {
    version: 1,
    accounts: SEED_ACCOUNTS.map((a) => ({
      ...a,
      incidents: a.incidents.map((inc) => ({ ...inc })),
    })),
    offers,
    policy: { ...DEFAULT_REVOPS_POLICY },
    auditLog,
    outbox,
    metrics: {
      estimatedMinutesSaved: 83,
      qbrBriefsDrafted: 3,
      vpEscalationsResolved: 1,
    },
  };
}
