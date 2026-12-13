"use client";

import React, { useMemo, useState } from "react";
import { Download, Plus, Save } from "lucide-react";
import { buildArrForecastCsv } from "@/lib/domain/csv";
import { formatEur } from "@/lib/domain/labels";
import { useRenewStore } from "@/lib/storage/store";
import {
  AccountContractSchema,
  RevOpsPolicy,
  RevOpsPolicySchema,
} from "@/lib/storage/types";
import { triggerTextDownload } from "@/lib/utils/download";

function PolicyEditorForm({
  policy,
  isSyncing,
  onSavePolicy,
}: {
  policy: RevOpsPolicy;
  isSyncing: boolean;
  onSavePolicy: (nextPolicy: RevOpsPolicy) => Promise<void>;
}) {
  const { pushToast } = useRenewStore();
  const [policyDraft, setPolicyDraft] = useState<RevOpsPolicy>(policy);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = RevOpsPolicySchema.safeParse(policyDraft);
    if (!parsed.success) {
      pushToast(
        parsed.error.issues[0]?.message ?? "Invalid policy thresholds.",
        "error"
      );
      return;
    }
    await onSavePolicy(parsed.data);
    pushToast("SLA credit schedule and health scoring weights updated.", "success");
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="ui-card rounded-xl p-5 space-y-5 lg:col-span-6"
    >
      <div>
        <h2 className="text-base font-semibold text-slate-900">
          Contractual SLA & Discount Policy
        </h2>
        <p className="text-xs text-slate-600">
          Changes apply immediately to all live health scores and VP escalation gates.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div>
          <label
            htmlFor="policy-tier1-uptime"
            className="block text-xs font-medium text-slate-700"
          >
            Tier 1 Uptime (&gt;= %)
          </label>
          <input
            id="policy-tier1-uptime"
            type="number"
            step="0.01"
            value={policyDraft.tier1MinUptime}
            onChange={(e) =>
              setPolicyDraft({ ...policyDraft, tier1MinUptime: Number(e.target.value) })
            }
            className="font-mono-tabular mt-1 w-full rounded-lg border border-slate-500 bg-white px-2.5 py-1.5 text-sm text-slate-900"
          />
        </div>
        <div>
          <label
            htmlFor="policy-tier2-uptime"
            className="block text-xs font-medium text-slate-700"
          >
            Tier 2 Uptime (&gt;= %)
          </label>
          <input
            id="policy-tier2-uptime"
            type="number"
            step="0.01"
            value={policyDraft.tier2MinUptime}
            onChange={(e) =>
              setPolicyDraft({ ...policyDraft, tier2MinUptime: Number(e.target.value) })
            }
            className="font-mono-tabular mt-1 w-full rounded-lg border border-slate-500 bg-white px-2.5 py-1.5 text-sm text-slate-900"
          />
        </div>
        <div>
          <label
            htmlFor="policy-tier3-uptime"
            className="block text-xs font-medium text-slate-700"
          >
            Tier 3 Uptime (&gt;= %)
          </label>
          <input
            id="policy-tier3-uptime"
            type="number"
            step="0.01"
            value={policyDraft.tier3MinUptime}
            onChange={(e) =>
              setPolicyDraft({ ...policyDraft, tier3MinUptime: Number(e.target.value) })
            }
            className="font-mono-tabular mt-1 w-full rounded-lg border border-slate-500 bg-white px-2.5 py-1.5 text-sm text-slate-900"
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div>
          <label
            htmlFor="policy-tier1-credit"
            className="block text-xs font-medium text-slate-700"
          >
            Tier 1 Credit (%)
          </label>
          <input
            id="policy-tier1-credit"
            type="number"
            value={policyDraft.tier1CreditPercent}
            onChange={(e) =>
              setPolicyDraft({
                ...policyDraft,
                tier1CreditPercent: Number(e.target.value),
              })
            }
            className="font-mono-tabular mt-1 w-full rounded-lg border border-slate-500 bg-white px-2.5 py-1.5 text-sm text-slate-900"
          />
        </div>
        <div>
          <label
            htmlFor="policy-tier2-credit"
            className="block text-xs font-medium text-slate-700"
          >
            Tier 2 Credit (%)
          </label>
          <input
            id="policy-tier2-credit"
            type="number"
            value={policyDraft.tier2CreditPercent}
            onChange={(e) =>
              setPolicyDraft({
                ...policyDraft,
                tier2CreditPercent: Number(e.target.value),
              })
            }
            className="font-mono-tabular mt-1 w-full rounded-lg border border-slate-500 bg-white px-2.5 py-1.5 text-sm text-slate-900"
          />
        </div>
        <div>
          <label
            htmlFor="policy-tier3-credit"
            className="block text-xs font-medium text-slate-700"
          >
            Tier 3 Credit (%)
          </label>
          <input
            id="policy-tier3-credit"
            type="number"
            value={policyDraft.tier3CreditPercent}
            onChange={(e) =>
              setPolicyDraft({
                ...policyDraft,
                tier3CreditPercent: Number(e.target.value),
              })
            }
            className="font-mono-tabular mt-1 w-full rounded-lg border border-slate-500 bg-white px-2.5 py-1.5 text-sm text-slate-900"
          />
        </div>
        <div>
          <label
            htmlFor="policy-tier4-credit"
            className="block text-xs font-medium text-slate-700"
          >
            &lt; Tier 3 Credit (%)
          </label>
          <input
            id="policy-tier4-credit"
            type="number"
            value={policyDraft.tier4CreditPercent}
            onChange={(e) =>
              setPolicyDraft({
                ...policyDraft,
                tier4CreditPercent: Number(e.target.value),
              })
            }
            className="font-mono-tabular mt-1 w-full rounded-lg border border-slate-500 bg-white px-2.5 py-1.5 text-sm text-slate-900"
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div>
          <label
            htmlFor="policy-max-auto"
            className="block text-xs font-medium text-slate-700"
          >
            Max Auto Concession (%)
          </label>
          <input
            id="policy-max-auto"
            type="number"
            min={0}
            max={30}
            value={policyDraft.maxAutoDiscountPercent}
            onChange={(e) =>
              setPolicyDraft({
                ...policyDraft,
                maxAutoDiscountPercent: Number(e.target.value),
              })
            }
            className="font-mono-tabular mt-1 w-full rounded-lg border border-slate-500 bg-white px-2.5 py-1.5 text-sm text-slate-900"
          />
        </div>
        <div>
          <label
            htmlFor="policy-seat-target"
            className="block text-xs font-medium text-slate-700"
          >
            Target Seat Ratio
          </label>
          <input
            id="policy-seat-target"
            type="number"
            step="0.05"
            min={0.2}
            max={1}
            value={policyDraft.seatTargetRatio}
            onChange={(e) =>
              setPolicyDraft({
                ...policyDraft,
                seatTargetRatio: Number(e.target.value),
              })
            }
            className="font-mono-tabular mt-1 w-full rounded-lg border border-slate-500 bg-white px-2.5 py-1.5 text-sm text-slate-900"
          />
        </div>
        <div>
          <label
            htmlFor="policy-seat-weight"
            className="block text-xs font-medium text-slate-700"
          >
            Seat Penalty Weight
          </label>
          <input
            id="policy-seat-weight"
            type="number"
            min={0}
            max={100}
            value={policyDraft.seatPenaltyWeight}
            onChange={(e) =>
              setPolicyDraft({
                ...policyDraft,
                seatPenaltyWeight: Number(e.target.value),
              })
            }
            className="font-mono-tabular mt-1 w-full rounded-lg border border-slate-500 bg-white px-2.5 py-1.5 text-sm text-slate-900"
          />
        </div>
        <div>
          <label
            htmlFor="policy-trend-weight"
            className="block text-xs font-medium text-slate-700"
          >
            Trend Penalty Weight
          </label>
          <input
            id="policy-trend-weight"
            type="number"
            min={0}
            max={100}
            value={policyDraft.trendPenaltyWeight}
            onChange={(e) =>
              setPolicyDraft({
                ...policyDraft,
                trendPenaltyWeight: Number(e.target.value),
              })
            }
            className="font-mono-tabular mt-1 w-full rounded-lg border border-slate-500 bg-white px-2.5 py-1.5 text-sm text-slate-900"
          />
        </div>
        <div>
          <label
            htmlFor="policy-p1-weight"
            className="block text-xs font-medium text-slate-700"
          >
            P1 Ticket Penalty
          </label>
          <input
            id="policy-p1-weight"
            type="number"
            min={0}
            max={50}
            value={policyDraft.p1TicketWeight}
            onChange={(e) =>
              setPolicyDraft({
                ...policyDraft,
                p1TicketWeight: Number(e.target.value),
              })
            }
            className="font-mono-tabular mt-1 w-full rounded-lg border border-slate-500 bg-white px-2.5 py-1.5 text-sm text-slate-900"
          />
        </div>
        <div>
          <label
            htmlFor="policy-high-risk"
            className="block text-xs font-medium text-slate-700"
          >
            High-Risk Cutoff (&lt;)
          </label>
          <input
            id="policy-high-risk"
            type="number"
            min={10}
            max={80}
            value={policyDraft.highRiskThreshold}
            onChange={(e) =>
              setPolicyDraft({
                ...policyDraft,
                highRiskThreshold: Number(e.target.value),
              })
            }
            className="font-mono-tabular mt-1 w-full rounded-lg border border-slate-500 bg-white px-2.5 py-1.5 text-sm text-slate-900"
          />
        </div>
        <div>
          <label
            htmlFor="policy-watch-cutoff"
            className="block text-xs font-medium text-slate-700"
          >
            Healthy Cutoff (&gt;=)
          </label>
          <input
            id="policy-watch-cutoff"
            type="number"
            min={20}
            max={95}
            value={policyDraft.watchThreshold}
            onChange={(e) =>
              setPolicyDraft({
                ...policyDraft,
                watchThreshold: Number(e.target.value),
              })
            }
            className="font-mono-tabular mt-1 w-full rounded-lg border border-slate-500 bg-white px-2.5 py-1.5 text-sm text-slate-900"
          />
        </div>
      </div>

      <button
        type="submit"
        disabled={isSyncing}
        className="btn-nowrap inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white transition hover:bg-teal-800 disabled:opacity-50 cursor-pointer"
      >
        <Save className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
        Save Policy Rules
      </button>
    </form>
  );
}

