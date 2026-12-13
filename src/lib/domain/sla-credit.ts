import { DEFAULT_REVOPS_POLICY, RevOpsPolicy, SlaIncident } from "../storage/types";
import { clamp, round2 } from "./health-score";

export interface SlaCreditResult {
  measuredUptimePercent: number;
  breachedTierLabel: string;
  slaCreditPercent: number;
  monthlyFeeEur: number;
  monthlySlaCreditEur: number;
  annualCreditImpactEur: number;
  slaBreached: boolean;
}

export function resolveEffectiveUptime(
  reportedUptimePercent: number,
  incidents: SlaIncident[] = []
): number {
  const safeReported = clamp(
    Number.isFinite(reportedUptimePercent) ? reportedUptimePercent : 100,
    0,
    100
  );
  if (!incidents || incidents.length === 0) {
    return round2(safeReported);
  }
  const worstIncident = incidents.reduce(
    (minVal, inc) => Math.min(minVal, clamp(inc.measuredUptimePercent, 0, 100)),
    100
  );
  return round2(Math.min(safeReported, worstIncident));
}

export function computeSlaCredit(
  arrEur: number,
  measuredUptimePercent: number,
  policy: RevOpsPolicy = DEFAULT_REVOPS_POLICY
): SlaCreditResult {
  const safeArr = Math.max(0, Number.isFinite(arrEur) ? arrEur : 0);
  const uptime = clamp(
    Number.isFinite(measuredUptimePercent) ? measuredUptimePercent : 100,
    0,
    100
  );

  let slaCreditPercent = policy.tier4CreditPercent;
  let breachedTierLabel = `< ${policy.tier3MinUptime.toFixed(1)}% Uptime`;

  if (uptime >= policy.tier1MinUptime) {
    slaCreditPercent = policy.tier1CreditPercent;
    breachedTierLabel = `>= ${policy.tier1MinUptime.toFixed(1)}% (Compliant)`;
  } else if (uptime >= policy.tier2MinUptime) {
    slaCreditPercent = policy.tier2CreditPercent;
    breachedTierLabel = `${policy.tier2MinUptime.toFixed(1)}% - ${(policy.tier1MinUptime - 0.01).toFixed(2)}% Tier`;
  } else if (uptime >= policy.tier3MinUptime) {
    slaCreditPercent = policy.tier3CreditPercent;
    breachedTierLabel = `${policy.tier3MinUptime.toFixed(1)}% - ${(policy.tier2MinUptime - 0.01).toFixed(2)}% Tier`;
  }

  const monthlyFeeEur = round2(safeArr / 12);
  const monthlySlaCreditEur = round2(monthlyFeeEur * (slaCreditPercent / 100));
  const annualCreditImpactEur = round2(safeArr * (slaCreditPercent / 100));

  return {
    measuredUptimePercent: Math.round(uptime * 1000) / 1000,
    breachedTierLabel,
    slaCreditPercent: round2(slaCreditPercent),
    monthlyFeeEur,
    monthlySlaCreditEur,
    annualCreditImpactEur,
    slaBreached: slaCreditPercent > 0,
  };
}
