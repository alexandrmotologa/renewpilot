import { describe, expect, it } from "vitest";
import { buildQbrFallback, extractSignalsFromNotes } from "@/lib/ai/fallback";
import { evaluateRateLimitStep } from "@/lib/ai/rate-limit";
import { createSeedState } from "@/lib/data/seed";
import {
  applyAddAccount,
  applyDecideOffer,
  applySubmitOffer,
  applyUpdatePolicy,
} from "@/lib/storage/local-store";
import { DEFAULT_REVOPS_POLICY, QbrDraftSchema } from "@/lib/storage/types";
import {
  validateNoteFileMagicBytes,
  validatePublicWebhookUrl,
} from "@/lib/utils/security";

describe("AI Fallback & QBR Signal Extraction", () => {
  it("extracts seat drop, P1 count, uptime, and competitor risk from QBR notes", () => {
    const signals = extractSignalsFromNotes(
      "Active seats dropped 42% after two P1 tickets and 99.4% uptime. Customer evaluating alternative vendor."
    );
    expect(signals.detectedUsageDeltaPercent).toBe(-42);
    expect(signals.mentionedP1Count).toBe(2);
    expect(signals.mentionedUptimePercent).toBe(99.4);
    expect(signals.competitorThreat).toBeTruthy();
  });

  it("synthesizes a schema-valid deterministic QBR brief", () => {
    const state = createSeedState();
    const nordic = state.accounts.find((a) => a.id === "acct-nordicpay")!;
    const brief = buildQbrFallback({
      account: nordic,
      activeSeats: nordic.activeSeats,
      contractedSeats: nordic.contractedSeats,
      usageTrendDelta: nordic.usageTrendDelta,
      unresolvedP1Tickets: nordic.unresolvedP1Tickets,
      measuredUptimePercent: nordic.measuredUptimePercent,
      commercialDiscountPercent: 0,
      notes: nordic.notes,
      policy: state.policy,
    });
    const parsed = QbrDraftSchema.safeParse(brief);
    expect(parsed.success).toBe(true);
    expect(brief.executiveSummary).toContain("21,600.00 EUR");
  });
});

describe("Security Guardrails & Rate Limiting", () => {
  it("blocks private, loopback, metadata, credentialed, and non-HTTP webhook URLs", () => {
    expect(validatePublicWebhookUrl("http://localhost:3000/hook").ok).toBe(false);
    expect(validatePublicWebhookUrl("http://127.0.0.1/hook").ok).toBe(false);
    expect(validatePublicWebhookUrl("http://169.254.169.254/latest/meta-data").ok).toBe(false);
    expect(validatePublicWebhookUrl("http://10.0.0.5/hook").ok).toBe(false);
    expect(validatePublicWebhookUrl("http://[::1]/hook").ok).toBe(false);
    expect(validatePublicWebhookUrl("https://user:pass@hooks.slack.com/123").ok).toBe(false);
    expect(validatePublicWebhookUrl("ftp://example.com/hook").ok).toBe(false);
    expect(validatePublicWebhookUrl("https://hooks.slack.com/services/T00/B00/XXX").ok).toBe(true);
  });

  it("verifies binary magic bytes for PDF and DOCX uploads", () => {
    expect(
      validateNoteFileMagicBytes("qbr.pdf", Buffer.from("%PDF-1.7 sample")).ok
    ).toBe(true);
    expect(
      validateNoteFileMagicBytes("qbr.pdf", Buffer.from("<html>not a pdf")).ok
    ).toBe(false);
    expect(
      validateNoteFileMagicBytes("qbr.docx", Buffer.from([0x50, 0x4b, 0x03, 0x04])).ok
    ).toBe(true);
    expect(
      validateNoteFileMagicBytes("qbr.docx", Buffer.from("plain text spoof")).ok
    ).toBe(false);
  });

  it("enforces burst and daily sliding-window rate limits", () => {
    const t0 = Date.UTC(2026, 11, 13, 12, 0, 0);
    let hits: number[] = [];
    let dayKey = "2026-12-13";
    let dayCount = 0;

    for (let i = 0; i < 5; i++) {
      const step = evaluateRateLimitStep({
        windowHits: hits,
        dayKey,
        dayCount,
        nowMs: t0 + i * 1000,
      });
      expect(step.info.allowed).toBe(true);
      hits = step.nextWindowHits;
      dayKey = step.nextDayKey;
      dayCount = step.nextDayCount;
    }

    const blocked = evaluateRateLimitStep({
      windowHits: hits,
      dayKey,
      dayCount,
      nowMs: t0 + 10_000,
    });
    expect(blocked.info.allowed).toBe(false);
    expect(blocked.info.limitReason).toBe("2m_burst");
  });
});