export default function PoliciesPage() {
  const { state, updatePolicy, addAccount, pushToast, isSyncing } = useRenewStore();

  const policyKey = useMemo(() => JSON.stringify(state.policy), [state.policy]);

  const [companyName, setCompanyName] = useState("");
  const [industry, setIndustry] = useState("");
  const [accountOwner, setAccountOwner] = useState("");
  const [csmEmail, setCsmEmail] = useState("");
  const [executiveSponsor, setExecutiveSponsor] = useState("");
  const [arrEur, setArrEur] = useState("");
  const [contractedSeats, setContractedSeats] = useState("");
  const [activeSeats, setActiveSeats] = useState("");
  const [usageDeltaPct, setUsageDeltaPct] = useState("");
  const [unresolvedP1Tickets, setUnresolvedP1Tickets] = useState("0");
  const [measuredUptimePercent, setMeasuredUptimePercent] = useState("99.95");
  const [renewalDate, setRenewalDate] = useState("2027-02-15");

  const handleAddAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    const todayMs = Date.now();
    const renewalMs = Date.parse(`${renewalDate}T00:00:00Z`);
    const daysToRenewal = Number.isFinite(renewalMs)
      ? Math.max(0, Math.round((renewalMs - todayMs) / 86_400_000))
      : 45;

    const candidate = {
      companyName: companyName.trim(),
      industry: industry.trim() || "B2B SaaS",
      accountOwner: accountOwner.trim(),
      csmEmail: csmEmail.trim(),
      executiveSponsor: executiveSponsor.trim(),
      arrEur: Number(arrEur),
      contractedSeats: Number(contractedSeats),
      activeSeats: Number(activeSeats),
      usageTrendDelta: (Number(usageDeltaPct) || 0) / 100,
      unresolvedP1Tickets: Number(unresolvedP1Tickets) || 0,
      measuredUptimePercent: Number(measuredUptimePercent) || 99.95,
      daysToRenewal,
      renewalDate,
      incidents: [],
      notes: "",
    };

    const parsed = AccountContractSchema.omit({ id: true }).safeParse(candidate);
    if (!parsed.success) {
      pushToast(
        parsed.error.issues[0]?.message ?? "Please complete all required account fields.",
        "error"
      );
      return;
    }

    await addAccount(parsed.data);
    pushToast(`Added ${parsed.data.companyName} to account registry.`, "success");

    setCompanyName("");
    setIndustry("");
    setAccountOwner("");
    setCsmEmail("");
    setExecutiveSponsor("");
    setArrEur("");
    setContractedSeats("");
    setActiveSeats("");
    setUsageDeltaPct("");
    setUnresolvedP1Tickets("0");
    setMeasuredUptimePercent("99.95");
  };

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
            SLA Tiers, Churn Weights & Account Registry
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Configure contractual SLA credit schedules, VP discount guardrails, and active customer contract metadata.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          className="btn-nowrap inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 cursor-pointer"
        >
          <Download className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          Export ARR CSV
        </button>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <PolicyEditorForm
          key={policyKey}
          policy={state.policy}
          isSyncing={isSyncing}
          onSavePolicy={updatePolicy}
        />

        <form
          onSubmit={handleAddAccount}
          className="ui-card rounded-xl p-5 space-y-4 lg:col-span-6"
        >
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Register New Customer Account
            </h2>
            <p className="text-xs text-slate-600">
              Add an active B2B contract to track renewal health and SLA exposure.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="acct-company-name" className="block text-xs font-medium text-slate-700">
                Company Name
              </label>
              <input
                id="acct-company-name"
                type="text"
                required
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="e.g. Baltic Logistics Cloud"
                className="mt-1 w-full rounded-lg border border-slate-500 bg-white px-2.5 py-1.5 text-sm text-slate-900"
              />
            </div>
            <div>
              <label htmlFor="acct-industry" className="block text-xs font-medium text-slate-700">
                Industry
              </label>
              <input
                id="acct-industry"
                type="text"
                required
                value={industry}
                onChange={(e) => setIndustry(e.target.value)}
                placeholder="e.g. FinTech"
                className="mt-1 w-full rounded-lg border border-slate-500 bg-white px-2.5 py-1.5 text-sm text-slate-900"
              />
            </div>
            <div>
              <label htmlFor="acct-owner" className="block text-xs font-medium text-slate-700">
                Account Owner
              </label>
              <input
                id="acct-owner"
                type="text"
                required
                value={accountOwner}
                onChange={(e) => setAccountOwner(e.target.value)}
                placeholder="e.g. Elena Vance"
                className="mt-1 w-full rounded-lg border border-slate-500 bg-white px-2.5 py-1.5 text-sm text-slate-900"
              />
            </div>
            <div>
              <label htmlFor="acct-csm-email" className="block text-xs font-medium text-slate-700">
                CSM Email
              </label>
              <input
                id="acct-csm-email"
                type="email"
                required
                value={csmEmail}
                onChange={(e) => setCsmEmail(e.target.value)}
                placeholder="csm@company.com"
                className="mt-1 w-full rounded-lg border border-slate-500 bg-white px-2.5 py-1.5 text-sm text-slate-900"
              />
            </div>
            <div>
              <label htmlFor="acct-sponsor" className="block text-xs font-medium text-slate-700">
                Executive Sponsor
              </label>
              <input
                id="acct-sponsor"
                type="text"
                required
                value={executiveSponsor}
                onChange={(e) => setExecutiveSponsor(e.target.value)}
                placeholder="Name (Role)"
                className="mt-1 w-full rounded-lg border border-slate-500 bg-white px-2.5 py-1.5 text-sm text-slate-900"
              />
            </div>
            <div>
              <label htmlFor="acct-arr-eur" className="block text-xs font-medium text-slate-700">
                Annual Recurring Revenue (EUR)
              </label>
              <input
                id="acct-arr-eur"
                type="number"
                required
                min={0}
                value={arrEur}
                onChange={(e) => setArrEur(e.target.value)}
                placeholder="24000"
                className="font-mono-tabular mt-1 w-full rounded-lg border border-slate-500 bg-white px-2.5 py-1.5 text-sm text-slate-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="acct-contracted-seats" className="block text-xs font-medium text-slate-700">
                Contracted Seats
              </label>
              <input
                id="acct-contracted-seats"
                type="number"
                required
                min={0}
                value={contractedSeats}
                onChange={(e) => setContractedSeats(e.target.value)}
                placeholder="50"
                className="font-mono-tabular mt-1 w-full rounded-lg border border-slate-500 bg-white px-2.5 py-1.5 text-sm text-slate-900"
              />
            </div>
            <div>
              <label htmlFor="acct-active-seats" className="block text-xs font-medium text-slate-700">
                Active Seats
              </label>
              <input
                id="acct-active-seats"
                type="number"
                required
                min={0}
                value={activeSeats}
                onChange={(e) => setActiveSeats(e.target.value)}
                placeholder="38"
                className="font-mono-tabular mt-1 w-full rounded-lg border border-slate-500 bg-white px-2.5 py-1.5 text-sm text-slate-900"
              />
            </div>
            <div>
              <label htmlFor="acct-usage-delta" className="block text-xs font-medium text-slate-700">
                30d Usage Delta (%)
              </label>
              <input
                id="acct-usage-delta"
                type="number"
                required
                value={usageDeltaPct}
                onChange={(e) => setUsageDeltaPct(e.target.value)}
                placeholder="-15"
                className="font-mono-tabular mt-1 w-full rounded-lg border border-slate-500 bg-white px-2.5 py-1.5 text-sm text-slate-900"
              />
            </div>
            <div>
              <label htmlFor="acct-p1-tickets" className="block text-xs font-medium text-slate-700">
                Open P1 Tickets
              </label>
              <input
                id="acct-p1-tickets"
                type="number"
                min={0}
                value={unresolvedP1Tickets}
                onChange={(e) => setUnresolvedP1Tickets(e.target.value)}
                className="font-mono-tabular mt-1 w-full rounded-lg border border-slate-500 bg-white px-2.5 py-1.5 text-sm text-slate-900"
              />
            </div>
            <div>
              <label htmlFor="acct-uptime" className="block text-xs font-medium text-slate-700">
                Uptime (%)
              </label>
              <input
                id="acct-uptime"
                type="number"
                step="0.01"
                min={80}
                max={100}
                value={measuredUptimePercent}
                onChange={(e) => setMeasuredUptimePercent(e.target.value)}
                className="font-mono-tabular mt-1 w-full rounded-lg border border-slate-500 bg-white px-2.5 py-1.5 text-sm text-slate-900"
              />
            </div>
            <div>
              <label htmlFor="acct-renewal-date" className="block text-xs font-medium text-slate-700">
                Renewal Date
              </label>
              <input
                id="acct-renewal-date"
                type="date"
                required
                value={renewalDate}
                onChange={(e) => setRenewalDate(e.target.value)}
                className="font-mono-tabular mt-1 w-full rounded-lg border border-slate-500 bg-white px-2.5 py-1.5 text-sm text-slate-900"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={isSyncing}
            className="btn-nowrap inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white transition hover:bg-teal-800 disabled:opacity-50 cursor-pointer"
          >
            <Plus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            Add Customer Account
          </button>
        </form>
      </div>

      <section className="ui-card min-w-0 rounded-xl p-5 space-y-3">
        <h2 className="text-base font-semibold text-slate-900">
          Customer Contract Registry ({state.accounts.length})
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-2 pr-4">Company</th>
                <th className="py-2 pr-4">Sponsor</th>
                <th className="py-2 pr-4">Seats</th>
                <th className="py-2 pr-4">Uptime</th>
                <th className="py-2 pr-4">Renewal Date</th>
                <th className="py-2 text-right">ARR</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {state.accounts.map((acct) => (
                <tr key={acct.id}>
                  <td className="py-2.5 pr-4">
                    <p className="font-medium text-slate-900">{acct.companyName}</p>
                    <p className="text-xs text-slate-600">{acct.industry}</p>
                  </td>
                  <td className="py-2.5 pr-4 text-xs text-slate-700">
                    {acct.executiveSponsor}
                  </td>
                  <td className="py-2.5 pr-4 font-mono-tabular text-xs text-slate-800">
                    {acct.activeSeats} / {acct.contractedSeats}
                  </td>
                  <td className="py-2.5 pr-4 font-mono-tabular text-xs text-slate-800">
                    {acct.measuredUptimePercent.toFixed(2)}%
                  </td>
                  <td className="py-2.5 pr-4 font-mono-tabular text-xs text-slate-800">
                    {acct.renewalDate}
                  </td>
                  <td className="py-2.5 text-right font-mono-tabular font-semibold text-slate-900">
                    {formatEur(acct.arrEur)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
