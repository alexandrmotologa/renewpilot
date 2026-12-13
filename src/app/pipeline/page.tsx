"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Download,
  FileText,
  Scale,
  ShieldAlert,
  XCircle,
} from "lucide-react";
import {
  GateVerdictBadge,
  OfferStatusBadge,
  RiskTierBadge,
} from "@/components/shared/HitlBadge";
import { PrintableDoc } from "@/components/shared/PrintableDoc";
import { buildArrForecastCsv } from "@/lib/domain/csv";
import { formatEur } from "@/lib/domain/labels";
import { useRenewStore } from "@/lib/storage/store";
import { RenewalOffer } from "@/lib/storage/types";
import { triggerTextDownload } from "@/lib/utils/download";

type SortKey = "daysToRenewal" | "arrEur" | "healthScore";
type WindowFilter = "ALL" | "30" | "60" | "90";

export default function PipelinePage() {
  const { state, decideOffer, pushToast, isSyncing } = useRenewStore();
  const [sortBy, setSortBy] = useState<SortKey>("daysToRenewal");
  const [windowFilter, setWindowFilter] = useState<WindowFilter>("ALL");
  const [printableOffer, setPrintableOffer] = useState<RenewalOffer | null>(null);
  const [decisionNotes, setDecisionNotes] = useState<Record<string, string>>({});
  const [counterDiscounts, setCounterDiscounts] = useState<Record<string, number>>({});

  const pendingEscalations = useMemo(
    () => state.offers.filter((o) => o.status === "pending_vp_approval"),
    [state.offers]
  );

  const maxWindowDays = windowFilter === "ALL" ? Infinity : Number(windowFilter);

  const sortedOffers = useMemo(() => {
    return state.offers
      .filter((o) => o.daysToRenewal <= maxWindowDays)
      .sort((a, b) => {
        if (sortBy === "arrEur") return b.arrEur - a.arrEur;
        if (sortBy === "healthScore") return a.healthScore - b.healthScore;
        return a.daysToRenewal - b.daysToRenewal;
      });
  }, [state.offers, sortBy, maxWindowDays]);

  const upcomingAccounts = useMemo(() => {
    const accountIdsWithOffers = new Set(state.offers.map((o) => o.accountId));
    return state.accounts
      .filter(
        (a) => !accountIdsWithOffers.has(a.id) && a.daysToRenewal <= maxWindowDays
      )
      .sort((a, b) => a.daysToRenewal - b.daysToRenewal);
  }, [state.accounts, state.offers, maxWindowDays]);

  const handleExportCsv = () => {
    const csv = buildArrForecastCsv(state.accounts, state.offers, state.policy);
    triggerTextDownload(
      csv,
      `renewpilot-arr-forecast-${new Date().toISOString().slice(0, 10)}.csv`,
      "text/csv;charset=utf-8"
    );
    pushToast("ARR forecast CSV exported.", "success");
  };

  const handleDecision = async (
    offer: RenewalOffer,
    decision: "approve" | "counter_offer" | "mark_renewed" | "reject",
    counterCommercialDiscountPercent?: number
  ) => {
    await decideOffer({
      offerId: offer.id,
      decision,
      decidedBy: "VP Revenue",
      counterCommercialDiscountPercent:
        counterCommercialDiscountPercent ?? counterDiscounts[offer.id] ?? 0,
      note: decisionNotes[offer.id],
    });
    const labels: Record<typeof decision, string> = {
      approve: "Escalation approved and queued for customer dispatch.",
      counter_offer: "Counter-offer issued with updated Net Retained ARR.",
      mark_renewed: "Account marked renewed in ARR forecast.",
      reject: "Escalation rejected and returned for re-scope.",
    };
    pushToast(labels[decision], decision === "reject" ? "warning" : "success");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Renewal Calendar & VP Approval Queue
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Review escalated retention concessions above {state.policy.maxAutoDiscountPercent}%, track 90-day renewal lock dates, and export ARR forecasts.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          className="btn-nowrap inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white transition hover:bg-teal-800 active:scale-[0.98] cursor-pointer"
        >
          <Download className="h-4 w-4" strokeWidth={1.75} />
          Export ARR Forecast CSV
        </button>
      </div>

      <section className="ui-card rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 text-amber-700" strokeWidth={1.75} />
            <h2 className="text-base font-semibold text-slate-900">
              Pending VP Revenue Escalations ({pendingEscalations.length})
            </h2>
          </div>
          <span className="text-xs text-slate-600">
            Threshold: Total concession &gt; {state.policy.maxAutoDiscountPercent}%
          </span>
        </div>

        {pendingEscalations.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-200 p-5 text-sm text-slate-600">
            No pending VP discount escalations. Offers exceeding {state.policy.maxAutoDiscountPercent}% in Rescue Studio appear here for sign-off.
          </div>
        ) : (
          <div className="space-y-4">
            {pendingEscalations.map((offer) => {
              const safeCounterCap = Math.max(
                0,
                state.policy.maxAutoDiscountPercent - offer.slaCreditPercent
              );
              const counterVal = counterDiscounts[offer.id] ?? safeCounterCap;

              return (
                <div
                  key={offer.id}
                  className="rounded-xl border border-amber-200 bg-amber-50/40 p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-semibold text-slate-900">
                          {offer.companyName}
                        </h3>
                        <RiskTierBadge tier={offer.riskTier} />
                        <GateVerdictBadge verdict={offer.gateVerdict} />
                      </div>
                      <p className="mt-1 text-xs text-slate-600">
                        Owner: {offer.accountOwner} | Renewal: {offer.renewalDate} ({offer.daysToRenewal}d) | Health: {offer.healthScore}/100
                      </p>
                    </div>

                    <div className="text-right">
                      <p className="font-mono-tabular text-xs text-slate-600">
                        Contracted {formatEur(offer.arrEur)}
                      </p>
                      <p className="font-mono-tabular text-base font-bold text-slate-900">
                        Net Retained: {formatEur(offer.netRetainedArrEur, 2)}
                      </p>
                      <p className="font-mono-tabular text-xs font-medium text-amber-900">
                        {offer.slaCreditPercent}% SLA + {offer.commercialDiscountPercent}% Discount = {offer.totalConcessionPercent}% Total
                      </p>
                    </div>
                  </div>

                  {offer.qbrBrief ? (
                    <p className="rounded-lg border border-slate-200 bg-white p-3 text-xs leading-relaxed text-slate-700">
                      {offer.qbrBrief.executiveSummary}
                    </p>
                  ) : null}

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                    <div className="sm:col-span-6">
                      <label
                        htmlFor={`note-${offer.id}`}
                        className="block text-xs font-medium text-slate-700"
                      >
                        VP Sign-Off Note
                      </label>
                      <input
                        id={`note-${offer.id}`}
                        type="text"
                        value={decisionNotes[offer.id] ?? ""}
                        onChange={(e) =>
                          setDecisionNotes((prev) => ({
                            ...prev,
                            [offer.id]: e.target.value,
                          }))
                        }
                        placeholder="e.g. Approved contingent on 12-month auto-renew clause"
                        className="mt-1 w-full rounded-lg border border-slate-500 bg-white px-3 py-1.5 text-xs text-slate-900"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label
                        htmlFor={`counter-${offer.id}`}
                        className="block text-xs font-medium text-slate-700"
                      >
                        Counter Commercial (%)
                      </label>
                      <input
                        id={`counter-${offer.id}`}
                        type="number"
                        min={0}
                        max={30}
                        step={0.5}
                        value={counterVal}
                        onChange={(e) =>
                          setCounterDiscounts((prev) => ({
                            ...prev,
                            [offer.id]: Math.max(0, Math.min(30, Number(e.target.value) || 0)),
                          }))
                        }
                        className="font-mono-tabular mt-1 w-full rounded-lg border border-slate-500 bg-white px-3 py-1.5 text-xs text-slate-900"
                      />
                    </div>
                    <div className="flex items-end sm:col-span-3">
                      <button
                        type="button"
                        onClick={() => setPrintableOffer(offer)}
                        className="btn-nowrap inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        View A4 QBR
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={isSyncing}
                      onClick={() => void handleDecision(offer, "approve")}
                      className="btn-nowrap inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Approve Escalation
                    </button>
                    <button
                      type="button"
                      disabled={isSyncing}
                      onClick={() => void handleDecision(offer, "counter_offer", counterVal)}
                      className="btn-nowrap inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-800 transition hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                    >
                      <Scale className="h-3.5 w-3.5" aria-hidden="true" />
                      Issue Counter-Offer
                    </button>
                    <button
                      type="button"
                      disabled={isSyncing}
                      onClick={() => void handleDecision(offer, "reject")}
                      className="btn-nowrap inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-rose-800 transition hover:bg-rose-50 disabled:opacity-50 cursor-pointer"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Reject / Re-Scope
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="ui-card min-w-0 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Renewal Offer Ledger
            </h2>
            <p className="text-xs text-slate-600">
              All evaluated rescue offers and countersigned renewals.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-slate-600">Window:</span>
              {(
                [
                  { id: "ALL", label: "All" },
                  { id: "30", label: "30d" },
                  { id: "60", label: "60d" },
                  { id: "90", label: "90d" },
                ] as const
              ).map((win) => (
                <button
                  key={win.id}
                  type="button"
                  onClick={() => setWindowFilter(win.id)}
                  className={`btn-nowrap rounded-md px-2.5 py-1 font-medium cursor-pointer ${
                    windowFilter === win.id
                      ? "bg-slate-800 text-white"
                      : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  {win.label}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-slate-600">Sort:</span>
              {(
                [
                  { id: "daysToRenewal", label: "Renewal Date" },
                  { id: "arrEur", label: "Highest ARR" },
                  { id: "healthScore", label: "Lowest Health" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSortBy(opt.id)}
                  className={`btn-nowrap rounded-md px-2.5 py-1 font-medium cursor-pointer ${
                    sortBy === opt.id
                      ? "bg-teal-700 text-white"
                      : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="relative overflow-x-auto">
          <table className="w-full min-w-[780px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-2.5 pr-4">Account</th>
                <th className="py-2.5 pr-4">Renewal</th>
                <th className="py-2.5 pr-4">Concession Breakdown</th>
                <th className="py-2.5 pr-4 text-right">Net Retained ARR</th>
                <th className="py-2.5 pr-4">Status</th>
                <th className="py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sortedOffers.map((offer) => (
                <tr key={offer.id} className="hover:bg-slate-50/70">
                  <td className="py-3 pr-4">
                    <p className="font-medium text-slate-900">{offer.companyName}</p>
                    <p className="text-xs text-slate-600">
                      Health {offer.healthScore}/100 | {offer.accountOwner}
                    </p>
                  </td>
                  <td className="py-3 pr-4 font-mono-tabular">
                    <p className="text-slate-900">{offer.daysToRenewal}d</p>
                    <p className="text-xs text-slate-600">{offer.renewalDate}</p>
                  </td>
                  <td className="py-3 pr-4 font-mono-tabular text-xs text-slate-700">
                    {offer.slaCreditPercent}% SLA + {offer.commercialDiscountPercent}% Disc ={" "}
                    <span className="font-semibold text-slate-900">
                      {offer.totalConcessionPercent}%
                    </span>
                  </td>
                  <td className="font-mono-tabular py-3 pr-4 text-right font-semibold text-slate-900">
                    {formatEur(offer.netRetainedArrEur, 2)}
                  </td>
                  <td className="py-3 pr-4">
                    <OfferStatusBadge status={offer.status} />
                  </td>
                  <td className="py-3 text-right">
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setPrintableOffer(offer)}
                        className="btn-nowrap relative rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        A4 QBR<span className="sr-only"> for {offer.companyName}</span>
                      </button>
                      {offer.status === "auto_approved" ||
                      offer.status === "vp_approved" ||
                      offer.status === "counter_offered" ? (
                        <button
                          type="button"
                          disabled={isSyncing}
                          onClick={() => void handleDecision(offer, "mark_renewed")}
                          className="btn-nowrap relative rounded-md bg-teal-700 px-2.5 py-1 text-xs font-medium text-white hover:bg-teal-800 disabled:opacity-50 cursor-pointer"
                        >
                          Mark Renewed<span className="sr-only"> for {offer.companyName}</span>
                        </button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {upcomingAccounts.length > 0 ? (
        <section className="ui-card rounded-xl p-5 space-y-3">
          <h2 className="text-base font-semibold text-slate-900">
            Accounts Awaiting QBR Audit ({upcomingAccounts.length})
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {upcomingAccounts.map((acct) => (
              <div
                key={acct.id}
                className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-900">
                    {acct.companyName}
                  </p>
                  <p className="font-mono-tabular text-xs text-slate-600">
                    {formatEur(acct.arrEur)} | {acct.daysToRenewal}d ({acct.renewalDate})
                  </p>
                </div>
                <Link
                  href={`/rescue?accountId=${encodeURIComponent(acct.id)}`}
                  className="btn-nowrap relative rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                >
                  Audit<span className="sr-only"> {acct.companyName}</span>
                </Link>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <PrintableDoc
        offer={printableOffer}
        onClose={() => setPrintableOffer(null)}
      />
    </div>
  );
}
