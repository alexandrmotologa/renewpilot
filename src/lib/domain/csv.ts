import {
  AccountContract,
  RenewalOffer,
  RevOpsPolicy,
} from "../storage/types";
import { computeHealthScore } from "./health-score";
import { gateVerdictLabel, offerStatusLabel, riskTierLabel } from "./labels";
import { evaluateRenewalOffer } from "./renewal-offer";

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
      const activeOffer = latestOfferByAccount.get(account.id);
      const health = computeHealthScore(account, policy);
      const evalResult = evaluateRenewalOffer({
        arrEur: account.arrEur,
        measuredUptimePercent: activeOffer
          ? activeOffer.measuredUptimePercent
          : account.measuredUptimePercent,
        commercialDiscountPercent: activeOffer
          ? activeOffer.commercialDiscountPercent
          : 0,
        policy,
      });

      const netArr = activeOffer
        ? activeOffer.netRetainedArrEur
        : evalResult.netRetainedArrEur;
      const slaCreditPct = activeOffer
        ? activeOffer.slaCreditPercent
        : evalResult.sla.slaCreditPercent;
      const commercialPct = activeOffer
        ? activeOffer.commercialDiscountPercent
        : 0;
      const totalPct = activeOffer
        ? activeOffer.totalConcessionPercent
        : evalResult.totalConcessionPercent;
      const verdict = activeOffer ? activeOffer.gateVerdict : evalResult.gateVerdict;
      const statusLabel = activeOffer
        ? offerStatusLabel(activeOffer.status)
        : "Scheduled Renewal";

      return [
        account.id,
        account.companyName,
        account.industry,
        account.accountOwner,
        account.renewalDate,
        account.daysToRenewal,
        account.arrEur.toFixed(2),
        activeOffer ? activeOffer.healthScore : health.healthScore,
        riskTierLabel(activeOffer ? activeOffer.riskTier : health.riskTier),
        health.seatUtilizationPercent.toFixed(1),
        account.unresolvedP1Tickets,
        (activeOffer
          ? activeOffer.measuredUptimePercent
          : account.measuredUptimePercent
        ).toFixed(2),
        slaCreditPct.toFixed(1),
        commercialPct.toFixed(1),
        totalPct.toFixed(1),
        netArr.toFixed(2),
        gateVerdictLabel(verdict),
        statusLabel,
      ]
        .map(sanitizeCsvCell)
        .join(",");
    });

  return [headers.map(sanitizeCsvCell).join(","), ...rows].join("\r\n");
}
