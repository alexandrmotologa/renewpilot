import { NextRequest } from "next/server";
import { AiProviderChoice, AiProviderChoiceSchema } from "../storage/types";

export interface ClientAiHeaders {
  provider?: AiProviderChoice;
  apiKey?: string;
  model?: string;
}

export function readAiHeadersFromRequest(req: NextRequest): ClientAiHeaders {
  const rawProvider = req.headers.get("x-renewpilot-provider")?.trim();
  const parsedProvider = rawProvider
    ? AiProviderChoiceSchema.safeParse(rawProvider)
    : null;
  const apiKey = req.headers.get("x-renewpilot-api-key")?.trim();
  const model = req.headers.get("x-renewpilot-model")?.trim();

  return {
    provider: parsedProvider?.success ? parsedProvider.data : undefined,
    apiKey: apiKey ? apiKey.slice(0, 256) : undefined,
    model: model ? model.slice(0, 80) : undefined,
  };
}
