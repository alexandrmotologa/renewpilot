import { z } from "zod";
import { computeHealthScore } from "../domain/health-score";
import { evaluateRenewalOffer } from "../domain/renewal-offer";
import {
  AiEngineUsed,
  AiNoticeReason,
  AiProviderChoice,
  QbrDraft,
  QbrDraftSchema,
} from "../storage/types";
import { buildQbrFallback, QbrSynthesisInput } from "./fallback";
import { consumeAiRateLimit, RateLimitInfo } from "./rate-limit";

export interface AiRuntimeConfig {
  provider?: AiProviderChoice;
  apiKey?: string;
  model?: string;
  clientIpHash?: string;
}

interface ResolvedProvider {
  engine: Exclude<AiEngineUsed, "deterministic-fallback">;
  apiKey: string;
  model: string;
  usingServerKey: boolean;
}

const DEFAULT_GEMINI_MODEL = "gemini-2.5-flash";

export function isServerAiConfigured(): boolean {
  const provider = process.env.RENEWPILOT_AI_PROVIDER ?? "auto";
  if (provider === "deterministic") return false;
  return Boolean(
    process.env.OPENAI_API_KEY?.trim() ||
      process.env.ANTHROPIC_API_KEY?.trim() ||
      process.env.GEMINI_API_KEY?.trim()
  );
}

function resolveProvider(config?: AiRuntimeConfig): ResolvedProvider | null {
  const preferred =
    config?.provider && config.provider !== "auto"
      ? config.provider
      : ((process.env.RENEWPILOT_AI_PROVIDER as AiProviderChoice | undefined) ?? "auto");

  if (preferred === "deterministic") return null;

  const userKey = config?.apiKey?.trim();
  if (userKey && preferred !== "auto") {
    return {
      engine: preferred,
      apiKey: userKey,
      model:
        config?.model?.trim() ||
        (preferred === "openai"
          ? "gpt-4o-mini"
          : preferred === "anthropic"
            ? "claude-3-5-haiku-latest"
            : DEFAULT_GEMINI_MODEL),
      usingServerKey: false,
    };
  }

  if (preferred === "openai" || (preferred === "auto" && process.env.OPENAI_API_KEY)) {
    const key = userKey || process.env.OPENAI_API_KEY;
    if (key) {
      return {
        engine: "openai",
        apiKey: key,
        model: config?.model?.trim() || "gpt-4o-mini",
        usingServerKey: !userKey,
      };
    }
  }

  if (preferred === "anthropic" || (preferred === "auto" && process.env.ANTHROPIC_API_KEY)) {
    const key = userKey || process.env.ANTHROPIC_API_KEY;
    if (key) {
      return {
        engine: "anthropic",
        apiKey: key,
        model: config?.model?.trim() || "claude-3-5-haiku-latest",
        usingServerKey: !userKey,
      };
    }
  }

  if (preferred === "gemini" || (preferred === "auto" && process.env.GEMINI_API_KEY)) {
    const key = userKey || process.env.GEMINI_API_KEY;
    if (key) {
      return {
        engine: "gemini",
        apiKey: key,
        model: config?.model?.trim() || DEFAULT_GEMINI_MODEL,
        usingServerKey: !userKey,
      };
    }
  }

  return null;
}

function extractJsonBlock(raw: string): unknown {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : raw.trim();
  const firstBrace = candidate.indexOf("{");
  const lastBrace = candidate.lastIndexOf("}");
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    return JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
  }
  return JSON.parse(candidate);
}

async function callLlmJson<T>(
  resolved: ResolvedProvider,
  systemPrompt: string,
  userPrompt: string,
  schema: z.ZodType<T>
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);
  const safePrompt = userPrompt.slice(0, 12_000);

  try {
    let rawText = "";

    if (resolved.engine === "openai") {
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${resolved.apiKey}`,
        },
        body: JSON.stringify({
          model: resolved.model,
          temperature: 0.2,
          max_tokens: 1100,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: safePrompt },
          ],
        }),
        signal: controller.signal,
      });
      if (!res.ok) throw new Error(`OpenAI HTTP ${res.status}`);
      const json = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      rawText = json.choices?.[0]?.message?.content ?? "";
    } else if (resolved.engine === "anthropic") {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": resolved.apiKey,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model: resolved.model,
          max_tokens: 1100,
          temperature: 0.2,
          system: systemPrompt,
          messages: [{ role: "user", content: safePrompt }],
        }),
        signal: controller.signal,
      });
      if (!res.ok) throw new Error(`Anthropic HTTP ${res.status}`);
      const json = (await res.json()) as {
        content?: Array<{ text?: string }>;
      };
      rawText = json.content?.[0]?.text ?? "";
    } else {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        resolved.model
      )}:generateContent`;
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": resolved.apiKey,
        },
        body: JSON.stringify({
          contents: [
            {
              role: "user",
              parts: [{ text: `${systemPrompt}\n\nINPUT:\n${safePrompt}` }],
            },
          ],
          generationConfig: {
            temperature: 0.2,
            maxOutputTokens: 1100,
            responseMimeType: "application/json",
          },
        }),
        signal: controller.signal,
      });
      if (!res.ok) {
        const errBody = await res.text().catch(() => "");
        throw new Error(`Gemini HTTP ${res.status} ${errBody.slice(0, 160)}`);
      }
      const json = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      rawText = json.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
    }

    const parsedJson = extractJsonBlock(rawText);
    return schema.parse(parsedJson);
  } finally {
    clearTimeout(timer);
  }
}

