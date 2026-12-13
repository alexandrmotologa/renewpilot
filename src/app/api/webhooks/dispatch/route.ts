import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  consumeScopedRateLimit,
  getClientIpFromRequest,
  hashClientIp,
} from "@/lib/ai/rate-limit";
import { resolveAndValidatePublicWebhookUrl } from "@/lib/utils/security";

const DispatchSchema = z.object({
  webhookUrl: z.string().max(1000).optional(),
  event: z.string().min(1).max(80),
  payload: z.record(z.unknown()),
});

export async function POST(req: NextRequest) {
  try {
    const ipHash = hashClientIp(getClientIpFromRequest(req));
    const rate = await consumeScopedRateLimit({
      key: `webhook:${ipHash}`,
      burstMax: 20,
      dailyMax: 100,
    });
    if (!rate.allowed) {
      return NextResponse.json(
        {
          ok: false,
          error: "Webhook dispatch rate limit exceeded.",
          resetSeconds: rate.resetSeconds,
        },
        { status: 429 }
      );
    }

    const body = await req.json();
    const parsed = DispatchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: "Invalid webhook dispatch payload." },
        { status: 400 }
      );
    }

    const targetUrl =
      parsed.data.webhookUrl?.trim() ||
      process.env.RENEWPILOT_OUTBOX_WEBHOOK_URL?.trim() ||
      "";

    if (!targetUrl) {
      return NextResponse.json({
        ok: true,
        simulated: true,
      });
    }

    const urlCheck = await resolveAndValidatePublicWebhookUrl(targetUrl);
    if (!urlCheck.ok) {
      return NextResponse.json(
        { ok: false, error: urlCheck.reason },
        { status: 400 }
      );
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const res = await fetch(urlCheck.url.toString(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        redirect: "manual",
        body: JSON.stringify({
          source: "renewpilot",
          event: parsed.data.event,
          ...parsed.data.payload,
        }),
        signal: controller.signal,
      });

      if (res.status >= 300 && res.status < 400) {
        return NextResponse.json(
          {
            ok: false,
            error: "Webhook HTTP redirects are blocked for security.",
            statusCode: res.status,
          },
          { status: 400 }
        );
      }

      if (!res.ok) {
        return NextResponse.json(
          {
            ok: false,
            error: `Webhook endpoint returned HTTP ${res.status}.`,
            statusCode: res.status,
          },
          { status: 502 }
        );
      }

      return NextResponse.json({
        ok: true,
        simulated: false,
        statusCode: res.status,
      });
    } finally {
      clearTimeout(timer);
    }
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Webhook dispatch failed.",
      },
      { status: 502 }
    );
  }
}
