"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  CalendarClock,
  Download,
  ShieldCheck,
  TrendingDown,
  UserCheck,
} from "lucide-react";
import { AuditOutbox } from "@/components/shared/AuditOutbox";
import { RiskTierBadge } from "@/components/shared/HitlBadge";
import { buildArrForecastCsv } from "@/lib/domain/csv";
import { computeHealthScore } from "@/lib/domain/health-score";
import { formatEur } from "@/lib/domain/labels";
import { evaluateRenewalOffer } from "@/lib/domain/renewal-offer";
import { useRenewStore } from "@/lib/storage/store";
import { RiskTier } from "@/lib/storage/types";
import { triggerTextDownload } from "@/lib/utils/download";

type PortfolioFilter = "ALL" | RiskTier | "WINDOW_60";

export default function CommandCenterPage() {
  const { state, pushToast } = useRenewStore();
  const [filter, setFilter] = useState<PortfolioFilter>("ALL");

  const enrichedAccounts = useMemo(() => {
    const latestOfferByAccount = new Map(
      state.offers.map((o) => [o.accountId, o] as const)
    );
    // Preserve newest offer if multiple exist
    for (const offer of [...state.offers].reverse()) {
      latestOfferByAccount.set(offer.accountId, offer);
    }

    return state.accounts.map((account) => {
      const health = computeHealthScore(account, state.policy);
      const activeOffer = latestOfferByAccount.get(account.id);
      const evaluation = evaluateRenewalOffer({
        arrEur: account.arrEur,
        measuredUptimePercent: activeOffer
          ? activeOffer.measuredUptimePercent
          : account.measuredUptimePercent,
        commercialDiscountPercent: activeOffer
          ? activeOffer.commercialDiscountPercent
          : 0,
        policy: state.policy,
      });

      return {
        account,
        health,
        evaluation,
        activeOffer,
      };
    });
  }, [state.accounts, state.offers, state.policy]);

  const kpis = useMemo(() => {
    const renewal60 = enrichedAccounts.filter(
      (item) => item.account.daysToRenewal <= 60
    );
    const arr60d = renewal60.reduce((sum, item) => sum + item.account.arrEur, 0);

    const highRisk = enrichedAccounts.filter(
      (item) => item.health.riskTier === "HIGH_CHURN_RISK"
    );
    const highRiskArr = highRisk.reduce((sum, item) => sum + item.account.arrEur, 0);

    const totalSlaCreditsEur = enrichedAccounts.reduce(
      (sum, item) => sum + item.evaluation.sla.annualCreditImpactEur,
      0
    );
    const breachedCount = enrichedAccounts.filter(
      (item) => item.evaluation.sla.slaBreached
    ).length;

    const totalContractedArr = enrichedAccounts.reduce(
      (sum, item) => sum + item.account.arrEur,
      0
    );
    const totalNetRetainedArr = enrichedAccounts.reduce(
      (sum, item) => sum + item.evaluation.netRetainedArrEur,
      0
    );
    const retentionRate =
      totalContractedArr > 0
        ? (totalNetRetainedArr / totalContractedArr) * 100
        : 100;

    return {
      arr60d,
      renewal60Count: renewal60.length,
      highRiskCount: highRisk.length,
      highRiskArr,
      totalSlaCreditsEur,
      breachedCount,
      totalNetRetainedArr,
      retentionRate,
    };
  }, [enrichedAccounts]);

  const filteredAccounts = useMemo(() => {
    const sorted = [...enrichedAccounts].sort(
      (a, b) => a.account.daysToRenewal - b.account.daysToRenewal
    );
    if (filter === "ALL") return sorted;
    if (filter === "WINDOW_60") {
      return sorted.filter((item) => item.account.daysToRenewal <= 60);
    }
    return sorted.filter((item) => item.health.riskTier === filter);
  }, [enrichedAccounts, filter]);

  const handleExportCsv = () => {
    const csv = buildArrForecastCsv(state.accounts, state.offers, state.policy);
    triggerTextDownload(
      csv,
      `renewpilot-arr-forecast-${new Date().toISOString().slice(0, 10)}.csv`,
      "text/csv;charset=utf-8"
    );
    pushToast("ARR forecast CSV exported.", "success");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Revenue & Renewal Command Center
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Monitor seat utilization decay, contractual SLA credits, and VP discount approval gates across active B2B renewals.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportCsv}
            className="btn-nowrap inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 active:scale-[0.98] cursor-pointer"
          >
            <Download className="h-4 w-4" strokeWidth={1.75} />
            Export ARR CSV
          </button>
          <Link
            href="/rescue"
            className="btn-nowrap inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white transition hover:bg-teal-800 active:scale-[0.98]"
          >
            Open Rescue Studio
            <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
          </Link>
        </div>
      </div>

      <section aria-label="Key renewal metrics" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <button
          type="button"
          onClick={() => setFilter((prev) => (prev === "WINDOW_60" ? "ALL" : "WINDOW_60"))}
          className={`ui-card rounded-xl p-5 text-left transition hover:border-teal-300 cursor-pointer ${
            filter === "WINDOW_60" ? "ring-2 ring-teal-600" : ""
          }`}
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-600">
            <span>ARR Up For Renewal (60d)</span>
            <CalendarClock className="h-4 w-4 text-teal-700" strokeWidth={1.75} />
          </div>
          <p className="font-mono-tabular mt-2 text-2xl font-bold text-slate-900">
            {formatEur(kpis.arr60d)}
          </p>
          <p className="mt-1 text-xs text-slate-600">
            {kpis.renewal60Count} accounts renewing within 60 days
          </p>
        </button>

        <button
          type="button"
          onClick={() =>
            setFilter((prev) =>
              prev === "HIGH_CHURN_RISK" ? "ALL" : "HIGH_CHURN_RISK"
            )
          }
          className={`ui-card rounded-xl p-5 text-left transition hover:border-rose-300 cursor-pointer ${
            filter === "HIGH_CHURN_RISK" ? "ring-2 ring-rose-600" : ""
          }`}
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-600">
            <span>High-Risk Accounts</span>
            <AlertTriangle className="h-4 w-4 text-rose-700" strokeWidth={1.75} />
          </div>
          <p className="font-mono-tabular mt-2 text-2xl font-bold text-slate-900">
            {kpis.highRiskCount}
          </p>
          <p className="mt-1 text-xs text-slate-600">
            {formatEur(kpis.highRiskArr)} ARR flagged below health {state.policy.highRiskThreshold}
          </p>
        </button>

        <Link
          href="/rescue"
          className="ui-card block rounded-xl p-5 transition hover:border-amber-300"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-600">
            <span>SLA Credits Calculated</span>
            <TrendingDown className="h-4 w-4 text-amber-700" strokeWidth={1.75} />
          </div>
          <p className="font-mono-tabular mt-2 text-2xl font-bold text-slate-900">
            {formatEur(kpis.totalSlaCreditsEur)}
          </p>
          <p className="mt-1 text-xs text-slate-600">
            Annualized impact across {kpis.breachedCount} breached SLA accounts
          </p>
        </Link>

        <Link
          href="/pipeline"
          className="ui-card block rounded-xl p-5 transition hover:border-emerald-300"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-600">
            <span>Net Retained ARR</span>
            <ShieldCheck className="h-4 w-4 text-emerald-700" strokeWidth={1.75} />
          </div>
          <p className="font-mono-tabular mt-2 text-2xl font-bold text-slate-900">
            {formatEur(kpis.totalNetRetainedArr)}
          </p>
          <p className="mt-1 text-xs text-slate-600">
            {kpis.retentionRate.toFixed(1)}% projected portfolio ARR retention
          </p>
        </Link>
      </section>

      <section className="ui-card rounded-xl p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Account Renewal Health & SLA Exposure
            </h2>
            <p className="text-xs text-slate-600">
              Sorted by days remaining until renewal lock date.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "ALL", label: "All Accounts" },
                { id: "HIGH_CHURN_RISK", label: "High Churn Risk" },
                { id: "WATCH", label: "Watch" },
                { id: "HEALTHY", label: "Healthy" },
                { id: "WINDOW_60", label: "60d Window" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`btn-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                  filter === tab.id
                    ? "bg-teal-700 text-white"
                    : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-2.5 pr-4">Account</th>
                <th className="py-2.5 pr-4">Renewal</th>
                <th className="py-2.5 pr-4">Health Score</th>
                <th className="py-2.5 pr-4">Seat Adoption</th>
                <th className="py-2.5 pr-4">Uptime / SLA Credit</th>
                <th className="py-2.5 pr-4 text-right">ARR</th>
                <th className="py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredAccounts.map(({ account, health, evaluation }) => (
                <tr key={account.id} className="hover:bg-slate-50/70">
                  <td className="py-3 pr-4">
                    <p className="font-medium text-slate-900">{account.companyName}</p>
                    <p className="text-xs text-slate-600">
                      {account.industry} | Owner: {account.accountOwner}
                    </p>
                  </td>
                  <td className="py-3 pr-4">
                    <p className="font-mono-tabular font-medium text-slate-900">
                      {account.daysToRenewal}d
                    </p>
                    <p className="font-mono-tabular text-xs text-slate-600">
                      {account.renewalDate}
                    </p>
                  </td>
                  <td className="py-3 pr-4">
                    <div className="flex items-center gap-2">
                      <span className="font-mono-tabular w-8 text-sm font-semibold text-slate-900">
                        {health.healthScore}
                      </span>
                      <RiskTierBadge tier={health.riskTier} />
                    </div>
                  </td>
                  <td className="py-3 pr-4">
                    <p className="font-mono-tabular text-slate-900">
                      {account.activeSeats}/{account.contractedSeats} (
                      {Math.round(health.seatUtilizationPercent)}%)
                    </p>
                    <p className="font-mono-tabular text-xs text-slate-600">
                      30d trend: {account.usageTrendDelta >= 0 ? "+" : ""}
                      {Math.round(account.usageTrendDelta * 100)}% | P1: {account.unresolvedP1Tickets}
                    </p>
                  </td>
                  <td className="py-3 pr-4">
                    <p className="font-mono-tabular text-slate-900">
                      {evaluation.sla.measuredUptimePercent.toFixed(2)}%
                    </p>
                    <p className="font-mono-tabular text-xs text-slate-600">
                      {evaluation.sla.slaCreditPercent > 0
                        ? `${evaluation.sla.slaCreditPercent}% credit (${formatEur(evaluation.sla.annualCreditImpactEur)})`
                        : "0% SLA credit"}
                    </p>
                  </td>
                  <td className="font-mono-tabular py-3 pr-4 text-right font-semibold text-slate-900">
                    {formatEur(account.arrEur)}
                  </td>
                  <td className="py-3 text-right">
                    <Link
                      href={`/rescue?accountId=${encodeURIComponent(account.id)}`}
                      className="btn-nowrap inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
                    >
                      Rescue Studio<span className="sr-only"> for {account.companyName}</span>
                      <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="ui-card rounded-xl p-5">
          <div className="mb-3 flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-50 text-teal-800">
              <Bot className="h-4 w-4" strokeWidth={1.75} />
            </span>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Autopilot Scope (Deterministic & AI)
              </h2>
              <p className="text-xs text-slate-600">
                Automated without manual spreadsheet work
              </p>
            </div>
          </div>
          <ul className="space-y-2 text-sm text-slate-700">
            <li className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2">
              Computes 0-100 Health Score from active seat ratio, 30d trend, and open P1 count.
            </li>
            <li className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2">
              Calculates exact tiered SLA credits (0%, 5%, 10%, 20%) from contractual uptime logs.
            </li>
            <li className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2">
              Drafts A4 Executive QBR Rescue Briefs and auto-approves offers up to {state.policy.maxAutoDiscountPercent}% total concession.
            </li>
          </ul>
        </div>

        <div className="ui-card rounded-xl p-5">
          <div className="mb-3 flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-800">
              <UserCheck className="h-4 w-4" strokeWidth={1.75} />
            </span>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Human Approval Gate (VP Revenue)
              </h2>
              <p className="text-xs text-slate-600">
                Strict margin protection above policy caps
              </p>
            </div>
          </div>
          <ul className="space-y-2 text-sm text-slate-700">
            <li className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2">
              Locks any renewal offer whose SLA credit + commercial discount exceeds {state.policy.maxAutoDiscountPercent}%.
            </li>
            <li className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2">
              Routes VP escalation queue in Renewal Pipeline for Approve, Counter-Offer, or Re-Scope.
            </li>
            <li className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2">
              Records immutable audit trail and dispatches verified webhook notifications upon sign-off.
            </li>
          </ul>
        </div>
      </section>

      <AuditOutbox />
    </div>
  );
}
