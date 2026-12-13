import { describe, expect, it } from "vitest";
import { SEED_ACCOUNTS } from "@/lib/data/seed";
import { buildArrForecastCsv, sanitizeCsvCell } from "@/lib/domain/csv";
import { computeHealthScore } from "@/lib/domain/health-score";
import { buildQbrProposalMarkdown } from "@/lib/domain/qbr-doc";
import { evaluateRenewalOffer, resolveAccountProjection } from "@/lib/domain/renewal-offer";
import { computeSlaCredit, resolveEffectiveUptime } from "@/lib/domain/sla-credit";
import { DEFAULT_REVOPS_POLICY, RevOpsPolicySchema } from "@/lib/storage/types";

describe("Health Score Engine", () => {
  it("computes exact penalties and HIGH_CHURN_RISK for NordicPay Ledger AB", () => {
    const nordicPay = SEED_ACCOUNTS.find((a) => a.id === "acct-nordicpay")!;
    const result = computeHealthScore(nordicPay, DEFAULT_REVOPS_POLICY);

    // 19/50 = 0.38 -> shortfall 0.37 * 45 = 16.65
    // usageTrendDelta -0.42 -> 0.42 * 25 = 10.5
    // 2 P1 tickets -> 2 * 12 = 24
    // 100 - 16.65 - 10.5 - 24 = 48.85 -> 49
    expect(result.seatUtilizationRatio).toBe(0.38);
    expect(result.seatGapPenalty).toBe(16.65);
    expect(result.usageDropPenalty).toBe(10.5);
    expect(result.p1TicketPenalty).toBe(24);
    expect(result.healthScore).toBe(49);
    expect(result.riskTier).toBe("HIGH_CHURN_RISK");
  });

  it("handles zero contracted seats safely without NaN", () => {
    const result = computeHealthScore({
      contractedSeats: 0,
      activeSeats: 10,
      usageTrendDelta: 0,
      unresolvedP1Tickets: 0,
    });
    expect(result.seatUtilizationRatio).toBe(0);
    expect(Number.isNaN(result.healthScore)).toBe(false);
    expect(result.healthScore).toBe(66);
    expect(result.riskTier).toBe("WATCH");
  });

  it("caps health score at 100 when seat utilization exceeds 100%", () => {
    const result = computeHealthScore({
      contractedSeats: 50,
      activeSeats: 65,
      usageTrendDelta: 0.25,
      unresolvedP1Tickets: 0,
    });
    expect(result.seatUtilizationRatio).toBe(1.3);
    expect(result.healthScore).toBe(100);
    expect(result.riskTier).toBe("HEALTHY");
  });
});

