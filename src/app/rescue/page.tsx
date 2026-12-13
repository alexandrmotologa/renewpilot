"use client";

import React, { Suspense, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  CheckCircle2,
  FileText,
  Printer,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Upload,
} from "lucide-react";
import { ActionLoader } from "@/components/shared/ActionLoader";
import {
  GateVerdictBadge,
  RiskTierBadge,
} from "@/components/shared/HitlBadge";
import { PrintableDoc } from "@/components/shared/PrintableDoc";
import { computeHealthScore } from "@/lib/domain/health-score";
import {
  aiEngineLabel,
  aiNoticeLabel,
  formatEur,
} from "@/lib/domain/labels";
import { evaluateRenewalOffer } from "@/lib/domain/renewal-offer";
import { useRenewStore } from "@/lib/storage/store";
import {
  AccountContract,
  AiEngineUsed,
  AiNoticeReason,
  QbrDraft,
  QbrSignals,
  RenewalOffer,
} from "@/lib/storage/types";

function RescueStudioContent() {
  const searchParams = useSearchParams();
  const initialAccountId = searchParams.get("accountId");

  const { state } = useRenewStore();
  const [manualAccountId, setManualAccountId] = useState<string | null>(null);

  const resolvedAccountId =
    manualAccountId ??
    (initialAccountId && state.accounts.some((a) => a.id === initialAccountId)
      ? initialAccountId
      : state.accounts[0]?.id ?? "acct-nordicpay");

  const account = useMemo(
    () =>
      state.accounts.find((a) => a.id === resolvedAccountId) ?? state.accounts[0],
    [state.accounts, resolvedAccountId]
  );

  return (
    <RescueEditor
      key={account.id}
      account={account}
      onSelectAccount={(nextId) => setManualAccountId(nextId)}
    />
  );
}

