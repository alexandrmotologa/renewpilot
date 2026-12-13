"use client";

import React from "react";
import { Loader2 } from "lucide-react";

export function ActionLoader({
  active,
  title,
  subtitle,
}: {
  active: boolean;
  title: string;
  subtitle?: string;
}) {
  if (!active) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="rounded-xl border border-teal-200 bg-teal-50/70 px-4 py-3"
    >
      <div className="flex items-center gap-2.5 text-sm font-medium text-teal-950">
        <Loader2 className="h-4 w-4 animate-spin text-teal-700" strokeWidth={2} />
        <span>{title}</span>
      </div>
      {subtitle ? (
        <p className="mt-1 text-xs text-teal-900/80">{subtitle}</p>
      ) : null}
      <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-teal-200/70">
        <div className="rp-progress-indeterminate h-full w-1/2 rounded-full bg-teal-700" />
      </div>
    </div>
  );
}