describe("Contractual SLA Credit & VP Discount Gate", () => {
  it("evaluates exact SLA credit tiers across boundaries", () => {
    expect(computeSlaCredit(24000, 99.9).slaCreditPercent).toBe(0);
    expect(computeSlaCredit(24000, 99.89).slaCreditPercent).toBe(5);
    expect(computeSlaCredit(24000, 99.5).slaCreditPercent).toBe(5);
    expect(computeSlaCredit(24000, 99.4).slaCreditPercent).toBe(10);
    expect(computeSlaCredit(24000, 99.0).slaCreditPercent).toBe(10);
    expect(computeSlaCredit(24000, 98.99).slaCreditPercent).toBe(20);
  });

  it("computes exact 24,000 EUR NordicPay SLA credit and VP escalation boundary", () => {
    const safeEval = evaluateRenewalOffer({
      arrEur: 24000,
      measuredUptimePercent: 99.4,
      commercialDiscountPercent: 0,
    });

    expect(safeEval.sla.slaCreditPercent).toBe(10);
    expect(safeEval.sla.monthlyFeeEur).toBe(2000);
    expect(safeEval.sla.monthlySlaCreditEur).toBe(200);
    expect(safeEval.sla.annualCreditImpactEur).toBe(2400);
    expect(safeEval.totalConcessionPercent).toBe(10);
    expect(safeEval.netRetainedArrEur).toBe(21600);
    expect(safeEval.gateVerdict).toBe("AUTO_ELIGIBLE");
    expect(safeEval.policySafeCommercialDiscountPercent).toBe(0);

    const escalatedEval = evaluateRenewalOffer({
      arrEur: 24000,
      measuredUptimePercent: 99.4,
      commercialDiscountPercent: 10,
    });
    expect(escalatedEval.totalConcessionPercent).toBe(20);
    expect(escalatedEval.totalConcessionEur).toBe(4800);
    expect(escalatedEval.netRetainedArrEur).toBe(19200);
    expect(escalatedEval.gateVerdict).toBe("NEEDS_VP_APPROVAL");
  });

  it("computes remaining policy-safe commercial discount headroom for 5% SLA tier", () => {
    const eval5 = evaluateRenewalOffer({
      arrEur: 42000,
      measuredUptimePercent: 99.6,
      commercialDiscountPercent: 5,
    });
    expect(eval5.sla.slaCreditPercent).toBe(5);
    expect(eval5.policySafeCommercialDiscountPercent).toBe(5);
    expect(eval5.gateVerdict).toBe("AUTO_ELIGIBLE");
    expect(eval5.netRetainedArrEur).toBe(37800);
  });

  it("selects worst incident uptime across billing period incidents", () => {
    const worst = resolveEffectiveUptime(99.8, [
      {
        id: "1",
        date: "2026-11-01",
        summary: "Minor latency",
        measuredUptimePercent: 99.7,
        severity: "P2",
        resolved: true,
      },
      {
        id: "2",
        date: "2026-11-15",
        summary: "Gateway outage",
        measuredUptimePercent: 98.9,
        severity: "P1",
        resolved: false,
      },
    ]);
    expect(worst).toBe(98.9);
  });

  it("rejects non-monotonic SLA policy thresholds", () => {
    const invalid = RevOpsPolicySchema.safeParse({
      ...DEFAULT_REVOPS_POLICY,
      tier2MinUptime: 99.95,
    });
    expect(invalid.success).toBe(false);
  });
});

