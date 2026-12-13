import { DEFAULT_REVOPS_POLICY, RevOpsPolicy, RiskTier } from "../storage/types";

export interface HealthScoreInput {
  contractedSeats: number;
  activeSeats: number;
  usageTrendDelta: number;
  unresolvedP1Tickets: number;
}

export interface HealthScoreBreakdown {
  seatUtilizationRatio: number;
  seatUtilizationPercent: number;
  seatGapPenalty: number;
  usageDropPenalty: number;
  p1TicketPenalty: number;
  rawScore: number;
  healthScore: number;
  riskTier: RiskTier;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function computeHealthScore(
  input: HealthScoreInput,
  policy: RevOpsPolicy = DEFAULT_REVOPS_POLICY
): HealthScoreBreakdown {
  const safeContracted = Math.max(0, Math.floor(input.contractedSeats));
  const safeActive = Math.max(0, Math.floor(input.activeSeats));
  const safeP1 = Math.max(0, Math.floor(input.unresolvedP1Tickets));
  const safeDelta = Number.isFinite(input.usageTrendDelta) ? input.usageTrendDelta : 0;

  const seatUtilizationRatio =
    safeContracted > 0 ? round2(safeActive / safeContracted) : 0;
  const seatUtilizationPercent = round2(seatUtilizationRatio * 100);

  const seatShortfall = Math.max(0, policy.seatTargetRatio - seatUtilizationRatio);
  const seatGapPenalty = round2(policy.seatPenaltyWeight * seatShortfall);

  const negativeTrend = Math.max(0, -safeDelta);
  const usageDropPenalty = round2(policy.trendPenaltyWeight * negativeTrend);

  const p1TicketPenalty = round2(policy.p1TicketWeight * safeP1);

  const rawScore = 100 - seatGapPenalty - usageDropPenalty - p1TicketPenalty;
  const healthScore = Math.round(clamp(rawScore, 0, 100));

  let riskTier: RiskTier = "HIGH_CHURN_RISK";
  if (healthScore >= policy.watchThreshold) {
    riskTier = "HEALTHY";
  } else if (healthScore >= policy.highRiskThreshold) {
    riskTier = "WATCH";
  }

  return {
    seatUtilizationRatio,
    seatUtilizationPercent,
    seatGapPenalty,
    usageDropPenalty,
    p1TicketPenalty,
    rawScore: round2(rawScore),
    healthScore,
    riskTier,
  };
}
