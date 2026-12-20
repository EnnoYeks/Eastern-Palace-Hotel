import { createHash, createHmac } from "node:crypto";
import { NextResponse } from "next/server";
import {
  createGuestStatusToken,
  createPublicReference,
  createRequestFingerprint,
  guestReservationRequestSchema,
  hashGuestStatusToken,
} from "@/lib/reservations/request";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function jsonError(message: string, status: number, retryAfter?: number) {
  const headers = new Headers({ "Cache-Control": "no-store" });
  if (retryAfter) headers.set("Retry-After", String(retryAfter));
  return NextResponse.json({ error: message }, { status, headers });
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

function getSupabaseHeaders(key: string): Record<string, string> {
  const headers: Record<string, string> = { apikey: key };
  // New sb_secret_* keys are not JWTs. Supabase requires them on apikey only.
  if (!key.startsWith("sb_secret_")) {
    headers.Authorization = `Bearer ${key}`;
  }
  return headers;
}

async function verifyTurnstile(
  token: string,
  secret: string,
  ip: string,
  expectedHost: string,
) {
  const body = new URLSearchParams({ secret, response: token });
  if (ip !== "unknown") body.set("remoteip", ip);

  const response = await fetch(
    "https://challenges.cloudflare.com/turnstile/v0/siteverify",
    {
      method: "POST",
      body,
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    },
  );

  if (!response.ok) return false;

  const result = (await response.json()) as {
    success?: boolean;
    hostname?: string;
  };

  return result.success === true && result.hostname === expectedHost;
}

export async function POST(request: Request) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey =
    process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;
  const propertyId = process.env.RESERVATION_PROPERTY_ID;
  const turnstileSecret = process.env.TURNSTILE_SECRET_KEY;
  const requestSecret = process.env.GUEST_REQUEST_SECRET;
  const privacyNoticeApproved =
    process.env.GUEST_PRIVACY_NOTICE_APPROVED === "true";

  if (
    !supabaseUrl ||
    !supabaseKey ||
    !siteUrl ||
    !propertyId ||
    !turnstileSecret ||
    !requestSecret ||
    requestSecret.length < 32 ||
    !privacyNoticeApproved
  ) {
    return jsonError("Reservation requests are not configured yet.", 503);
  }

  if (!request.headers.get("content-type")?.includes("application/json")) {
    return jsonError("Content-Type must be application/json.", 415);
  }

  const contentLength = Number(request.headers.get("content-length") || 0);
  if (contentLength > 16_384) {
    return jsonError("Request body is too large.", 413);
  }

  let expectedOrigin: string;
  let siteHost: string;
  try {
    expectedOrigin = new URL(siteUrl).origin;
    siteHost = new URL(siteUrl).hostname;
  } catch {
    return jsonError("Reservation requests are not configured yet.", 503);
  }

  if (request.headers.get("origin") !== expectedOrigin) {
    return jsonError("Request origin is not allowed.", 403);
  }

  const idempotencyKey = request.headers.get("idempotency-key") || "";
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      idempotencyKey,
    )
  ) {
    return jsonError("A valid idempotency key is required.", 400);
  }

  let rawBody: string;
  try {
    rawBody = await request.text();
  } catch {
    return jsonError("Request body must be valid JSON.", 400);
  }
  if (new TextEncoder().encode(rawBody).byteLength > 16_384) {
    return jsonError("Request body is too large.", 413);
  }

  let input: unknown;
  try {
    input = JSON.parse(rawBody);
  } catch {
    return jsonError("Request body must be valid JSON.", 400);
  }

  const parsed = guestReservationRequestSchema.safeParse(input);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Check the request details and try again.",
        fields: parsed.error.flatten().fieldErrors,
      },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const ipAddress = getClientIp(request);

  try {
    const verified = await verifyTurnstile(
      parsed.data.turnstileToken,
      turnstileSecret,
      ipAddress,
      siteHost,
    );
    if (!verified) {
      return jsonError("Security verification failed. Please try again.", 400);
    }
  } catch {
    return jsonError("Security verification is temporarily unavailable.", 503);
  }

  const token = createGuestStatusToken(
    propertyId,
    idempotencyKey,
    requestSecret,
  );
  const idempotencyHashHex = createHash("sha256")
    .update(idempotencyKey)
    .digest("hex");
  const requestHash = createHmac("sha256", requestSecret)
    .update(JSON.stringify({ ...parsed.data, turnstileToken: undefined }))
    .digest("hex");

  const rpcPayload = {
    p_property_id: propertyId,
    p_room_type_id: parsed.data.roomTypeId,
    p_full_name: parsed.data.fullName,
    p_email: parsed.data.email || null,
    p_phone_e164: parsed.data.phoneE164 || null,
    p_check_in: parsed.data.checkIn,
    p_check_out: parsed.data.checkOut,
    p_adults: parsed.data.adults,
    p_children: parsed.data.children,
    p_guest_message: parsed.data.message || null,
    p_public_reference: createPublicReference(),
    p_idempotency_hash: idempotencyHashHex,
    p_request_hash: requestHash,
    p_idempotency_expires_at: new Date(
      Date.now() + 24 * 60 * 60 * 1000,
    ).toISOString(),
    p_guest_status_token_hash: hashGuestStatusToken(token),
    p_ip_hash: createRequestFingerprint(ipAddress, requestSecret),
  };

  try {
    const rpcResponse = await fetch(
      `${supabaseUrl.replace(/\/$/, "")}/rest/v1/rpc/create_guest_reservation_request`,
      {
        method: "POST",
        headers: {
          ...getSupabaseHeaders(supabaseKey),
          "Content-Type": "application/json",
        },
        body: JSON.stringify(rpcPayload),
        cache: "no-store",
        signal: AbortSignal.timeout(10_000),
      },
    );

    if (!rpcResponse.ok) {
      return jsonError(
        "The request could not be saved. Please try again later.",
        503,
      );
    }

    const result = (await rpcResponse.json()) as {
      error?: string;
      reference?: string;
      status?: string;
      checkIn?: string;
      checkOut?: string;
      quoteStatus?: string;
    };

    if (result.error === "invalid_request") {
      return jsonError("Check the request details and try again.", 400);
    }
    if (result.error === "rate_limited") {
      return jsonError(
        "Too many requests. Please wait before trying again.",
        429,
        900,
      );
    }
    if (result.error === "room_type_unavailable") {
      return jsonError(
        "That room category is not currently accepting requests.",
        409,
      );
    }
    if (result.error === "inventory_blocking_not_supported") {
      return jsonError(
        "Online requests are temporarily unavailable. Please contact the hotel.",
        503,
      );
    }
    if (result.error === "idempotency_key_reused") {
      return jsonError(
        "This idempotency key was already used for different request details.",
        409,
      );
    }
    if (result.error === "request_in_progress") {
      return jsonError(
        "Your request is still being processed. Retry with the same key.",
        409,
      );
    }
    if (result.error || !result.reference) {
      return jsonError(
        "The request could not be saved. Please try again later.",
        503,
      );
    }

    return NextResponse.json(
      {
        reference: result.reference,
        status: result.status,
        checkIn: result.checkIn,
        checkOut: result.checkOut,
        quoteStatus: result.quoteStatus,
        guestStatusPath: `/status#token=${encodeURIComponent(token)}`,
        message:
          "Request received. The hotel must review and confirm it; this is not a booking confirmation.",
      },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return jsonError(
      "The request could not be saved. Please try again later.",
      503,
    );
  }
}