describe("Workspace Mutations & VP Escalation Flows", () => {
  it("auto-approves within policy cap and escalates above 10%", () => {
    const seed = createSeedState();

    const { nextState: s1, createdOffer: autoOffer } = applySubmitOffer(seed, {
      accountId: "acct-nordicpay",
      activeSeats: 19,
      contractedSeats: 50,
      usageTrendDelta: -0.42,
      unresolvedP1Tickets: 2,
      measuredUptimePercent: 99.4,
      commercialDiscountPercent: 0,
      sourceNotes: "Policy-safe SLA credit only",
      qbrBrief: null,
      aiEngine: "deterministic-fallback",
    });
    expect(autoOffer.gateVerdict).toBe("AUTO_ELIGIBLE");
    expect(autoOffer.status).toBe("auto_approved");
    expect(autoOffer.netRetainedArrEur).toBe(21600);

    const { nextState: s2, createdOffer: escalatedOffer } = applySubmitOffer(s1, {
      accountId: "acct-nordicpay",
      activeSeats: 19,
      contractedSeats: 50,
      usageTrendDelta: -0.42,
      unresolvedP1Tickets: 2,
      measuredUptimePercent: 99.4,
      commercialDiscountPercent: 10,
      sourceNotes: "Customer demanded extra 10% commercial discount",
      qbrBrief: null,
      aiEngine: "deterministic-fallback",
    });
    expect(escalatedOffer.gateVerdict).toBe("NEEDS_VP_APPROVAL");
    expect(escalatedOffer.status).toBe("pending_vp_approval");
    expect(escalatedOffer.netRetainedArrEur).toBe(19200);

    const { nextState: s3 } = applyDecideOffer(s2, {
      offerId: escalatedOffer.id,
      decision: "counter_offer",
      counterCommercialDiscountPercent: 0,
      note: "Capped at contractual 10% SLA credit only",
    });
    const decided = s3.offers.find((o) => o.id === escalatedOffer.id)!;
    expect(decided.status).toBe("counter_offered");
    expect(decided.netRetainedArrEur).toBe(21600);
    expect(decided.gateVerdict).toBe("AUTO_ELIGIBLE");
  });

  it("updates policy and adds new customer account cleanly", () => {
    const seed = createSeedState();
    const updatedPolicy = applyUpdatePolicy(seed, {
      ...DEFAULT_REVOPS_POLICY,
      maxAutoDiscountPercent: 12,
    });
    expect(updatedPolicy.policy.maxAutoDiscountPercent).toBe(12);

    const added = applyAddAccount(updatedPolicy, {
      companyName: "Baltic Cloud Freight",
      industry: "Logistics",
      accountOwner: "Elena Vance",
      csmEmail: "elena@renewpilot.io",
      executiveSponsor: "Jonas Petrauskas (VP Ops)",
      arrEur: 30000,
      contractedSeats: 60,
      activeSeats: 48,
      usageTrendDelta: 0.05,
      unresolvedP1Tickets: 0,
      measuredUptimePercent: 99.95,
      daysToRenewal: 40,
      renewalDate: "2027-01-22",
      incidents: [],
      notes: "",
    });
    expect(added.accounts.length).toBe(seed.accounts.length + 1);
    expect(added.accounts[0].companyName).toBe("Baltic Cloud Freight");
  });
});
