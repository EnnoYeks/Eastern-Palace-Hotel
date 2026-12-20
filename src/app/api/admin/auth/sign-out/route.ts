import { NextResponse } from "next/server";
import { hasSameOrigin } from "@/lib/staff/auth";
import {
  accessTokenFromRequest,
  clearSessionCookies,
} from "@/lib/staff/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!hasSameOrigin(request)) {
    return NextResponse.json(
      { error: "Request origin is not allowed." },
      { status: 403 },
    );
  }
  const token = accessTokenFromRequest(request);
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (token && base && anon) {
    try {
      await fetch(base + "/auth/v1/logout", {
        method: "POST",
        headers: { apikey: anon, Authorization: "Bearer " + token },
        cache: "no-store",
        signal: AbortSignal.timeout(5000),
      });
    } catch {
      // Local cookies are still cleared if the remote logout is unavailable.
    }
  }
  return clearSessionCookies(
    NextResponse.json(
      { ok: true },
      { headers: { "Cache-Control": "no-store" } },
    ),
  );
}
