import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { getServerEnv } from "@/lib/env";
import { createGoogleCalendarProvider } from "@/lib/calendar/google-provider";
import { createPostgrestCalendarSyncStore } from "@/lib/calendar/postgrest-store";
import { dispatchCalendarSyncBatch } from "@/lib/calendar/sync-worker";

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

function unavailable(message: string, status: number) {
  return NextResponse.json(
    { error: message },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: Request) {
  const env = getServerEnv();

  if (env.CALENDAR_SYNC_WORKER_ENABLED !== "true") {
    return unavailable("Calendar sync is disabled.", 404);
  }

  if (!env.CALENDAR_SYNC_WORKER_SECRET) {
    return unavailable("Calendar sync is not configured.", 503);
  }

  if (!authorized(request, env.CALENDAR_SYNC_WORKER_SECRET)) {
    return unavailable("Unauthorized.", 401);
  }

  const serviceKey = env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY;
  if (
    !env.NEXT_PUBLIC_SUPABASE_URL ||
    !serviceKey ||
    !env.GOOGLE_CALENDAR_CLIENT_ID ||
    !env.GOOGLE_CALENDAR_CLIENT_SECRET ||
    !env.INTEGRATION_ENCRYPTION_KEY
  ) {
    return unavailable("Calendar sync is not configured.", 503);
  }

  try {
    const store = createPostgrestCalendarSyncStore({
      supabaseUrl: env.NEXT_PUBLIC_SUPABASE_URL,
      serviceKey,
    });
    const provider = createGoogleCalendarProvider({
      clientId: env.GOOGLE_CALENDAR_CLIENT_ID,
      clientSecret: env.GOOGLE_CALENDAR_CLIENT_SECRET,
    });
    const summary = await dispatchCalendarSyncBatch({
      store,
      provider,
      limit: 10,
    });

    return NextResponse.json(
      { status: "completed", summary },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return unavailable("Calendar sync is temporarily unavailable.", 503);
  }
}
