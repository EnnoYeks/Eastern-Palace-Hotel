import { NextResponse } from "next/server";
import { hasSameOrigin } from "@/lib/staff/auth";
import {
  readCookie,
  REFRESH_COOKIE,
  setSessionCookies,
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
  const refreshToken = readCookie(request, REFRESH_COOKIE);
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!refreshToken || !base || !anon) {
    return NextResponse.json(
      { error: "Sign in again to continue." },
      { status: 401 },
    );
  }

  try {
    const response = await fetch(
      base + "/auth/v1/token?grant_type=refresh_token",
      {
        method: "POST",
        headers: { apikey: anon, "Content-Type": "application/json" },
        body: JSON.stringify({ refresh_token: refreshToken }),
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      },
    );
    if (!response.ok) {
      return NextResponse.json(
        { error: "Your session has expired. Sign in again." },
        { status: 401 },
      );
    }
    const session = (await response.json()) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
    };
    if (!session.access_token || !session.refresh_token) {
      return NextResponse.json(
        { error: "Your session could not be renewed." },
        { status: 503 },
      );
    }
    return setSessionCookies(
      NextResponse.json(
        { ok: true },
        { headers: { "Cache-Control": "no-store" } },
      ),
      session.access_token,
      session.refresh_token,
      session.expires_in || 3600,
    );
  } catch {
    return NextResponse.json(
      { error: "Session renewal is temporarily unavailable." },
      { status: 503 },
    );
  }
}