export function classifyProviderError(err: unknown): AiNoticeReason {
  const msg = err instanceof Error ? err.message : String(err ?? "");
  if (/\b(429|402|quota|rate.?limit|resource.?exhausted)\b/i.test(msg)) {
    return "provider_quota";
  }
  if (/\b(401|403|unauthorized|forbidden|invalid.?api.?key|api_key_invalid|api key not valid)\b/i.test(msg)) {
    return "provider_auth";
  }
  return "provider_unavailable";
}

export async function draftQbrWithAi(
  input: QbrSynthesisInput,
  config?: AiRuntimeConfig
): Promise<{
  data: QbrDraft;
  engine: AiEngineUsed;
  rateLimited?: boolean;
  rateLimitInfo?: RateLimitInfo;
  noticeReason?: AiNoticeReason;
  fallbackReason?: string;
}> {
  const fallbackDraft = buildQbrFallback(input);
  const resolved = resolveProvider(config);

  if (!resolved) {
    return {
      data: fallbackDraft,
      engine: "deterministic-fallback",
    };
  }

  if (resolved.usingServerKey) {
    const rateLimitInfo = await consumeAiRateLimit(config?.clientIpHash ?? "anonymous");
    if (!rateLimitInfo.allowed) {
      return {
        data: fallbackDraft,
        engine: "deterministic-fallback",
        rateLimited: true,
        rateLimitInfo,
        noticeReason:
          rateLimitInfo.limitReason === "daily_cap" ? "rate_limit_daily" : "rate_limit_2m",
        fallbackReason: "Rate limit exceeded; switched cleanly to deterministic QBR engine.",
      };
    }
  }

  const health = computeHealthScore(
    {
      contractedSeats: input.contractedSeats,
      activeSeats: input.activeSeats,
      usageTrendDelta: input.usageTrendDelta,
      unresolvedP1Tickets: input.unresolvedP1Tickets,
    },
    input.policy
  );
  const evaluation = evaluateRenewalOffer({
    arrEur: input.account.arrEur,
    measuredUptimePercent: input.measuredUptimePercent,
    commercialDiscountPercent: input.commercialDiscountPercent,
    policy: input.policy,
  });

  const systemPrompt = `You are a B2B SaaS Revenue Operations & Customer Success Executive Advisor.
Draft a concise, factual Executive QBR Rescue Brief strictly in JSON matching:
{
  "executiveSummary": string,
  "rootCauseDrivers": string[],
  "slaCreditJustification": string,
  "recommendedRescuePlan": string[],
  "customerEmailDraft": string,
  "extractedSignals": {
    "detectedUsageDeltaPercent": number | null,
    "mentionedP1Count": number | null,
    "mentionedUptimePercent": number | null,
    "competitorThreat": string | null
  }
}
Rules:
- Use only factual metrics provided in the context. Do not alter the deterministic SLA credit (${evaluation.sla.slaCreditPercent}%), total concession (${evaluation.totalConcessionPercent}%), or Net Retained ARR (${evaluation.netRetainedArrEur} EUR).
- Keep executiveSummary factual and free of hype or em-dashes.`;

  const userPrompt = JSON.stringify({
    account: {
      companyName: input.account.companyName,
      industry: input.account.industry,
      accountOwner: input.account.accountOwner,
      executiveSponsor: input.account.executiveSponsor,
      arrEur: input.account.arrEur,
      renewalDate: input.account.renewalDate,
      daysToRenewal: input.account.daysToRenewal,
    },
    telemetry: {
      activeSeats: input.activeSeats,
      contractedSeats: input.contractedSeats,
      seatUtilizationPercent: health.seatUtilizationPercent,
      usageTrendDeltaPercent: Math.round(input.usageTrendDelta * 100),
      unresolvedP1Tickets: input.unresolvedP1Tickets,
      healthScore: health.healthScore,
      riskTier: health.riskTier,
    },
    financials: {
      measuredUptimePercent: evaluation.sla.measuredUptimePercent,
      slaCreditPercent: evaluation.sla.slaCreditPercent,
      monthlySlaCreditEur: evaluation.sla.monthlySlaCreditEur,
      annualCreditImpactEur: evaluation.sla.annualCreditImpactEur,
      commercialDiscountPercent: evaluation.commercialDiscountPercent,
      totalConcessionPercent: evaluation.totalConcessionPercent,
      netRetainedArrEur: evaluation.netRetainedArrEur,
      gateVerdict: evaluation.gateVerdict,
    },
    notes: input.notes.slice(0, 8_000),
  });

  try {
    const data = await callLlmJson<QbrDraft>(
      resolved,
      systemPrompt,
      userPrompt,
      QbrDraftSchema as z.ZodType<QbrDraft>
    );
    return {
      data,
      engine: resolved.engine,
    };
  } catch (err) {
    return {
      data: fallbackDraft,
      engine: "deterministic-fallback",
      noticeReason: classifyProviderError(err),
      fallbackReason: err instanceof Error ? err.message : "LLM fallback",
    };
  }
}
