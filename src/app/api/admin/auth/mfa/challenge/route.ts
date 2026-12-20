import { NextResponse } from "next/server";
import { z } from "zod";
import { hasSameOrigin, requireStaff } from "@/lib/staff/auth";
import { accessTokenFromRequest } from "@/lib/staff/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({ factorId: z.string().uuid().optional() });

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

  let body: unknown = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid challenge request." },
      { status: 400 },
    );
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid authenticator factor." },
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
    const factorsResponse = await fetch(base + "/auth/v1/factors", {
      headers: { apikey: anon, Authorization: "Bearer " + token },
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!factorsResponse.ok) {
      return NextResponse.json(
        { error: "Authenticator could not be checked." },
        { status: 503 },
      );
    }
    const factors = (await factorsResponse.json()) as {
      totp?: Array<{ id: string; status: string }>;
    };
    const available = factors.totp || [];
    const factor = parsed.data.factorId
      ? available.find(
          (item) =>
            item.id === parsed.data.factorId && item.status === "unverified",
        )
      : available.find((item) => item.status === "verified") ||
        [...available].reverse().find((item) => item.status === "unverified");
    if (!factor) {
      return NextResponse.json(
        {
          error: "The authenticator factor is unavailable. Start setup again.",
        },
        { status: 409 },
      );
    }

    const challengeResponse = await fetch(
      base + "/auth/v1/factors/" + encodeURIComponent(factor.id) + "/challenge",
      {
        method: "POST",
        headers: { apikey: anon, Authorization: "Bearer " + token },
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      },
    );
    const challenge = (await challengeResponse.json()) as { id?: string };
    if (!challengeResponse.ok || !challenge.id) {
      return NextResponse.json(
        { error: "A verification challenge could not be created." },
        { status: 503 },
      );
    }
    return NextResponse.json(
      { factorId: factor.id, challengeId: challenge.id },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json(
      { error: "Two-factor verification is temporarily unavailable." },
      { status: 503 },
    );
  }
}
