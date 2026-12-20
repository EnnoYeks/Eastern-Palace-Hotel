import { NextResponse } from "next/server";
import { z } from "zod";
import {
  createRequestFingerprint,
  hashGuestStatusToken,
} from "@/lib/reservations/request";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const statusRequestSchema = z.object({
  token: z
    .string()
    .min(32)
    .max(128)
    .regex(/^[A-Za-z0-9_-]+$/),
});

function getSupabaseHeaders(key: string): Record<string, string> {
  const headers: Record<string, string> = { apikey: key };
  if (!key.startsWith("sb_secret_")) {
    headers.Authorization = `Bearer ${key}`;
  }
  return headers;
}

function getClientIp(request: Request): string {
  const headers = request.headers;
  return (
    headers.get("cf-connecting-ip")?.slice(0, 128) ||
    headers.get("x-forwarded-for")?.split(",")[0]?.trim().slice(0, 128) ||
    headers.get("x-real-ip")?.slice(0, 128) ||
    "unknown"
  );
}

function jsonError(message: string, status: number, retryAfter?: number) {
  const headers = new Headers({ "Cache-Control": "no-store" });
  if (retryAfter) headers.set("Retry-After", String(retryAfter));
  return NextResponse.json({ error: message }, { status, headers });
}

export async function POST(request: Request) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey =
    process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;
  const propertyId = process.env.RESERVATION_PROPERTY_ID;
  const requestSecret = process.env.GUEST_REQUEST_SECRET;

  if (
    !supabaseUrl ||
    !supabaseKey ||
    !siteUrl ||
    !propertyId ||
    !requestSecret ||
    requestSecret.length < 32
  ) {
    return jsonError("Guest status is not available yet.", 503);
  }

  let expectedOrigin: string;
  try {
    expectedOrigin = new URL(siteUrl).origin;
  } catch {
    return jsonError("Guest status is not available yet.", 503);
  }

  if (request.headers.get("origin") !== expectedOrigin) {
    return jsonError("Request origin is not allowed.", 403);
  }

  if (!request.headers.get("content-type")?.includes("application/json")) {
    return jsonError("Invalid request.", 415);
  }

  let rawBody: string;
  try {
    rawBody = await request.text();
  } catch {
    return jsonError("Invalid request.", 400);
  }
  if (new TextEncoder().encode(rawBody).byteLength > 4096) {
    return jsonError("Invalid request.", 413);
  }

  let body: unknown;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return jsonError("Invalid request.", 400);
  }

  const parsed = statusRequestSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError("Enter a valid status link.", 400);
  }

  const headers = getSupabaseHeaders(supabaseKey);
  const ipHash = createRequestFingerprint(getClientIp(request), requestSecret);

  try {
    const rateResponse = await fetch(
      `${supabaseUrl.replace(/\/$/, "")}/rest/v1/rpc/consume_guest_status_rate_limit`,
      {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({
          p_property_id: propertyId,
          p_ip_hash: ipHash,
        }),
        cache: "no-store",
        signal: AbortSignal.timeout(8_000),
      },
    );

    if (!rateResponse.ok) {
      return jsonError("Guest status is temporarily unavailable.", 503);
    }

    const allowed = (await rateResponse.json()) as boolean;
    if (allowed !== true) {
      return jsonError(
        "Too many status checks. Please wait before trying again.",
        429,
        900,
      );
    }

    const tokenHash = hashGuestStatusToken(parsed.data.token);
    const url = new URL(
      `${supabaseUrl.replace(/\/$/, "")}/rest/v1/reservations`,
    );
    url.searchParams.set(
      "select",
      "public_reference,status,check_in,check_out,guest_status_token_expires_at",
    );
    url.searchParams.set("guest_status_token_hash", `eq.${tokenHash}`);
    url.searchParams.set(
      "guest_status_token_expires_at",
      `gt.${new Date().toISOString()}`,
    );
    url.searchParams.set("limit", "1");

    const response = await fetch(url, {
      headers,
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });

    if (!response.ok) {
      return jsonError("Guest status is temporarily unavailable.", 503);
    }

    const rows = (await response.json()) as Array<{
      public_reference: string;
      status: string;
      check_in: string;
      check_out: string;
    }>;
    const reservation = rows[0];

    if (!reservation) {
      return jsonError("This status link is invalid or has expired.", 404);
    }

    return NextResponse.json(
      {
        reference: reservation.public_reference,
        status: reservation.status,
        checkIn: reservation.check_in,
        checkOut: reservation.check_out,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return jsonError("Guest status is temporarily unavailable.", 503);
  }
}
