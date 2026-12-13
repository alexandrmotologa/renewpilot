import { computeHealthScore } from "../domain/health-score";
import { riskTierLabel } from "../domain/labels";
import { evaluateRenewalOffer } from "../domain/renewal-offer";
import {
  AccountContract,
  QbrDraft,
  QbrSignals,
  RevOpsPolicy,
} from "../storage/types";

export interface QbrSynthesisInput {
  account: AccountContract;
  activeSeats: number;
  contractedSeats: number;
  usageTrendDelta: number;
  unresolvedP1Tickets: number;
  measuredUptimePercent: number;
  commercialDiscountPercent: number;
  notes: string;
  policy: RevOpsPolicy;
}

export function extractSignalsFromNotes(notes: string): QbrSignals {
  const text = notes.slice(0, 20_000);
  if (!text.trim()) {
    return {};
  }

  let detectedUsageDeltaPercent: number | null = null;
  const dropMatch = text.match(
    /(?:drop(?:ped)?|down|declin(?:e|ed)|fell|decrease[d]?)\s+(?:by\s+)?(\d{1,3}(?:\.\d+)?)\s*%/i
  );
  if (dropMatch) {
    detectedUsageDeltaPercent = -Math.min(100, Number(dropMatch[1]));
  } else {
    const signedDeltaMatch = text.match(/usage[^.\n]{0,40}?(-?\d{1,3}(?:\.\d+)?)\s*%/i);
    if (signedDeltaMatch) {
      detectedUsageDeltaPercent = Number(signedDeltaMatch[1]);
    }
  }

  let mentionedP1Count: number | null = null;
  const p1NumberMatch = text.match(
    /(\d{1,2})\s+(?:unresolved\s+|open\s+|critical\s+)?(?:P1|sev-?1|critical)\s+(?:tickets?|incidents?|bugs?)/i
  );
  if (p1NumberMatch) {
    mentionedP1Count = Number(p1NumberMatch[1]);
  } else if (/\btwo\s+(?:unresolved\s+|open\s+)?(?:P1|sev-?1|critical)/i.test(text)) {
    mentionedP1Count = 2;
  } else if (/\bthree\s+(?:unresolved\s+|open\s+)?(?:P1|sev-?1|critical)/i.test(text)) {
    mentionedP1Count = 3;
  } else if (/\bone\s+(?:unresolved\s+|open\s+)?(?:P1|sev-?1|critical)/i.test(text)) {
    mentionedP1Count = 1;
  }

  let mentionedUptimePercent: number | null = null;
  const uptimeMatches = [...text.matchAll(/(\b9\d\.\d{1,3})\s*%/g)].map((m) =>
    Number(m[1])
  );
  if (uptimeMatches.length > 0) {
    mentionedUptimePercent = Math.min(...uptimeMatches);
  }

  let competitorThreat: string | null = null;
  if (/competitor|alternative\s+vendor|rfp|evaluating\s+other|churn/i.test(text)) {
    competitorThreat = "Active vendor evaluation or competitive renewal pressure noted";
  }

  return {
    detectedUsageDeltaPercent,
    mentionedP1Count,
    mentionedUptimePercent,
    competitorThreat,
  };
}

