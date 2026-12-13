import { computeHealthScore } from "../domain/health-score";
import { evaluateRenewalOffer } from "../domain/renewal-offer";
import { createSeedState } from "../data/seed";
import {
  AccountContract,
  AuditEvent,
  OutboxMessage,
  RenewalOffer,
  RenewAppState,
  RevOpsPolicy,
  SubmitOfferPayload,
} from "./types";

export const LOCAL_STORAGE_KEY = "renewpilot-workspace-v1";

export type VpDecisionAction = "approve" | "counter_offer" | "mark_renewed" | "reject";

export function readLocalWorkspace(): RenewAppState {
  if (typeof window === "undefined") {
    return createSeedState();
  }
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) {
      const seed = createSeedState();
      window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    const parsed = JSON.parse(raw) as RenewAppState;
    if (!parsed || !Array.isArray(parsed.accounts) || !Array.isArray(parsed.offers)) {
      const seed = createSeedState();
      window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    return parsed;
  } catch {
    return createSeedState();
  }
}

export function writeLocalWorkspace(state: RenewAppState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function applySubmitOffer(
  state: RenewAppState,
  payload: SubmitOfferPayload
): { nextState: RenewAppState; createdOffer: RenewalOffer } {
  const account = state.accounts.find((a) => a.id === payload.accountId);
  if (!account) {
    throw new Error(`Account not found: ${payload.accountId}`);
  }

  const nowIso = new Date().toISOString();
  const updatedAccount: AccountContract = {
    ...account,
    activeSeats: payload.activeSeats,
    contractedSeats: payload.contractedSeats,
    usageTrendDelta: payload.usageTrendDelta,
    unresolvedP1Tickets: payload.unresolvedP1Tickets,
    measuredUptimePercent: payload.measuredUptimePercent,
    notes: payload.sourceNotes || account.notes,
  };

  const health = computeHealthScore(updatedAccount, state.policy);
  const evaluation = evaluateRenewalOffer({
    arrEur: updatedAccount.arrEur,
    measuredUptimePercent: updatedAccount.measuredUptimePercent,
    commercialDiscountPercent: payload.commercialDiscountPercent,
    policy: state.policy,
  });

  const offerId = makeId("off");
  const isAuto = evaluation.gateVerdict === "AUTO_ELIGIBLE";
  const createdOffer: RenewalOffer = {
    id: offerId,
    accountId: updatedAccount.id,
    companyName: updatedAccount.companyName,
    industry: updatedAccount.industry,
    accountOwner: updatedAccount.accountOwner,
    arrEur: updatedAccount.arrEur,
    daysToRenewal: updatedAccount.daysToRenewal,
    renewalDate: updatedAccount.renewalDate,
    healthScore: health.healthScore,
    riskTier: health.riskTier,
    measuredUptimePercent: evaluation.sla.measuredUptimePercent,
    slaCreditPercent: evaluation.sla.slaCreditPercent,
    monthlyFeeEur: evaluation.sla.monthlyFeeEur,
    monthlySlaCreditEur: evaluation.sla.monthlySlaCreditEur,
    annualCreditImpactEur: evaluation.sla.annualCreditImpactEur,
    commercialDiscountPercent: evaluation.commercialDiscountPercent,
    totalConcessionPercent: evaluation.totalConcessionPercent,
    totalConcessionEur: evaluation.totalConcessionEur,
    netRetainedArrEur: evaluation.netRetainedArrEur,
    gateVerdict: evaluation.gateVerdict,
    status: isAuto ? "auto_approved" : "pending_vp_approval",
    qbrBrief: payload.qbrBrief,
    sourceNotes: payload.sourceNotes,
    aiEngine: payload.aiEngine,
    decidedBy: isAuto ? "Policy Autopilot" : null,
    decidedAt: isAuto ? nowIso : null,
    decisionNote: isAuto
      ? `Total ${evaluation.totalConcessionPercent.toFixed(1)}% concession within ${state.policy.maxAutoDiscountPercent}% autonomous cap.`
      : null,
    createdAt: nowIso,
  };

  const auditEvent: AuditEvent = {
    id: makeId("aud"),
    timestamp: nowIso,
    actor: isAuto ? "autopilot" : "csm",
    actorName: isAuto ? "RenewPilot Policy Engine" : updatedAccount.accountOwner,
    workflow: isAuto ? "sla_credit" : "vp_gate",
    summary: isAuto
      ? `Auto-approved ${updatedAccount.companyName} offer (${evaluation.totalConcessionPercent.toFixed(1)}% total concession, ${evaluation.netRetainedArrEur.toLocaleString("en-US")} EUR Net ARR).`
      : `Locked ${updatedAccount.companyName} offer (${evaluation.totalConcessionPercent.toFixed(1)}% total concession) for VP Revenue approval.`,
    minutesSaved: 32,
  };

  const outboxMsg: OutboxMessage = isAuto
    ? {
        id: makeId("out"),
        timestamp: nowIso,
        channel: "email",
        recipient: updatedAccount.csmEmail,
        subject: `Auto-Approved QBR Proposal Ready: ${updatedAccount.companyName}`,
        bodyPreview: `Policy-safe offer (${evaluation.sla.slaCreditPercent}% SLA credit + ${evaluation.commercialDiscountPercent}% discount) cleared for ${updatedAccount.companyName}.`,
        payloadJson: {
          event: "offer_auto_approved",
          offerId,
          accountId: updatedAccount.id,
          netRetainedArrEur: evaluation.netRetainedArrEur,
        },
        deliveryStatus: "queued",
        workflow: "sla_credit",
      }
    : {
        id: makeId("out"),
        timestamp: nowIso,
        channel: "slack",
        recipient: "#revops-vp-approvals",
        subject: `VP Sign-Off Required: ${updatedAccount.companyName} (${evaluation.totalConcessionPercent.toFixed(1)}% Concession)`,
        bodyPreview: `${updatedAccount.companyName} (${updatedAccount.arrEur.toLocaleString("en-US")} EUR ARR) exceeds ${state.policy.maxAutoDiscountPercent}% cap; Net ARR ${evaluation.netRetainedArrEur.toLocaleString("en-US")} EUR.`,
        payloadJson: {
          event: "vp_approval_required",
          offerId,
          accountId: updatedAccount.id,
          totalConcessionPercent: evaluation.totalConcessionPercent,
          netRetainedArrEur: evaluation.netRetainedArrEur,
        },
        deliveryStatus: "queued",
        workflow: "vp_gate",
      };

  const nextState: RenewAppState = {
    ...state,
    accounts: state.accounts.map((a) => (a.id === updatedAccount.id ? updatedAccount : a)),
    offers: [createdOffer, ...state.offers],
    auditLog: [auditEvent, ...state.auditLog].slice(0, 80),
    outbox: [outboxMsg, ...state.outbox].slice(0, 50),
    metrics: {
      estimatedMinutesSaved: state.metrics.estimatedMinutesSaved + 32,
      qbrBriefsDrafted: state.metrics.qbrBriefsDrafted + (payload.qbrBrief ? 1 : 0),
      vpEscalationsResolved: state.metrics.vpEscalationsResolved,
    },
  };

  return { nextState, createdOffer };
}

export function applyDecideOffer(
  state: RenewAppState,
  params: {
    offerId: string;
    decision: VpDecisionAction;
    decidedBy?: string;
    counterCommercialDiscountPercent?: number;
    note?: string;
  }
): { nextState: RenewAppState } {
  const target = state.offers.find((o) => o.id === params.offerId);
  if (!target) {
    throw new Error(`Renewal offer not found: ${params.offerId}`);
  }

  const nowIso = new Date().toISOString();
  const actorName = params.decidedBy?.trim() || "VP Revenue";

  let updatedOffer: RenewalOffer = { ...target };
  let summary = "";
  let outboxSubject = "";
  let outboxPreview = "";
  let resolvedDelta = 0;

  if (params.decision === "approve") {
    updatedOffer = {
      ...target,
      status: "vp_approved",
      decidedBy: actorName,
      decidedAt: nowIso,
      decisionNote: params.note?.trim() || "VP Revenue approved retention concession.",
    };
    summary = `VP Revenue (${actorName}) approved ${target.companyName} offer (${target.totalConcessionPercent.toFixed(1)}% total concession, ${target.netRetainedArrEur.toLocaleString("en-US")} EUR Net ARR).`;
    outboxSubject = `VP Approved Renewal Offer: ${target.companyName}`;
    outboxPreview = summary;
    resolvedDelta = target.status === "pending_vp_approval" ? 1 : 0;
  } else if (params.decision === "counter_offer") {
    const evalSafe = evaluateRenewalOffer({
      arrEur: target.arrEur,
      measuredUptimePercent: target.measuredUptimePercent,
      commercialDiscountPercent: params.counterCommercialDiscountPercent ?? 0,
      policy: state.policy,
    });
    const nextCommercial =
      params.counterCommercialDiscountPercent !== undefined
        ? evalSafe.commercialDiscountPercent
        : evalSafe.policySafeCommercialDiscountPercent;
    const reEval = evaluateRenewalOffer({
      arrEur: target.arrEur,
      measuredUptimePercent: target.measuredUptimePercent,
      commercialDiscountPercent: nextCommercial,
      policy: state.policy,
    });

    updatedOffer = {
      ...target,
      commercialDiscountPercent: reEval.commercialDiscountPercent,
      totalConcessionPercent: reEval.totalConcessionPercent,
      totalConcessionEur: reEval.totalConcessionEur,
      netRetainedArrEur: reEval.netRetainedArrEur,
      gateVerdict: reEval.gateVerdict,
      status: "counter_offered",
      decidedBy: actorName,
      decidedAt: nowIso,
      decisionNote:
        params.note?.trim() ||
        `Counter-offer issued at ${reEval.totalConcessionPercent.toFixed(1)}% total concession (${reEval.netRetainedArrEur.toLocaleString("en-US")} EUR Net ARR).`,
    };
    summary = `VP Revenue counter-offered ${target.companyName} at ${reEval.totalConcessionPercent.toFixed(1)}% total concession (${reEval.netRetainedArrEur.toLocaleString("en-US")} EUR Net ARR).`;
    outboxSubject = `Counter-Offer Issued: ${target.companyName}`;
    outboxPreview = summary;
    resolvedDelta = target.status === "pending_vp_approval" ? 1 : 0;
  } else if (params.decision === "mark_renewed") {
    updatedOffer = {
      ...target,
      status: "renewed",
      decidedBy: actorName,
      decidedAt: nowIso,
      decisionNote: params.note?.trim() || "Renewal order form countersigned.",
    };
    summary = `Marked ${target.companyName} renewed at ${target.netRetainedArrEur.toLocaleString("en-US")} EUR Net Retained ARR.`;
    outboxSubject = `Account Renewed: ${target.companyName}`;
    outboxPreview = summary;
  } else {
    updatedOffer = {
      ...target,
      status: "rejected",
      decidedBy: actorName,
      decidedAt: nowIso,
      decisionNote: params.note?.trim() || "Escalated discount rejected; re-scope multi-year terms.",
    };
    summary = `VP Revenue rejected ${target.companyName} discount request (${target.totalConcessionPercent.toFixed(1)}%); sent back for re-scope.`;
    outboxSubject = `Offer Re-Scope Required: ${target.companyName}`;
    outboxPreview = summary;
    resolvedDelta = target.status === "pending_vp_approval" ? 1 : 0;
  }

  const auditEvent: AuditEvent = {
    id: makeId("aud"),
    timestamp: nowIso,
    actor: "vp_revenue",
    actorName,
    workflow: "vp_gate",
    summary,
    minutesSaved: 18,
  };

  const outboxMsg: OutboxMessage = {
    id: makeId("out"),
    timestamp: nowIso,
    channel: params.decision === "mark_renewed" ? "webhook" : "email",
    recipient: target.accountOwner,
    subject: outboxSubject,
    bodyPreview: outboxPreview,
    payloadJson: {
      event: `offer_${params.decision}`,
      offerId: updatedOffer.id,
      accountId: updatedOffer.accountId,
      status: updatedOffer.status,
      netRetainedArrEur: updatedOffer.netRetainedArrEur,
    },
    deliveryStatus: "queued",
    workflow: "vp_gate",
  };

  const nextState: RenewAppState = {
    ...state,
    offers: state.offers.map((o) => (o.id === updatedOffer.id ? updatedOffer : o)),
    auditLog: [auditEvent, ...state.auditLog].slice(0, 80),
    outbox: [outboxMsg, ...state.outbox].slice(0, 50),
    metrics: {
      ...state.metrics,
      estimatedMinutesSaved: state.metrics.estimatedMinutesSaved + 18,
      vpEscalationsResolved: state.metrics.vpEscalationsResolved + resolvedDelta,
    },
  };

  return { nextState };
}

export function applyUpdatePolicy(
  state: RenewAppState,
  policy: RevOpsPolicy
): RenewAppState {
  const nowIso = new Date().toISOString();
  const auditEvent: AuditEvent = {
    id: makeId("aud"),
    timestamp: nowIso,
    actor: "vp_revenue",
    actorName: "RevOps Admin",
    workflow: "policy",
    summary: `Updated SLA & discount policy (max auto discount ${policy.maxAutoDiscountPercent}%, tiers ${policy.tier1MinUptime}% / ${policy.tier2MinUptime}% / ${policy.tier3MinUptime}%).`,
    minutesSaved: 10,
  };

  return {
    ...state,
    policy,
    auditLog: [auditEvent, ...state.auditLog].slice(0, 80),
    metrics: {
      ...state.metrics,
      estimatedMinutesSaved: state.metrics.estimatedMinutesSaved + 10,
    },
  };
}

export function applyAddAccount(
  state: RenewAppState,
  account: Omit<AccountContract, "id">
): RenewAppState {
  const nowIso = new Date().toISOString();
  const newAccount: AccountContract = {
    ...account,
    id: makeId("acct"),
  };

  const auditEvent: AuditEvent = {
    id: makeId("aud"),
    timestamp: nowIso,
    actor: "csm",
    actorName: account.accountOwner,
    workflow: "health_audit",
    summary: `Registered account ${account.companyName} (${account.arrEur.toLocaleString("en-US")} EUR ARR, renewal ${account.renewalDate}).`,
    minutesSaved: 8,
  };

  return {
    ...state,
    accounts: [newAccount, ...state.accounts],
    auditLog: [auditEvent, ...state.auditLog].slice(0, 80),
    metrics: {
      ...state.metrics,
      estimatedMinutesSaved: state.metrics.estimatedMinutesSaved + 8,
    },
  };
}

export function applyUpdateOutboxStatus(
  state: RenewAppState,
  outboxId: string,
  deliveryStatus: OutboxMessage["deliveryStatus"]
): RenewAppState {
  const nowIso = new Date().toISOString();
  const target = state.outbox.find((m) => m.id === outboxId);
  const auditEvent: AuditEvent | null = target
    ? {
        id: makeId("aud"),
        timestamp: nowIso,
        actor: "autopilot",
        actorName: "Outbox Dispatcher",
        workflow: "outbox",
        summary: `Webhook dispatch for "${target.subject}" marked ${deliveryStatus}.`,
        minutesSaved: 5,
      }
    : null;

  return {
    ...state,
    outbox: state.outbox.map((m) => (m.id === outboxId ? { ...m, deliveryStatus } : m)),
    auditLog: auditEvent ? [auditEvent, ...state.auditLog].slice(0, 80) : state.auditLog,
  };
}