describe("CSV Forecast & QBR Proposal Exports", () => {
  it("neutralizes spreadsheet formula injection in CSV cells", () => {
    expect(sanitizeCsvCell("=CMD('calc')")).toBe(`"'=CMD('calc')"`);
    expect(sanitizeCsvCell("+SUM(A1:A2)")).toBe(`"'+SUM(A1:A2)"`);
    expect(sanitizeCsvCell(`NordicPay "AB"`)).toBe(`"NordicPay ""AB"""`);
  });

  it("builds complete RFC-4180 ARR forecast CSV and QBR markdown", () => {
    const csv = buildArrForecastCsv(SEED_ACCOUNTS, [], DEFAULT_REVOPS_POLICY);
    const lines = csv.split("\r\n");
    expect(lines.length).toBe(SEED_ACCOUNTS.length + 1);
    expect(lines[0]).toContain("Net Retained ARR (EUR)");
    expect(csv).toContain("NordicPay Ledger AB");

    const nordic = SEED_ACCOUNTS.find((a) => a.id === "acct-nordicpay")!;
    const evalOffer = evaluateRenewalOffer({
      arrEur: nordic.arrEur,
      measuredUptimePercent: nordic.measuredUptimePercent,
      commercialDiscountPercent: 10,
    });
    const doc = buildQbrProposalMarkdown({
      id: "off-test",
      accountId: nordic.id,
      companyName: nordic.companyName,
      industry: nordic.industry,
      accountOwner: nordic.accountOwner,
      arrEur: nordic.arrEur,
      daysToRenewal: nordic.daysToRenewal,
      renewalDate: nordic.renewalDate,
      healthScore: 49,
      riskTier: "HIGH_CHURN_RISK",
      measuredUptimePercent: nordic.measuredUptimePercent,
      slaCreditPercent: evalOffer.sla.slaCreditPercent,
      monthlyFeeEur: evalOffer.sla.monthlyFeeEur,
      monthlySlaCreditEur: evalOffer.sla.monthlySlaCreditEur,
      annualCreditImpactEur: evalOffer.sla.annualCreditImpactEur,
      commercialDiscountPercent: evalOffer.commercialDiscountPercent,
      totalConcessionPercent: evalOffer.totalConcessionPercent,
      totalConcessionEur: evalOffer.totalConcessionEur,
      netRetainedArrEur: evalOffer.netRetainedArrEur,
      gateVerdict: evalOffer.gateVerdict,
      status: "pending_vp_approval",
      qbrBrief: null,
      sourceNotes: "",
      aiEngine: "deterministic-fallback",
      decidedBy: null,
      decidedAt: null,
      decisionNote: null,
      createdAt: "2026-12-13T12:00:00.000Z",
    });
    expect(doc).toContain("RENEWPILOT - EXECUTIVE QBR & CONTRACTUAL RENEWAL PROPOSAL");
    expect(doc).toContain("19,200.00 EUR");
  });

  it("ignores rejected commercial discounts in projection and CSV while keeping Rejected status", () => {
    const nordic = SEED_ACCOUNTS.find((a) => a.id === "acct-nordicpay")!;
    const rejectedOffer = {
      id: "off-rejected",
      accountId: nordic.id,
      companyName: nordic.companyName,
      industry: nordic.industry,
      accountOwner: nordic.accountOwner,
      arrEur: nordic.arrEur,
      daysToRenewal: nordic.daysToRenewal,
      renewalDate: nordic.renewalDate,
      healthScore: 49,
      riskTier: "HIGH_CHURN_RISK" as const,
      measuredUptimePercent: 99.4,
      slaCreditPercent: 10,
      monthlyFeeEur: 2000,
      monthlySlaCreditEur: 200,
      annualCreditImpactEur: 2400,
      commercialDiscountPercent: 20,
      totalConcessionPercent: 30,
      totalConcessionEur: 7200,
      netRetainedArrEur: 16800,
      gateVerdict: "NEEDS_VP_APPROVAL" as const,
      status: "rejected" as const,
      qbrBrief: null,
      sourceNotes: "",
      aiEngine: "deterministic-fallback" as const,
      decidedBy: "VP Revenue",
      decidedAt: "2026-12-13T12:00:00.000Z",
      decisionNote: "Too high",
      createdAt: "2026-12-13T11:00:00.000Z",
    };

    const projection = resolveAccountProjection(nordic, rejectedOffer, DEFAULT_REVOPS_POLICY);
    expect(projection.evaluation.commercialDiscountPercent).toBe(0);
    expect(projection.evaluation.netRetainedArrEur).toBe(21600);
    expect(projection.pipelineStatusLabel).toBe("Rejected / Re-Scope");

    const csv = buildArrForecastCsv([nordic], [rejectedOffer], DEFAULT_REVOPS_POLICY);
    expect(csv).toContain('"21600.00"');
    expect(csv).toContain('"Rejected / Re-Scope"');
  });

  it("handles 20% mandatory SLA tier and clamps commercial discount at 30%", () => {
    const eval20 = evaluateRenewalOffer({
      arrEur: 48000,
      measuredUptimePercent: 98.8,
      commercialDiscountPercent: 45,
    });
    expect(eval20.sla.slaCreditPercent).toBe(20);
    expect(eval20.commercialDiscountPercent).toBe(30);
    expect(eval20.policySafeCommercialDiscountPercent).toBe(0);
    expect(eval20.needsVpApproval).toBe(true);
    expect(eval20.gateVerdict).toBe("NEEDS_VP_APPROVAL");
  });
});