export function buildQbrFallback(input: QbrSynthesisInput): QbrDraft {
  const health = computeHealthScore(
    {
      contractedSeats: input.contractedSeats,
      activeSeats: input.activeSeats,
      usageTrendDelta: input.usageTrendDelta,
      unresolvedP1Tickets: input.unresolvedP1Tickets,
    },
    input.policy
  );

  const evaluation = evaluateRenewalOffer({
    arrEur: input.account.arrEur,
    measuredUptimePercent: input.measuredUptimePercent,
    commercialDiscountPercent: input.commercialDiscountPercent,
    policy: input.policy,
  });

  const extractedSignals = extractSignalsFromNotes(input.notes);
  const deltaPct = Math.round(input.usageTrendDelta * 100);
  const sponsorFirst = input.account.executiveSponsor.split(" (")[0];

  const rootCauseDrivers: string[] = [];
  if (health.seatUtilizationRatio < input.policy.seatTargetRatio) {
    rootCauseDrivers.push(
      `Seat adoption dropped to ${input.activeSeats}/${input.contractedSeats} active seats (${health.seatUtilizationPercent.toFixed(0)}%, below the ${Math.round(input.policy.seatTargetRatio * 100)}% baseline).`
    );
  }
  if (input.usageTrendDelta < 0) {
    rootCauseDrivers.push(
      `Trailing 30-day workspace activity contracted by ${Math.abs(deltaPct)}% compared to the prior 30-day window.`
    );
  }
  if (input.unresolvedP1Tickets > 0) {
    rootCauseDrivers.push(
      `${input.unresolvedP1Tickets} unresolved P1 critical incident(s) are blocking full production rollout.`
    );
  }
  if (evaluation.sla.slaBreached) {
    rootCauseDrivers.push(
      `Measured uptime of ${evaluation.sla.measuredUptimePercent.toFixed(2)}% breached the ${input.policy.tier1MinUptime.toFixed(1)}% contractual SLA threshold.`
    );
  }
  if (extractedSignals.competitorThreat) {
    rootCauseDrivers.push(extractedSignals.competitorThreat + ".");
  }
  if (rootCauseDrivers.length === 0) {
    rootCauseDrivers.push(
      `Account telemetry remains healthy (${health.seatUtilizationPercent.toFixed(0)}% seat utilization, ${evaluation.sla.measuredUptimePercent.toFixed(2)}% uptime).`
    );
  }

  const executiveSummary = `${input.account.companyName} (${input.account.arrEur.toLocaleString("en-US")} EUR ARR, renewing in ${input.account.daysToRenewal} days on ${input.account.renewalDate}) carries a ${health.healthScore}/100 Health Score (${riskTierLabel(health.riskTier)}). Combined retention concession is ${evaluation.totalConcessionPercent.toFixed(1)}% (${evaluation.sla.slaCreditPercent.toFixed(1)}% contractual SLA credit plus ${evaluation.commercialDiscountPercent.toFixed(1)}% commercial discount), preserving ${evaluation.netRetainedArrEur.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} EUR Net Retained ARR.`;

  const slaCreditJustification = evaluation.sla.slaBreached
    ? `At ${evaluation.sla.measuredUptimePercent.toFixed(2)}% measured uptime (${evaluation.sla.breachedTierLabel}), the master service agreement triggers an automatic ${evaluation.sla.slaCreditPercent.toFixed(1)}% SLA credit (${evaluation.sla.monthlySlaCreditEur.toFixed(2)} EUR monthly baseline; ${evaluation.sla.annualCreditImpactEur.toFixed(2)} EUR annual renewal credit equivalent). ${evaluation.needsVpApproval ? `Because total concessions (${evaluation.totalConcessionPercent.toFixed(1)}%) exceed the ${input.policy.maxAutoDiscountPercent}% autonomous threshold, VP Revenue sign-off is required prior to dispatch.` : `Total concession stays within the ${input.policy.maxAutoDiscountPercent}% policy cap and is eligible for autonomous issuance.`}`
    : `Measured uptime of ${evaluation.sla.measuredUptimePercent.toFixed(2)}% satisfies the ${input.policy.tier1MinUptime.toFixed(1)}% contractual SLA commitment, resulting in 0.0% SLA credit owed. ${evaluation.needsVpApproval ? `The proposed ${evaluation.commercialDiscountPercent.toFixed(1)}% commercial discount exceeds the ${input.policy.maxAutoDiscountPercent}% policy cap and requires VP Revenue approval.` : `Any commercial concession up to ${input.policy.maxAutoDiscountPercent}% remains within autonomous authority.`}`;

  const recommendedRescuePlan: string[] = [
    input.unresolvedP1Tickets > 0
      ? `Assign an engineering owner to resolve all ${input.unresolvedP1Tickets} open P1 ticket(s) within 7 business days and publish RCA summary.`
      : "Deliver monthly reliability scorecard confirming zero open P1 incidents ahead of renewal.",
    health.seatUtilizationRatio < input.policy.seatTargetRatio
      ? `Run a targeted 30-day enablement sprint with ${sponsorFirst} to reactivate idle seats from ${input.activeSeats} toward ${Math.ceil(input.contractedSeats * input.policy.seatTargetRatio)} seats.`
      : "Lock multi-year seat pricing and evaluate expansion seats for high-adoption teams.",
    evaluation.needsVpApproval
      ? `Route the ${evaluation.totalConcessionPercent.toFixed(1)}% concession package through VP Revenue approval before sending final order form.`
      : `Issue policy-safe renewal proposal (${evaluation.totalConcessionPercent.toFixed(1)}% total concession, ${evaluation.netRetainedArrEur.toLocaleString("en-US")} EUR Net ARR) directly to ${sponsorFirst}.`,
  ];

  const customerEmailDraft = `Subject: ${input.account.companyName} QBR Review & 2027 Renewal Proposal\n\nHi ${sponsorFirst},\n\nAhead of our ${input.account.renewalDate} renewal, our team audited ${input.account.companyName}'s platform telemetry and service uptime over the trailing period.\n\n1. Reliability & SLA Credit: Measured uptime was ${evaluation.sla.measuredUptimePercent.toFixed(2)}%. ${evaluation.sla.slaBreached ? `We are proactively applying your contractual ${evaluation.sla.slaCreditPercent.toFixed(1)}% SLA credit (${evaluation.sla.annualCreditImpactEur.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} EUR annual renewal credit equivalent).` : "All contractual uptime targets were met without SLA breaches."}\n2. Adoption & Technical Resolution: Active usage stands at ${input.activeSeats} of ${input.contractedSeats} seats. ${input.unresolvedP1Tickets > 0 ? `Our engineering lead is prioritizing your ${input.unresolvedP1Tickets} open P1 ticket(s) prior to the renewal lock date.` : "Zero critical tickets remain open."}\n3. Renewal Terms: Total renewal concession of ${evaluation.totalConcessionPercent.toFixed(1)}% brings your Net Annual Investment to ${evaluation.netRetainedArrEur.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} EUR.\n\nLet us know if you would like to review this package together on Thursday.\n\nBest regards,\n${input.account.accountOwner}`;

  return {
    executiveSummary,
    rootCauseDrivers,
    slaCreditJustification,
    recommendedRescuePlan,
    customerEmailDraft,
    extractedSignals,
  };
}
