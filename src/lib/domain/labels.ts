import {
  AiEngineUsed,
  AiNoticeReason,
  GateVerdict,
  OfferStatus,
  RiskTier,
} from "../storage/types";

export function riskTierLabel(tier: RiskTier): string {
  switch (tier) {
    case "HEALTHY":
      return "Healthy";
    case "WATCH":
      return "Watch";
    case "HIGH_CHURN_RISK":
      return "High Churn Risk";
  }
}

export function gateVerdictLabel(verdict: GateVerdict): string {
  return verdict === "AUTO_ELIGIBLE"
    ? "Auto-Eligible (Within Policy)"
    : "Needs VP Approval";
}

export function offerStatusLabel(status: OfferStatus): string {
  switch (status) {
    case "auto_approved":
      return "Auto-Approved";
    case "pending_vp_approval":
      return "Pending VP Approval";
    case "vp_approved":
      return "VP Approved";
    case "counter_offered":
      return "Counter-Offered";
    case "renewed":
      return "Renewed";
    case "rejected":
      return "Rejected / Re-Scope";
  }
}

export function aiEngineLabel(engine: AiEngineUsed): string {
  switch (engine) {
    case "openai":
      return "OpenAI Structured JSON";
    case "anthropic":
      return "Anthropic Structured JSON";
    case "gemini":
      return "Gemini Structured JSON";
    case "deterministic-fallback":
      return "Deterministic QBR Engine";
  }
}

export function aiNoticeLabel(reason: AiNoticeReason): string {
  switch (reason) {
    case "rate_limit_2m":
      return "Burst AI limit reached (5 calls per 2 minutes); switched cleanly to deterministic QBR synthesizer.";
    case "rate_limit_daily":
      return "Daily AI call quota reached; switched cleanly to deterministic QBR synthesizer.";
    case "provider_quota":
      return "External AI provider quota limit encountered; switched cleanly to deterministic QBR synthesizer.";
    case "provider_auth":
      return "External AI key rejected by provider; verify Settings or continue with deterministic QBR synthesizer.";
    case "provider_unavailable":
      return "External AI provider timed out or was unreachable; switched cleanly to deterministic QBR synthesizer.";
  }
}

export function formatEur(amount: number, decimals = 0): string {
  return `${amount.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })} EUR`;
}
