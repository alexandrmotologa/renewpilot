import { NextResponse } from "next/server";
import { isServerAiConfigured } from "@/lib/ai/client";
import { isSupabaseConfigured } from "@/lib/storage/supabase-server";

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: "renewpilot",
    storageMode: isSupabaseConfigured() ? "supabase" : "local",
    aiConfigured: isServerAiConfigured(),
  });
}
