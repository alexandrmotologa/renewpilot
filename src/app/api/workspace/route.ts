import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  isSupabaseConfigured,
  loadWorkspaceFromSupabase,
  mutateWorkspaceInSupabase,
  sanitizeWorkspaceId,
} from "@/lib/storage/supabase-server";
import {
  AccountContractSchema,
  OutboxMessageSchema,
  RevOpsPolicySchema,
  SubmitOfferPayloadSchema,
} from "@/lib/storage/types";

const WorkspaceMutationSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("submit_offer"),
    payload: SubmitOfferPayloadSchema,
  }),
  z.object({
    type: z.literal("decide_offer"),
    offerId: z.string().min(1).max(64),
    decision: z.enum(["approve", "counter_offer", "mark_renewed", "reject"]),
    decidedBy: z.string().max(120).optional(),
    counterCommercialDiscountPercent: z.number().min(0).max(50).optional(),
    note: z.string().max(600).optional(),
  }),
  z.object({
    type: z.literal("update_policy"),
    policy: RevOpsPolicySchema,
  }),
  z.object({
    type: z.literal("add_account"),
    account: AccountContractSchema.omit({ id: true }),
  }),
  z.object({
    type: z.literal("update_outbox_status"),
    outboxId: z.string().min(1).max(64),
    deliveryStatus: OutboxMessageSchema.shape.deliveryStatus,
  }),
  z.object({
    type: z.literal("reset_workspace"),
  }),
]);

export async function GET(req: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({
      storageMode: "local",
      state: null,
    });
  }

  try {
    const rawWs =
      req.headers.get("x-renewpilot-workspace") ??
      req.nextUrl.searchParams.get("workspaceId");
    const workspaceId = sanitizeWorkspaceId(rawWs);
    const state = await loadWorkspaceFromSupabase(workspaceId);
    return NextResponse.json({
      storageMode: "supabase",
      workspaceId,
      state,
    });
  } catch (err) {
    return NextResponse.json(
      {
        storageMode: "local",
        error: err instanceof Error ? err.message : "Failed to load workspace.",
      },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({
      storageMode: "local",
      state: null,
    });
  }

  try {
    const body = await req.json();
    const rawWs =
      req.headers.get("x-renewpilot-workspace") ??
      (typeof body?.workspaceId === "string" ? body.workspaceId : null);
    const workspaceId = sanitizeWorkspaceId(rawWs);

    const parsed = WorkspaceMutationSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Invalid workspace mutation payload.",
          details: parsed.error.flatten(),
        },
        { status: 400 }
      );
    }

    const result = await mutateWorkspaceInSupabase(workspaceId, parsed.data);
    return NextResponse.json({
      storageMode: "supabase",
      workspaceId,
      ...result,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Workspace mutation failed.",
      },
      { status: 400 }
    );
  }
}
