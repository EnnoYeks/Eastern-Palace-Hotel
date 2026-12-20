import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/staff/auth";
import { accessTokenFromRequest, tokenClaims } from "@/lib/staff/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireStaff(request, { allowAal1: true });
  if (!auth.staff) return auth.response;

  const token = accessTokenFromRequest(request);
  const claims = token ? tokenClaims(token) : null;
  if (!claims) {
    return NextResponse.json(
      { authenticated: false },
      {
        status: 401,
        headers: { "Cache-Control": "no-store" },
      },
    );
  }

  if (
    (auth.staff.role === "owner" || auth.staff.role === "manager") &&
    claims.aal !== "aal2"
  ) {
    const base = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
    const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!base || !anon || !token) {
      return NextResponse.json(
        { error: "Two-factor status is unavailable." },
        { status: 503 },
      );
    }
    try {
      const factorsResponse = await fetch(base + "/auth/v1/factors", {
        headers: { apikey: anon, Authorization: "Bearer " + token },
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      });
      if (!factorsResponse.ok) {
        return NextResponse.json(
          { error: "Two-factor status is unavailable." },
          { status: 503 },
        );
      }
      const factors = (await factorsResponse.json()) as {
        totp?: Array<{ id: string; status: string }>;
      };
      const verified = (factors.totp || []).some(
        (factor) => factor.status === "verified",
      );
      return NextResponse.json(
        {
          authenticated: false,
          nextStep: verified ? "mfa" : "enroll",
          role: auth.staff.role,
        },
        { headers: { "Cache-Control": "no-store" } },
      );
    } catch {
      return NextResponse.json(
        { error: "Two-factor status is temporarily unavailable." },
        { status: 503 },
      );
    }
  }

  return NextResponse.json(
    { authenticated: true, role: auth.staff.role },
    { headers: { "Cache-Control": "no-store" } },
  );
}
