import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { draftQbrWithAi } from "@/lib/ai/client";
import { getClientIpFromRequest, hashClientIp } from "@/lib/ai/rate-limit";
import { readAiHeadersFromRequest } from "@/lib/ai/request-config";
import {
  AccountContractSchema,
  DEFAULT_REVOPS_POLICY,
  RevOpsPolicySchema,
} from "@/lib/storage/types";

const DraftQbrRequestSchema = z.object({
  account: AccountContractSchema,
  activeSeats: z.number().int().min(0).max(150_000),
  contractedSeats: z.number().int().min(0).max(100_000),
  usageTrendDelta: z.number().min(-1).max(5),
  unresolvedP1Tickets: z.number().int().min(0).max(500),
  measuredUptimePercent: z.number().min(0).max(100),
  commercialDiscountPercent: z.number().min(0).max(30),
  notes: z.string().max(20_000).default(""),
  policy: RevOpsPolicySchema.optional(),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = DraftQbrRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Invalid QBR synthesis request payload.",
          details: parsed.error.flatten(),
        },
        { status: 400 }
      );
    }

    const aiHeaders = readAiHeadersFromRequest(req);
    const clientIpHash = hashClientIp(getClientIpFromRequest(req));

    const result = await draftQbrWithAi(
      {
        account: parsed.data.account,
        activeSeats: parsed.data.activeSeats,
        contractedSeats: parsed.data.contractedSeats,
        usageTrendDelta: parsed.data.usageTrendDelta,
        unresolvedP1Tickets: parsed.data.unresolvedP1Tickets,
        measuredUptimePercent: parsed.data.measuredUptimePercent,
        commercialDiscountPercent: parsed.data.commercialDiscountPercent,
        notes: parsed.data.notes,
        policy: parsed.data.policy ?? DEFAULT_REVOPS_POLICY,
      },
      {
        provider: aiHeaders.provider,
        apiKey: aiHeaders.apiKey,
        model: aiHeaders.model,
        clientIpHash,
      }
    );

    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Failed to synthesize QBR brief.",
      },
      { status: 400 }
    );
  }
}
