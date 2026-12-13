import {
  AccountContract,
  RenewalOffer,
  RevOpsPolicy,
} from "../storage/types";
import { gateVerdictLabel, riskTierLabel } from "./labels";
import { resolveAccountProjection } from "./renewal-offer";

/**
 * Neutralizes spreadsheet formula injection by prefixing cells that begin with
 * '=', '+', '-', '@', tab, or carriage return with a single quote.
 */
export function sanitizeCsvCell(raw: string | number | boolean | null | undefined): string {
  const str = String(raw ?? "");
  const needsFormulaGuard = /^[=+\-@\t\r]/.test(str);
  const safe = needsFormulaGuard ? `'${str}` : str;
  const escaped = safe.replace(/"/g, '""');
  return `"${escaped}"`;
}

export function buildArrForecastCsv(
  accounts: AccountContract[],
  offers: RenewalOffer[],
  policy: RevOpsPolicy
): string {
  const headers = [
    "Account ID",
    "Company Name",
    "Industry",
    "Account Owner",
    "Renewal Date",
    "Days To Renewal",
    "Contracted ARR (EUR)",
    "Health Score",
    "Risk Tier",
    "Seat Utilization (%)",
    "Unresolved P1 Tickets",
    "Measured Uptime (%)",
    "SLA Credit (%)",
    "Commercial Discount (%)",
    "Total Concession (%)",
    "Net Retained ARR (EUR)",
    "Policy Gate",
    "Pipeline Status",
  ];

  const latestOfferByAccount = new Map<string, RenewalOffer>();
  for (const offer of offers) {
    if (!latestOfferByAccount.has(offer.accountId)) {
      latestOfferByAccount.set(offer.accountId, offer);
    }
  }

  const rows = [...accounts]
    .sort((a, b) => a.daysToRenewal - b.daysToRenewal)
    .map((account) => {
      const projection = resolveAccountProjection(
        account,
        latestOfferByAccount.get(account.id),
        policy
      );

      return [
        account.id,
        account.companyName,
        account.industry,
        account.accountOwner,
        account.renewalDate,
        account.daysToRenewal,
        account.arrEur.toFixed(2),
        projection.health.healthScore,
        riskTierLabel(projection.health.riskTier),
        projection.health.seatUtilizationPercent.toFixed(1),
        account.unresolvedP1Tickets,
        projection.evaluation.sla.measuredUptimePercent.toFixed(2),
        projection.evaluation.sla.slaCreditPercent.toFixed(1),
        projection.evaluation.commercialDiscountPercent.toFixed(1),
        projection.evaluation.totalConcessionPercent.toFixed(1),
        projection.evaluation.netRetainedArrEur.toFixed(2),
        gateVerdictLabel(projection.evaluation.gateVerdict),
        projection.pipelineStatusLabel,
      ]
        .map(sanitizeCsvCell)
        .join(",");
    });

  return [headers.map(sanitizeCsvCell).join(","), ...rows].join("\r\n");
}
