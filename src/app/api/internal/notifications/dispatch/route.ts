import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { getServerEnv } from "@/lib/env";
import { createPostgrestNotificationStore } from "@/lib/notifications/postgrest-store";
import { dispatchNotificationBatch } from "@/lib/notifications/worker";
import { createWhatsAppNotificationAdapter } from "@/lib/notifications/whatsapp-adapter";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

function authorized(request: Request, secret: string): boolean {
  const header = request.headers.get("authorization") ?? "";
  const supplied = header.startsWith("Bearer ") ? header.slice(7) : "";
  const expectedBytes = Buffer.from(secret);
  const suppliedBytes = Buffer.from(supplied);
  return (
    suppliedBytes.length === expectedBytes.length &&
    timingSafeEqual(suppliedBytes, expectedBytes)
  );
}

export async function POST(request: Request) {
  const env = getServerEnv();

  if (env.NOTIFICATION_WORKER_ENABLED !== "true") {
    return NextResponse.json(
      { error: "Notification dispatch is disabled." },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (!env.NOTIFICATION_WORKER_SECRET) {
    return NextResponse.json(
      { error: "Notification dispatch is not configured." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (!authorized(request, env.NOTIFICATION_WORKER_SECRET)) {
    return NextResponse.json(
      { error: "Unauthorized." },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  const serviceKey = env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY;
  if (!env.NEXT_PUBLIC_SUPABASE_URL || !serviceKey) {
    return NextResponse.json(
      { error: "Notification dispatch is not configured." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const store = createPostgrestNotificationStore({
      supabaseUrl: env.NEXT_PUBLIC_SUPABASE_URL,
      serviceKey,
    });

    // The deployment kill switch and approved notice gate adapter creation.
    // The adapter independently checks the property owner-control before
    // registration and before each send, then verifies consent and templates.
    const whatsappAdapter =
      env.WHATSAPP_OUTBOUND_ENABLED === "true" &&
      env.WHATSAPP_CONSENT_NOTICE_APPROVED === "true" &&
      env.WHATSAPP_CONSENT_NOTICE_VERSION &&
      (env.WHATSAPP_CONSENT_NOTICE_TEXT?.trim().length ?? 0) >= 20 &&
      (env.WHATSAPP_CONSENT_NOTICE_TEXT?.trim().length ?? 0) <= 2000 &&
      env.RESERVATION_PROPERTY_ID &&
      env.NEXT_PUBLIC_SUPABASE_URL
        ? await createWhatsAppNotificationAdapter({
            supabaseUrl: env.NEXT_PUBLIC_SUPABASE_URL,
            serviceKey,
            propertyId: env.RESERVATION_PROPERTY_ID,
            apiVersion: env.WHATSAPP_API_VERSION || "",
            consentNoticeApproved: true,
            consentNoticeVersion: env.WHATSAPP_CONSENT_NOTICE_VERSION,
          })
        : null;

    const summary = await dispatchNotificationBatch({
      store,
      adapters: whatsappAdapter ? { whatsapp: whatsappAdapter } : {},
      limit: 20,
    });

    return NextResponse.json(
      { status: "idle", summary },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json(
      { error: "Notification dispatch is temporarily unavailable." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