function RescueEditor({
  account,
  onSelectAccount,
}: {
  account: AccountContract;
  onSelectAccount: (accountId: string) => void;
}) {
  const { state, aiSettings, submitOffer, pushToast, isSyncing } = useRenewStore();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [activeSeats, setActiveSeats] = useState<number>(account.activeSeats);
  const [contractedSeats, setContractedSeats] = useState<number>(
    account.contractedSeats
  );
  const [usageDeltaPct, setUsageDeltaPct] = useState<number>(
    Math.round(account.usageTrendDelta * 100)
  );
  const [unresolvedP1, setUnresolvedP1] = useState<number>(
    account.unresolvedP1Tickets
  );
  const [measuredUptime, setMeasuredUptime] = useState<number>(
    account.measuredUptimePercent
  );
  const [commercialDiscount, setCommercialDiscount] = useState<number>(0);
  const [notes, setNotes] = useState<string>(account.notes);

  const [detectedSignals, setDetectedSignals] = useState<QbrSignals | null>(null);
  const [draftedQbr, setDraftedQbr] = useState<QbrDraft | null>(null);
  const [qbrSnapshotKey, setQbrSnapshotKey] = useState<string | null>(null);
  const [aiEngine, setAiEngine] = useState<AiEngineUsed>("deterministic-fallback");
  const [aiNotice, setAiNotice] = useState<AiNoticeReason | null>(null);

  const currentParamsKey = useMemo(
    () =>
      JSON.stringify({
        activeSeats,
        contractedSeats,
        usageDeltaPct,
        unresolvedP1,
        measuredUptime,
        commercialDiscount,
      }),
    [
      activeSeats,
      contractedSeats,
      usageDeltaPct,
      unresolvedP1,
      measuredUptime,
      commercialDiscount,
    ]
  );
  const isQbrStale = Boolean(draftedQbr && qbrSnapshotKey && qbrSnapshotKey !== currentParamsKey);

  const [isParsingFile, setIsParsingFile] = useState(false);
  const [isDraftingQbr, setIsDraftingQbr] = useState(false);
  const [submittedOffer, setSubmittedOffer] = useState<RenewalOffer | null>(null);
  const [printableOffer, setPrintableOffer] = useState<RenewalOffer | null>(null);

  const health = useMemo(
    () =>
      computeHealthScore(
        {
          contractedSeats,
          activeSeats,
          usageTrendDelta: usageDeltaPct / 100,
          unresolvedP1Tickets: unresolvedP1,
        },
        state.policy
      ),
    [contractedSeats, activeSeats, usageDeltaPct, unresolvedP1, state.policy]
  );

  const evaluation = useMemo(
    () =>
      evaluateRenewalOffer({
        arrEur: account.arrEur,
        measuredUptimePercent: measuredUptime,
        commercialDiscountPercent: commercialDiscount,
        policy: state.policy,
      }),
    [account.arrEur, measuredUptime, commercialDiscount, state.policy]
  );

  const mandatorySlaExceedsCap =
    evaluation.sla.slaCreditPercent > state.policy.maxAutoDiscountPercent;

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsParsingFile(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/ai/parse-note-file", {
        method: "POST",
        body: formData,
      });
      const json = (await res.json()) as {
        extractedText?: string;
        signals?: QbrSignals;
        error?: string;
      };
      if (!res.ok || !json.extractedText) {
        pushToast(json.error ?? "Failed to parse uploaded file.", "error");
        return;
      }
      setNotes(json.extractedText);
      setDetectedSignals(json.signals ?? null);
      pushToast(`Extracted ${json.extractedText.length} characters from ${file.name}.`, "success");
    } catch {
      pushToast("File upload failed. Check file format and size (max 4 MB).", "error");
    } finally {
      setIsParsingFile(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const applyDetectedSignals = () => {
    if (!detectedSignals) return;
    if (typeof detectedSignals.detectedUsageDeltaPercent === "number") {
      setUsageDeltaPct(Math.round(detectedSignals.detectedUsageDeltaPercent));
    }
    if (typeof detectedSignals.mentionedP1Count === "number") {
      setUnresolvedP1(detectedSignals.mentionedP1Count);
    }
    if (typeof detectedSignals.mentionedUptimePercent === "number") {
      setMeasuredUptime(detectedSignals.mentionedUptimePercent);
    }
    pushToast("Applied telemetry signals detected from QBR notes.", "info");
  };

  const handleApplyPolicySafeOffer = () => {
    setCommercialDiscount(evaluation.policySafeCommercialDiscountPercent);
    if (mandatorySlaExceedsCap) {
      pushToast(
        `Extra commercial discount capped at 0%. Mandatory ${evaluation.sla.slaCreditPercent}% SLA credit still requires VP Revenue sign-off.`,
        "warning"
      );
      return;
    }
    pushToast(
      `Applied policy-safe offer: ${evaluation.sla.slaCreditPercent}% SLA credit + ${evaluation.policySafeCommercialDiscountPercent}% commercial discount (within ${state.policy.maxAutoDiscountPercent}% cap).`,
      "success"
    );
  };

  const handleDraftQbr = async () => {
    if (!account) return;
    setIsDraftingQbr(true);
    setAiNotice(null);
    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (aiSettings.provider) headers["x-renewpilot-provider"] = aiSettings.provider;
      if (aiSettings.apiKey) headers["x-renewpilot-api-key"] = aiSettings.apiKey;
      if (aiSettings.model) headers["x-renewpilot-model"] = aiSettings.model;

      const res = await fetch("/api/ai/draft-qbr", {
        method: "POST",
        headers,
        body: JSON.stringify({
          account,
          activeSeats,
          contractedSeats,
          usageTrendDelta: usageDeltaPct / 100,
          unresolvedP1Tickets: unresolvedP1,
          measuredUptimePercent: measuredUptime,
          commercialDiscountPercent: commercialDiscount,
          notes,
          policy: state.policy,
        }),
      });

      const json = (await res.json()) as {
        data?: QbrDraft;
        engine?: AiEngineUsed;
        noticeReason?: AiNoticeReason;
        error?: string;
      };
      if (!res.ok || !json.data) {
        pushToast(json.error ?? "Failed to draft QBR brief.", "error");
        return;
      }

      setDraftedQbr(json.data);
      setQbrSnapshotKey(currentParamsKey);
      setAiEngine(json.engine ?? "deterministic-fallback");
      setAiNotice(json.noticeReason ?? null);
      if (json.data.extractedSignals) {
        setDetectedSignals(json.data.extractedSignals);
      }
      pushToast(
        `QBR Rescue Brief generated via ${aiEngineLabel(json.engine ?? "deterministic-fallback")}.`,
        "success"
      );
    } catch {
      pushToast("QBR drafting request failed.", "error");
    } finally {
      setIsDraftingQbr(false);
    }
  };

  const handleSubmitOffer = async () => {
    if (!account) return;
    const created = await submitOffer({
      accountId: account.id,
      activeSeats,
      contractedSeats,
      usageTrendDelta: usageDeltaPct / 100,
      unresolvedP1Tickets: unresolvedP1,
      measuredUptimePercent: measuredUptime,
      commercialDiscountPercent: commercialDiscount,
      sourceNotes: notes,
      qbrBrief: draftedQbr,
      aiEngine,
    });
    if (created) {
      setSubmittedOffer(created);
      pushToast(
        created.gateVerdict === "AUTO_ELIGIBLE"
          ? `Offer auto-approved for ${account.companyName} (${formatEur(created.netRetainedArrEur)} Net ARR).`
          : `Offer locked for VP Revenue approval (${created.totalConcessionPercent.toFixed(1)}% total concession).`,
        created.gateVerdict === "AUTO_ELIGIBLE" ? "success" : "warning"
      );
    }
  };

  const buildPreviewOffer = (): RenewalOffer | null => {
    if (submittedOffer) return submittedOffer;
    if (!account) return null;
    return {
      id: "preview-qbr",
      accountId: account.id,
      companyName: account.companyName,
      industry: account.industry,
      accountOwner: account.accountOwner,
      arrEur: account.arrEur,
      daysToRenewal: account.daysToRenewal,
      renewalDate: account.renewalDate,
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
      status:
        evaluation.gateVerdict === "AUTO_ELIGIBLE"
          ? "auto_approved"
          : "pending_vp_approval",
      qbrBrief: draftedQbr,
      sourceNotes: notes,
      aiEngine,
      decidedBy: null,
      decidedAt: null,
      decisionNote: null,
      createdAt: new Date().toISOString(),
    };
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Churn Audit, SLA Credit & Rescue Offer Studio
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Audit telemetry signals, calculate contractual SLA credits, enforce the {state.policy.maxAutoDiscountPercent}% VP discount cap, and draft an A4 Executive QBR package.
          </p>
        </div>

        <Link
          href="/pipeline"
          className="btn-nowrap rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
        >
          View VP Approval Queue
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-7">
          <section className="ui-card rounded-xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <label
                  htmlFor="account-selector"
                  className="block text-xs font-semibold uppercase tracking-wide text-slate-600"
                >
                  Select Customer Account
                </label>
                <select
                  id="account-selector"
                  value={account.id}
                  onChange={(e) => onSelectAccount(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-500 bg-white px-3 py-2 text-sm font-medium text-slate-900"
                >
                  {state.accounts.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.companyName} ({formatEur(item.arrEur)} ARR | {item.daysToRenewal}d to renewal)
                    </option>
                  ))}
                </select>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-right">
                <p className="text-xs text-slate-600">Contracted ARR</p>
                <p className="font-mono-tabular text-base font-bold text-slate-900">
                  {formatEur(account.arrEur)}
                </p>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
              <div>
                <label
                  htmlFor="active-seats-input"
                  className="block text-xs font-medium text-slate-700"
                >
                  Active Seats
                </label>
                <input
                  id="active-seats-input"
                  type="number"
                  min={0}
                  max={150000}
                  value={activeSeats}
                  onChange={(e) => setActiveSeats(Math.max(0, Number(e.target.value) || 0))}
                  className="font-mono-tabular mt-1 w-full rounded-lg border border-slate-500 bg-white px-2.5 py-1.5 text-sm text-slate-900"
                />
              </div>

              <div>
                <label
                  htmlFor="contracted-seats-input"
                  className="block text-xs font-medium text-slate-700"
                >
                  Contracted
                </label>
                <input
                  id="contracted-seats-input"
                  type="number"
                  min={0}
                  max={100000}
                  value={contractedSeats}
                  onChange={(e) =>
                    setContractedSeats(Math.max(0, Number(e.target.value) || 0))
                  }
                  className="font-mono-tabular mt-1 w-full rounded-lg border border-slate-500 bg-white px-2.5 py-1.5 text-sm text-slate-900"
                />
              </div>

              <div>
                <label
                  htmlFor="usage-delta-input"
                  className="block text-xs font-medium text-slate-700"
                >
                  30d Delta (%)
                </label>
                <input
                  id="usage-delta-input"
                  type="number"
                  min={-100}
                  max={500}
                  value={usageDeltaPct}
                  onChange={(e) => setUsageDeltaPct(Number(e.target.value) || 0)}
                  className="font-mono-tabular mt-1 w-full rounded-lg border border-slate-500 bg-white px-2.5 py-1.5 text-sm text-slate-900"
                />
              </div>

              <div>
                <label
                  htmlFor="p1-tickets-input"
                  className="block text-xs font-medium text-slate-700"
                >
                  Open P1s
                </label>
                <input
                  id="p1-tickets-input"
                  type="number"
                  min={0}
                  max={500}
                  value={unresolvedP1}
                  onChange={(e) => setUnresolvedP1(Math.max(0, Number(e.target.value) || 0))}
                  className="font-mono-tabular mt-1 w-full rounded-lg border border-slate-500 bg-white px-2.5 py-1.5 text-sm text-slate-900"
                />
              </div>

              <div>
                <label
                  htmlFor="uptime-input"
                  className="block text-xs font-medium text-slate-700"
                >
                  Uptime (%)
                </label>
                <input
                  id="uptime-input"
                  type="number"
                  step="0.01"
                  min={80}
                  max={100}
                  value={measuredUptime}
                  onChange={(e) => setMeasuredUptime(Number(e.target.value) || 0)}
                  className="font-mono-tabular mt-1 w-full rounded-lg border border-slate-500 bg-white px-2.5 py-1.5 text-sm text-slate-900"
                />
              </div>
            </div>

            {account.incidents.length > 0 ? (
              <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3">
                <p className="text-xs font-semibold text-slate-700">
                  Recorded SLA & Incident Log ({account.incidents.length})
                </p>
                <ul className="mt-2 space-y-1.5">
                  {account.incidents.map((inc) => (
                    <li
                      key={inc.id}
                      className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700"
                    >
                      <span>
                        <span className="font-mono-tabular font-semibold">{inc.date}</span>{" "}
                        [{inc.severity}] {inc.summary}
                      </span>
                      <span className="font-mono-tabular rounded bg-white px-2 py-0.5 font-medium text-slate-800 ring-1 ring-slate-200">
                        {inc.measuredUptimePercent.toFixed(2)}% uptime
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </section>

          <section className="ui-card rounded-xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  QBR & Support Call Notes Intake
                </h2>
                <p className="text-xs text-slate-600">
                  Upload PDF, DOCX, TXT, or MD (max 4 MB) or paste QBR notes (max 20,000 chars).
                </p>
              </div>
              <div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.docx,.txt,.md"
                  onChange={handleFileUpload}
                  className="hidden"
                  id="qbr-note-file-input"
                />
                <label
                  htmlFor="qbr-note-file-input"
                  className="btn-nowrap inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 cursor-pointer"
                >
                  <Upload className="h-3.5 w-3.5" strokeWidth={1.75} />
                  Upload Notes
                </label>
              </div>
            </div>

            <ActionLoader
              active={isParsingFile}
              title="Extracting QBR & support notes..."
              subtitle="Verifying binary header and scanning telemetry signals."
            />

            <label htmlFor="qbr-notes-textarea" className="sr-only">
              QBR and Support Call Notes
            </label>
            <textarea
              id="qbr-notes-textarea"
              value={notes}
              onChange={(e) => setNotes(e.target.value.slice(0, 20_000))}
              rows={5}
              placeholder="Paste customer QBR summary, ticket escalation notes, or renewal requests..."
              className="w-full rounded-lg border border-slate-500 bg-white p-3 text-sm text-slate-900 placeholder:text-slate-500"
            />

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
              <span className="font-mono-tabular">{notes.length} / 20,000 characters</span>
              {detectedSignals &&
              (detectedSignals.detectedUsageDeltaPercent !== null &&
                detectedSignals.detectedUsageDeltaPercent !== undefined ||
                detectedSignals.mentionedP1Count !== null &&
                  detectedSignals.mentionedP1Count !== undefined ||
                detectedSignals.mentionedUptimePercent !== null &&
                  detectedSignals.mentionedUptimePercent !== undefined) ? (
                <button
                  type="button"
                  onClick={applyDetectedSignals}
                  className="btn-nowrap rounded-md border border-teal-300 bg-teal-50 px-2.5 py-1 text-xs font-medium text-teal-900 hover:bg-teal-100 cursor-pointer"
                >
                  Apply Detected Note Signals
                </button>
              ) : null}
            </div>
          </section>

          <ActionLoader
            active={isDraftingQbr}
            title="Synthesizing Executive QBR Rescue Brief..."
            subtitle="Applying deterministic SLA math and structuring customer proposal."
          />

          {aiNotice ? (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-950">
              {aiNoticeLabel(aiNotice)}
            </div>
          ) : null}

          {draftedQbr ? (
            <section className="ui-card rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Executive QBR Rescue Brief
                  </h2>
                  <p className="text-xs text-slate-600">
                    Synthesized by {aiEngineLabel(aiEngine)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPrintableOffer(buildPreviewOffer())}
                  className="btn-nowrap inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 cursor-pointer"
                >
                  <Printer className="h-3.5 w-3.5" strokeWidth={1.75} />
                  Print / Export A4 QBR
                </button>
              </div>

              {isQbrStale ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs text-amber-950">
                  <span>
                    Telemetry or discount values changed since this QBR brief was generated.
                  </span>
                  <button
                    type="button"
                    disabled={isDraftingQbr}
                    onClick={handleDraftQbr}
                    className="btn-nowrap rounded-md border border-amber-400 bg-white px-2.5 py-1 font-semibold text-amber-950 hover:bg-amber-100 disabled:opacity-50 cursor-pointer"
                  >
                    Refresh QBR Brief
                  </button>
                </div>
              ) : null}

              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-sm leading-relaxed text-slate-800">
                {draftedQbr.executiveSummary}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Root-Cause Drivers
                  </h3>
                  <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-slate-700">
                    {draftedQbr.rootCauseDrivers.map((item, idx) => (
                      <li key={idx} className="rounded-md bg-slate-50 px-2.5 py-1.5">
                        {idx + 1}. {item}
                      </li>
                    ))}
                  </ul>
                </div>

                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                    60-Day Rescue Plan
                  </h3>
                  <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-slate-700">
                    {draftedQbr.recommendedRescuePlan.map((item, idx) => (
                      <li key={idx} className="rounded-md bg-slate-50 px-2.5 py-1.5">
                        {idx + 1}. {item}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                  SLA Credit Justification
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-700">
                  {draftedQbr.slaCreditJustification}
                </p>
              </div>

              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Customer Executive Email Draft
                </h3>
                <pre className="mt-1.5 rounded-lg border border-slate-200 bg-slate-50 p-3 font-sans text-xs leading-relaxed text-slate-800 whitespace-pre-wrap">
                  {draftedQbr.customerEmailDraft}
                </pre>
              </div>
            </section>
          ) : null}
        </div>

        <div className="space-y-5 lg:col-span-5">
          <section className="ui-card rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-slate-900">
                Account Health Score
              </h2>
              <RiskTierBadge tier={health.riskTier} />
            </div>

            <div className="flex items-baseline justify-between">
              <p className="font-mono-tabular text-4xl font-bold text-slate-900">
                {health.healthScore}
                <span className="text-lg font-medium text-slate-500"> / 100</span>
              </p>
              <span className="font-mono-tabular text-xs text-slate-600">
                Seat ratio: {health.seatUtilizationPercent.toFixed(0)}%
              </span>
            </div>

            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className={`h-full rounded-full transition-all ${
                  health.riskTier === "HEALTHY"
                    ? "bg-emerald-600"
                    : health.riskTier === "WATCH"
                      ? "bg-amber-500"
                      : "bg-rose-600"
                }`}
                style={{ width: `${health.healthScore}%` }}
              />
            </div>

            <dl className="grid grid-cols-3 gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
              <div>
                <dt className="text-slate-600">Seat Penalty</dt>
                <dd className="font-mono-tabular mt-0.5 font-semibold text-slate-900">
                  -{health.seatGapPenalty}
                </dd>
              </div>
              <div>
                <dt className="text-slate-600">Trend Penalty</dt>
                <dd className="font-mono-tabular mt-0.5 font-semibold text-slate-900">
                  -{health.usageDropPenalty}
                </dd>
              </div>
              <div>
                <dt className="text-slate-600">P1 Penalty</dt>
                <dd className="font-mono-tabular mt-0.5 font-semibold text-slate-900">
                  -{health.p1TicketPenalty}
                </dd>
              </div>
            </dl>
          </section>

          <section className="ui-card rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-slate-900">
                SLA Credit & Discount Guardrail
              </h2>
              <GateVerdictBadge verdict={evaluation.gateVerdict} />
            </div>

            <dl className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-sm">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-600">Measured Uptime Tier</dt>
                <dd className="font-mono-tabular font-medium text-slate-900">
                  {evaluation.sla.measuredUptimePercent.toFixed(2)}% ({evaluation.sla.slaCreditPercent}% SLA credit)
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-600">Monthly Fee Baseline Credit</dt>
                <dd className="font-mono-tabular text-slate-900">
                  {formatEur(evaluation.sla.monthlySlaCreditEur, 2)} / mo
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-600">Annual Renewal SLA Credit</dt>
                <dd className="font-mono-tabular font-semibold text-slate-900">
                  {formatEur(evaluation.sla.annualCreditImpactEur, 2)}
                </dd>
              </div>
            </dl>

            <div>
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="discount-slider"
                  className="text-sm font-medium text-slate-800"
                >
                  Additional Commercial Retention Discount
                </label>
                <span className="font-mono-tabular text-sm font-bold text-teal-800">
                  {commercialDiscount.toFixed(1)}%
                </span>
              </div>
              <input
                id="discount-slider"
                type="range"
                min={0}
                max={30}
                step={0.5}
                value={commercialDiscount}
                onChange={(e) => setCommercialDiscount(Number(e.target.value))}
                className="mt-2 w-full accent-teal-700 cursor-pointer"
              />
              <div className="mt-1 flex justify-between font-mono-tabular text-[11px] text-slate-500">
                <span>0%</span>
                <span>10% Policy Cap</span>
                <span>20%</span>
                <span>30%</span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleApplyPolicySafeOffer}
              className={`btn-nowrap flex w-full items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition cursor-pointer ${
                mandatorySlaExceedsCap
                  ? "border-amber-300 bg-amber-50 text-amber-950 hover:bg-amber-100"
                  : "border-teal-300 bg-teal-50 text-teal-900 hover:bg-teal-100"
              }`}
            >
              <ShieldCheck className="h-4 w-4 shrink-0" strokeWidth={1.75} />
              {mandatorySlaExceedsCap
                ? `Cap Extra Discount at 0% (${evaluation.sla.slaCreditPercent}% SLA Needs VP)`
                : `Apply Policy-Safe Offer (${evaluation.sla.slaCreditPercent}% SLA + ${evaluation.policySafeCommercialDiscountPercent}% Discount)`}
            </button>

            <div
              className={`rounded-xl border p-4 ${
                evaluation.needsVpApproval
                  ? "border-amber-300 bg-amber-50"
                  : "border-emerald-200 bg-emerald-50"
              }`}
            >
              <div className="flex items-start gap-2.5">
                {evaluation.needsVpApproval ? (
                  <ShieldAlert
                    className="mt-0.5 h-4 w-4 shrink-0 text-amber-800"
                    strokeWidth={1.75}
                  />
                ) : (
                  <CheckCircle2
                    className="mt-0.5 h-4 w-4 shrink-0 text-emerald-800"
                    strokeWidth={1.75}
                  />
                )}
                <div className="flex-1 text-xs leading-relaxed">
                  <p className="font-semibold text-slate-900">
                    Total Concession: {evaluation.totalConcessionPercent.toFixed(1)}% ({formatEur(evaluation.totalConcessionEur, 2)})
                  </p>
                  <p className="mt-0.5 font-mono-tabular text-sm font-bold text-slate-900">
                    Net Retained ARR: {formatEur(evaluation.netRetainedArrEur, 2)}
                  </p>
                  <p className="mt-1 text-slate-700">
                    {evaluation.needsVpApproval
                      ? `Exceeds the ${state.policy.maxAutoDiscountPercent}% autonomous authority cap. Submitting locks this offer for VP Revenue sign-off.`
                      : `Within the ${state.policy.maxAutoDiscountPercent}% autonomous authority cap. Ready for immediate approval.`}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-2.5 pt-1">
              <button
                type="button"
                disabled={isDraftingQbr}
                onClick={handleDraftQbr}
                className="btn-nowrap inline-flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 transition hover:bg-slate-50 active:scale-[0.99] disabled:opacity-50 cursor-pointer"
              >
                <Sparkles className="h-4 w-4 text-teal-700" strokeWidth={1.75} />
                Draft QBR Rescue Brief
              </button>

              <button
                type="button"
                disabled={isSyncing}
                onClick={handleSubmitOffer}
                className="btn-nowrap inline-flex w-full items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-800 active:scale-[0.99] disabled:opacity-50 cursor-pointer"
              >
                <Send className="h-4 w-4" strokeWidth={1.75} />
                {evaluation.needsVpApproval
                  ? "Submit for VP Revenue Approval"
                  : "Approve & Queue Rescue Offer"}
              </button>

              {submittedOffer ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
                  <span className="font-medium text-slate-700">
                    Saved Offer {submittedOffer.id}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setPrintableOffer(submittedOffer)}
                      className="inline-flex items-center gap-1 font-medium text-teal-800 hover:underline cursor-pointer"
                    >
                      <FileText className="h-3.5 w-3.5" />
                      Print A4
                    </button>
                    <Link
                      href="/pipeline"
                      className="font-medium text-slate-700 hover:underline"
                    >
                      Open Pipeline
                    </Link>
                  </div>
                </div>
              ) : null}
            </div>
          </section>
        </div>
      </div>

      <PrintableDoc
        offer={printableOffer}
        onClose={() => setPrintableOffer(null)}
      />
    </div>
  );
}

export default function RescuePage() {
  return (
    <Suspense
      fallback={
        <div className="ui-card rounded-xl p-6 text-sm text-slate-600">
          Loading Rescue Studio...
        </div>
      }
    >
      <RescueStudioContent />
    </Suspense>
  );
}
