import { z } from "zod";

export const RiskTierSchema = z.enum(["HEALTHY", "WATCH", "HIGH_CHURN_RISK"]);
export type RiskTier = z.infer<typeof RiskTierSchema>;

export const GateVerdictSchema = z.enum(["AUTO_ELIGIBLE", "NEEDS_VP_APPROVAL"]);
export type GateVerdict = z.infer<typeof GateVerdictSchema>;

export const OfferStatusSchema = z.enum([
  "auto_approved",
  "pending_vp_approval",
  "vp_approved",
  "counter_offered",
  "renewed",
  "rejected",
]);
export type OfferStatus = z.infer<typeof OfferStatusSchema>;

export const AiProviderChoiceSchema = z.enum([
  "auto",
  "openai",
  "anthropic",
  "gemini",
  "deterministic",
]);
export type AiProviderChoice = z.infer<typeof AiProviderChoiceSchema>;

export const AiEngineUsedSchema = z.enum([
  "openai",
  "anthropic",
  "gemini",
  "deterministic-fallback",
]);
export type AiEngineUsed = z.infer<typeof AiEngineUsedSchema>;

export type AiNoticeReason =
  | "rate_limit_2m"
  | "rate_limit_daily"
  | "provider_quota"
  | "provider_auth"
  | "provider_unavailable";

export const SlaIncidentSchema = z.object({
  id: z.string().min(1).max(64),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  summary: z.string().min(1).max(240),
  measuredUptimePercent: z.number().min(0).max(100),
  severity: z.enum(["P1", "P2"]),
  resolved: z.boolean(),
});
export type SlaIncident = z.infer<typeof SlaIncidentSchema>;

export const AccountContractSchema = z.object({
  id: z.string().min(1).max(64),
  companyName: z.string().min(1).max(120),
  industry: z.string().min(1).max(80),
  accountOwner: z.string().min(1).max(100),
  csmEmail: z.string().email().max(120),
  executiveSponsor: z.string().min(1).max(100),
  arrEur: z.number().min(0).max(50_000_000),
  contractedSeats: z.number().int().min(0).max(100_000),
  activeSeats: z.number().int().min(0).max(150_000),
  usageTrendDelta: z.number().min(-1).max(5),
  unresolvedP1Tickets: z.number().int().min(0).max(500),
  measuredUptimePercent: z.number().min(0).max(100),
  daysToRenewal: z.number().int().min(0).max(730),
  renewalDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  incidents: z.array(SlaIncidentSchema).default([]),
  notes: z.string().max(20_000).default(""),
});
export type AccountContract = z.infer<typeof AccountContractSchema>;

export const RevOpsPolicySchema = z
  .object({
    tier1MinUptime: z.number().min(90).max(99.99),
    tier2MinUptime: z.number().min(85).max(99.95),
    tier3MinUptime: z.number().min(80).max(99.9),
    tier1CreditPercent: z.number().min(0).max(50),
    tier2CreditPercent: z.number().min(0).max(50),
    tier3CreditPercent: z.number().min(0).max(50),
    tier4CreditPercent: z.number().min(0).max(50),
    maxAutoDiscountPercent: z.number().min(0).max(30),
    seatTargetRatio: z.number().min(0.2).max(1),
    seatPenaltyWeight: z.number().min(0).max(100),
    trendPenaltyWeight: z.number().min(0).max(100),
    p1TicketWeight: z.number().min(0).max(50),
    highRiskThreshold: z.number().min(10).max(80),
    watchThreshold: z.number().min(20).max(95),
  })
  .refine(
    (p) =>
      p.tier1MinUptime > p.tier2MinUptime &&
      p.tier2MinUptime > p.tier3MinUptime &&
      p.tier1CreditPercent <= p.tier2CreditPercent &&
      p.tier2CreditPercent <= p.tier3CreditPercent &&
      p.tier3CreditPercent <= p.tier4CreditPercent &&
      p.highRiskThreshold < p.watchThreshold,
    {
      message:
        "SLA uptime thresholds must decrease monotonically, credit percentages must increase monotonically, and high-risk threshold must be below watch threshold.",
    }
  );
export type RevOpsPolicy = z.infer<typeof RevOpsPolicySchema>;

export const QbrSignalsSchema = z.object({
  detectedUsageDeltaPercent: z.number().min(-100).max(500).nullable().optional(),
  mentionedP1Count: z.number().int().min(0).max(100).nullable().optional(),
  mentionedUptimePercent: z.number().min(0).max(100).nullable().optional(),
  competitorThreat: z.string().max(120).nullable().optional(),
});
export type QbrSignals = z.infer<typeof QbrSignalsSchema>;

export const QbrDraftSchema = z.object({
  executiveSummary: z.string().min(10).max(2000),
  rootCauseDrivers: z.array(z.string().min(3).max(400)).min(1).max(6),
  slaCreditJustification: z.string().min(10).max(1500),
  recommendedRescuePlan: z.array(z.string().min(3).max(400)).min(1).max(6),
  customerEmailDraft: z.string().min(20).max(3000),
  extractedSignals: QbrSignalsSchema.optional(),
});
export type QbrDraft = z.infer<typeof QbrDraftSchema>;

