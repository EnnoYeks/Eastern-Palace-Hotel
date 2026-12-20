import { NextResponse } from "next/server";
import { z } from "zod";
import { hasSameOrigin, requireStaff } from "@/lib/staff/auth";
import {
  accessTokenFromRequest,
  readCookie,
  setSessionCookies,
  tokenClaims,
} from "@/lib/staff/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({
  factorId: z.string().uuid(),
  challengeId: z.string().uuid(),
  code: z.string().regex(/^[0-9]{6,8}$/),
});

export async function POST(request: Request) {
  if (!hasSameOrigin(request)) {
    return NextResponse.json(
      { error: "Request origin is not allowed." },
      { status: 403 },
    );
  }
  const auth = await requireStaff(request, { allowAal1: true });
  if (!auth.staff) return auth.response;
  if (auth.staff.role !== "owner" && auth.staff.role !== "manager") {
    return NextResponse.json(
      { error: "Two-factor verification is not required." },
      { status: 403 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Enter the code from your authenticator." },
      { status: 400 },
    );
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Enter a valid verification code." },
      { status: 400 },
    );
  }

  const token = accessTokenFromRequest(request);
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!token || !base || !anon) {
    return NextResponse.json(
      { error: "Authentication is not configured." },
      { status: 503 },
    );
  }

  try {
    const response = await fetch(
      base +
        "/auth/v1/factors/" +
        encodeURIComponent(parsed.data.factorId) +
        "/verify",
      {
        method: "POST",
        headers: {
          apikey: anon,
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          challenge_id: parsed.data.challengeId,
          code: parsed.data.code,
        }),
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      },
    );
    const result = (await response.json()) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
    };
    if (!response.ok) {
      return NextResponse.json(
        { error: "That code could not be verified. Check it and try again." },
        { status: 400 },
      );
    }

    let access = result.access_token;
    let refresh = result.refresh_token;
    let expiresIn = result.expires_in || 3600;

    if (!access || !refresh) {
      const currentRefresh = readCookie(request, "eph_staff_refresh");
      if (!currentRefresh) {
        return NextResponse.json(
          { error: "Your session expired. Sign in again." },
          { status: 401 },
        );
      }
      const refreshed = await fetch(
        base + "/auth/v1/token?grant_type=refresh_token",
        {
          method: "POST",
          headers: { apikey: anon, "Content-Type": "application/json" },
          body: JSON.stringify({ refresh_token: currentRefresh }),
          cache: "no-store",
          signal: AbortSignal.timeout(8000),
        },
      );
      const refreshedData = (await refreshed.json()) as {
        access_token?: string;
        refresh_token?: string;
        expires_in?: number;
      };
      access = refreshedData.access_token;
      refresh = refreshedData.refresh_token;
      expiresIn = refreshedData.expires_in || 3600;
    }

    if (!access || !refresh) {
      return NextResponse.json(
        { error: "The verified session could not be renewed." },
        { status: 503 },
      );
    }
    const verifiedClaims = tokenClaims(access);
    if (
      !verifiedClaims ||
      verifiedClaims.sub !== auth.staff.userId ||
      verifiedClaims.aal !== "aal2" ||
      verifiedClaims.exp * 1000 <= Date.now()
    ) {
      return NextResponse.json(
        {
          error:
            "Two-factor verification did not produce a fully verified session. Sign in again.",
        },
        { status: 403, headers: { "Cache-Control": "no-store" } },
      );
    }

    const output = NextResponse.json(
      { ok: true },
      { headers: { "Cache-Control": "no-store" } },
    );
    return setSessionCookies(output, access, refresh, expiresIn);
  } catch {
    return NextResponse.json(
      { error: "Verification is temporarily unavailable." },
      { status: 503 },
    );
  }
}
