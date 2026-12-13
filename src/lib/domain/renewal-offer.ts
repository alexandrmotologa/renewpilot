import {
  AccountContract,
  DEFAULT_REVOPS_POLICY,
  GateVerdict,
  RenewalOffer,
  RevOpsPolicy,
} from "../storage/types";
import { clamp, computeHealthScore, HealthScoreBreakdown, round2 } from "./health-score";
import { offerStatusLabel } from "./labels";
import { computeSlaCredit, resolveEffectiveUptime, SlaCreditResult } from "./sla-credit";

export const MAX_COMMERCIAL_DISCOUNT_PERCENT = 30;

export interface RenewalOfferEvaluation {
  sla: SlaCreditResult;
  commercialDiscountPercent: number;
  commercialDiscountEur: number;
  totalConcessionPercent: number;
  totalConcessionEur: number;
  netRetainedArrEur: number;
  maxAutoDiscountPercent: number;
  policyHeadroomPercent: number;
  policySafeCommercialDiscountPercent: number;
  gateVerdict: GateVerdict;
  needsVpApproval: boolean;
}

export interface AccountProjection {
  account: AccountContract;
  health: HealthScoreBreakdown;
  evaluation: RenewalOfferEvaluation;
  activeOffer: RenewalOffer | undefined;
  pipelineStatusLabel: string;
}

export function evaluateRenewalOffer(params: {
  arrEur: number;
  measuredUptimePercent: number;
  commercialDiscountPercent: number;
  policy?: RevOpsPolicy;
}): RenewalOfferEvaluation {
  const policy = params.policy ?? DEFAULT_REVOPS_POLICY;
  const safeArr = Math.max(0, Number.isFinite(params.arrEur) ? params.arrEur : 0);
  const sla = computeSlaCredit(safeArr, params.measuredUptimePercent, policy);

  const commercialDiscountPercent = round2(
    clamp(
      Number.isFinite(params.commercialDiscountPercent)
        ? params.commercialDiscountPercent
        : 0,
      0,
      MAX_COMMERCIAL_DISCOUNT_PERCENT
    )
  );
  const totalConcessionPercent = round2(
    clamp(sla.slaCreditPercent + commercialDiscountPercent, 0, 100)
  );

  const commercialDiscountEur = round2(
    safeArr * (commercialDiscountPercent / 100)
  );
  const totalConcessionEur = round2(safeArr * (totalConcessionPercent / 100));
  const netRetainedArrEur = round2(Math.max(0, safeArr - totalConcessionEur));

  const policySafeCommercialDiscountPercent = round2(
    Math.max(0, policy.maxAutoDiscountPercent - sla.slaCreditPercent)
  );
  const policyHeadroomPercent = round2(
    policy.maxAutoDiscountPercent - totalConcessionPercent
  );
  const needsVpApproval = totalConcessionPercent > policy.maxAutoDiscountPercent;
  const gateVerdict: GateVerdict = needsVpApproval
    ? "NEEDS_VP_APPROVAL"
    : "AUTO_ELIGIBLE";

  return {
    sla,
    commercialDiscountPercent,
    commercialDiscountEur,
    totalConcessionPercent,
    totalConcessionEur,
    netRetainedArrEur,
    maxAutoDiscountPercent: policy.maxAutoDiscountPercent,
    policyHeadroomPercent,
    policySafeCommercialDiscountPercent,
    gateVerdict,
    needsVpApproval,
  };
}

/**
 * Computes consistent account health and net ARR projection across Command Center
 * and CSV exports. Rejected offers do not reduce projected Net Retained ARR with
 * unapproved commercial discounts.
 */
export function resolveAccountProjection(
  account: AccountContract,
  latestOffer: RenewalOffer | undefined,
  policy: RevOpsPolicy
): AccountProjection {
  const health = computeHealthScore(account, policy);
  const effectiveUptime =
    latestOffer && latestOffer.status !== "rejected"
      ? latestOffer.measuredUptimePercent
      : resolveEffectiveUptime(account.measuredUptimePercent, account.incidents);
  const effectiveCommercialDiscount =
    latestOffer && latestOffer.status !== "rejected"
      ? latestOffer.commercialDiscountPercent
      : 0;

  const evaluation = evaluateRenewalOffer({
    arrEur: account.arrEur,
    measuredUptimePercent: effectiveUptime,
    commercialDiscountPercent: effectiveCommercialDiscount,
    policy,
  });

  return {
    account,
    health,
    evaluation,
    activeOffer: latestOffer,
    pipelineStatusLabel: latestOffer
      ? offerStatusLabel(latestOffer.status)
      : "Scheduled Renewal",
  };
}
