"use client";

import React from "react";
import {
  gateVerdictLabel,
  offerStatusLabel,
  riskTierLabel,
} from "@/lib/domain/labels";
import { GateVerdict, OfferStatus, RiskTier } from "@/lib/storage/types";

export function RiskTierBadge({ tier }: { tier: RiskTier }) {
  const styles =
    tier === "HEALTHY"
      ? "border-emerald-200 bg-emerald-50 text-emerald-900"
      : tier === "WATCH"
        ? "border-amber-300 bg-amber-50 text-amber-900"
        : "border-rose-200 bg-rose-50 text-rose-900";

  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold whitespace-nowrap shrink-0 ${styles}`}
    >
      {riskTierLabel(tier)}
    </span>
  );
}

export function GateVerdictBadge({ verdict }: { verdict: GateVerdict }) {
  const styles =
    verdict === "AUTO_ELIGIBLE"
      ? "border-emerald-200 bg-emerald-50 text-emerald-900"
      : "border-amber-300 bg-amber-50 text-amber-900";

  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold whitespace-nowrap shrink-0 ${styles}`}
    >
      {gateVerdictLabel(verdict)}
    </span>
  );
}

export function OfferStatusBadge({ status }: { status: OfferStatus }) {
  const styles =
    status === "renewed" || status === "vp_approved" || status === "auto_approved"
      ? "border-emerald-200 bg-emerald-50 text-emerald-900"
      : status === "rejected"
        ? "border-rose-200 bg-rose-50 text-rose-900"
        : "border-amber-300 bg-amber-50 text-amber-900";

  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold whitespace-nowrap shrink-0 ${styles}`}
    >
      {offerStatusLabel(status)}
    </span>
  );
}
