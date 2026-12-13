import {
  DEFAULT_REVOPS_POLICY,
  GateVerdict,
  RevOpsPolicy,
} from "../storage/types";
import { clamp, round2 } from "./health-score";
import { computeSlaCredit, SlaCreditResult } from "./sla-credit";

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
      50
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
