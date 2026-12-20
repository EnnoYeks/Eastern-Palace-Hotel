import { NextResponse } from "next/server";
import { z } from "zod";
import { hasSameOrigin } from "@/lib/staff/auth";
import { setSessionCookies, tokenClaims } from "@/lib/staff/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(256),
});

function serviceHeaders(key: string): Record<string, string> {
  const headers: Record<string, string> = { apikey: key };
  if (!key.startsWith("sb_secret_")) headers.Authorization = "Bearer " + key;
  return headers;
}

function fail(message: string, status: number) {
  return NextResponse.json(
    { error: message },
    {
      status,
      headers: { "Cache-Control": "no-store" },
    },
  );
}

export async function POST(request: Request) {
  if (!hasSameOrigin(request))
    return fail("Request origin is not allowed.", 403);
  if (!request.headers.get("content-type")?.includes("application/json")) {
    return fail("Content-Type must be application/json.", 415);
  }

  let input: unknown;
  try {
    const raw = await request.text();
    if (new TextEncoder().encode(raw).byteLength > 2048)
      return fail("Request is too large.", 413);
    input = JSON.parse(raw);
  } catch {
    return fail("Enter your staff email and password.", 400);
  }
  const parsed = schema.safeParse(input);
  if (!parsed.success) return fail("Enter a valid email and password.", 400);

  const base = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const service =
    process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  const propertyId = process.env.RESERVATION_PROPERTY_ID;
  if (!base || !anon || !service || !propertyId) {
    return fail("Staff sign-in is not configured yet.", 503);
  }

  try {
    const authResponse = await fetch(
      base + "/auth/v1/token?grant_type=password",
      {
        method: "POST",
        headers: { apikey: anon, "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      },
    );
    if (!authResponse.ok) return fail("Email or password is incorrect.", 401);

    const session = (await authResponse.json()) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
      user?: { id?: string };
    };
    if (!session.access_token || !session.refresh_token || !session.user?.id) {
      return fail("The sign-in service returned an incomplete session.", 503);
    }

    const claims = tokenClaims(session.access_token);
    if (
      !claims ||
      claims.sub !== session.user.id ||
      claims.exp * 1000 <= Date.now()
    ) {
      return fail("The sign-in session could not be verified.", 401);
    }

    const userResponse = await fetch(base + "/auth/v1/user", {
      headers: {
        apikey: anon,
        Authorization: "Bearer " + session.access_token,
      },
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!userResponse.ok)
      return fail("Your staff identity could not be verified.", 401);

    const roleUrl = new URL(base + "/rest/v1/staff_roles");
    roleUrl.search = new URLSearchParams({
      select: "role",
      property_id: "eq." + propertyId,
      user_id: "eq." + session.user.id,
      limit: "1",
    }).toString();
    const roleResponse = await fetch(roleUrl, {
      headers: serviceHeaders(service),
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!roleResponse.ok)
      return fail("Staff permissions could not be checked.", 503);
    const rows = (await roleResponse.json()) as Array<{ role?: string }>;
    const role = rows[0]?.role;
    if (role !== "owner" && role !== "manager" && role !== "reception") {
      return fail("This account does not have staff access.", 403);
    }

    let nextStep: "inbox" | "mfa" | "enroll" = "inbox";
    if (role === "owner" || role === "manager") {
      const factorsResponse = await fetch(base + "/auth/v1/factors", {
        headers: {
          apikey: anon,
          Authorization: "Bearer " + session.access_token,
        },
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      });
      if (!factorsResponse.ok)
        return fail("Two-factor status could not be checked.", 503);
      const factors = (await factorsResponse.json()) as {
        totp?: Array<{ id: string; status: string }>;
      };
      const verified = (factors.totp || []).find(
        (factor) => factor.status === "verified",
      );
      nextStep = verified ? "mfa" : "enroll";
    }

    const response = NextResponse.json(
      { ok: true, role, nextStep },
      { headers: { "Cache-Control": "no-store" } },
    );
    return setSessionCookies(
      response,
      session.access_token,
      session.refresh_token,
      session.expires_in || 3600,
    );
  } catch {
    return fail("Staff sign-in is temporarily unavailable.", 503);
  }
}