export const RenewalOfferSchema = z.object({
  id: z.string().min(1).max(64),
  accountId: z.string().min(1).max(64),
  companyName: z.string().min(1).max(120),
  industry: z.string().min(1).max(80),
  accountOwner: z.string().min(1).max(100),
  arrEur: z.number().min(0).max(50_000_000),
  daysToRenewal: z.number().int().min(0).max(730),
  renewalDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  healthScore: z.number().int().min(0).max(100),
  riskTier: RiskTierSchema,
  measuredUptimePercent: z.number().min(0).max(100),
  slaCreditPercent: z.number().min(0).max(100),
  monthlyFeeEur: z.number().min(0),
  monthlySlaCreditEur: z.number().min(0),
  annualCreditImpactEur: z.number().min(0),
  commercialDiscountPercent: z.number().min(0).max(50),
  totalConcessionPercent: z.number().min(0).max(100),
  totalConcessionEur: z.number().min(0),
  netRetainedArrEur: z.number().min(0),
  gateVerdict: GateVerdictSchema,
  status: OfferStatusSchema,
  qbrBrief: QbrDraftSchema.nullable(),
  sourceNotes: z.string().max(20_000).default(""),
  aiEngine: AiEngineUsedSchema,
  decidedBy: z.string().max(120).nullable(),
  decidedAt: z.string().max(64).nullable(),
  decisionNote: z.string().max(600).nullable(),
  createdAt: z.string().min(1).max(64),
});
export type RenewalOffer = z.infer<typeof RenewalOfferSchema>;

export const AuditEventSchema = z.object({
  id: z.string().min(1).max(64),
  timestamp: z.string().min(1).max(64),
  actor: z.enum(["autopilot", "csm", "vp_revenue"]),
  actorName: z.string().min(1).max(100),
  workflow: z.enum(["health_audit", "sla_credit", "qbr_draft", "vp_gate", "policy", "outbox"]),
  summary: z.string().min(1).max(400),
  minutesSaved: z.number().int().min(0).max(1000),
});
export type AuditEvent = z.infer<typeof AuditEventSchema>;

export const OutboxMessageSchema = z.object({
  id: z.string().min(1).max(64),
  timestamp: z.string().min(1).max(64),
  channel: z.enum(["slack", "email", "webhook"]),
  recipient: z.string().min(1).max(160),
  subject: z.string().min(1).max(200),
  bodyPreview: z.string().min(1).max(500),
  payloadJson: z.record(z.unknown()).default({}),
  deliveryStatus: z.enum(["queued", "dispatched", "failed"]),
  workflow: z.string().min(1).max(80),
});
export type OutboxMessage = z.infer<typeof OutboxMessageSchema>;

export const WorkspaceMetricsSchema = z.object({
  estimatedMinutesSaved: z.number().int().min(0),
  qbrBriefsDrafted: z.number().int().min(0),
  vpEscalationsResolved: z.number().int().min(0),
});
export type WorkspaceMetrics = z.infer<typeof WorkspaceMetricsSchema>;

export const RenewAppStateSchema = z.object({
  version: z.number().int().min(1),
  accounts: z.array(AccountContractSchema),
  offers: z.array(RenewalOfferSchema),
  policy: RevOpsPolicySchema,
  auditLog: z.array(AuditEventSchema),
  outbox: z.array(OutboxMessageSchema),
  metrics: WorkspaceMetricsSchema,
});
export type RenewAppState = z.infer<typeof RenewAppStateSchema>;

export const SubmitOfferPayloadSchema = z.object({
  accountId: z.string().min(1).max(64),
  activeSeats: z.number().int().min(0).max(150_000),
  contractedSeats: z.number().int().min(0).max(100_000),
  usageTrendDelta: z.number().min(-1).max(5),
  unresolvedP1Tickets: z.number().int().min(0).max(500),
  measuredUptimePercent: z.number().min(0).max(100),
  commercialDiscountPercent: z.number().min(0).max(30),
  sourceNotes: z.string().max(20_000).default(""),
  qbrBrief: QbrDraftSchema.nullable().default(null),
  aiEngine: AiEngineUsedSchema.default("deterministic-fallback"),
});
export type SubmitOfferPayload = z.infer<typeof SubmitOfferPayloadSchema>;

export const DEFAULT_REVOPS_POLICY: RevOpsPolicy = {
  tier1MinUptime: 99.9,
  tier2MinUptime: 99.5,
  tier3MinUptime: 99.0,
  tier1CreditPercent: 0,
  tier2CreditPercent: 5,
  tier3CreditPercent: 10,
  tier4CreditPercent: 20,
  maxAutoDiscountPercent: 10,
  seatTargetRatio: 0.75,
  seatPenaltyWeight: 45,
  trendPenaltyWeight: 25,
  p1TicketWeight: 12,
  highRiskThreshold: 50,
  watchThreshold: 75,
};
