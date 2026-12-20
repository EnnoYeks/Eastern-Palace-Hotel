import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { getServerEnv } from "@/lib/env";
import { createPostgrestNotificationStore } from "@/lib/notifications/postgrest-store";
import { dispatchNotificationBatch } from "@/lib/notifications/worker";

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

  const serviceKey =
    env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY;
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

    // Provider adapters are intentionally empty until the hotel approves
    // provider accounts, credentials, consent rules and message templates.
    // The dispatch engine returns before claiming rows when no adapter exists.
    const summary = await dispatchNotificationBatch({
      store,
      adapters: {},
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
