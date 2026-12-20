import { NextResponse } from "next/server";
import { z } from "zod";
import { hashGuestStatusToken } from "@/lib/reservations/request";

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

export async function POST(request: Request) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey =
    process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;

  if (!supabaseUrl || !supabaseKey || !siteUrl) {
    return NextResponse.json(
      { error: "Guest status is not available yet." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  let expectedOrigin: string;
  try {
    expectedOrigin = new URL(siteUrl).origin;
  } catch {
    return NextResponse.json(
      { error: "Guest status is not available yet." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (request.headers.get("origin") !== expectedOrigin) {
    return NextResponse.json(
      { error: "Request origin is not allowed." },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (!request.headers.get("content-type")?.includes("application/json")) {
    return NextResponse.json(
      { error: "Invalid request." },
      { status: 415, headers: { "Cache-Control": "no-store" } },
    );
  }

  let rawBody: string;
  try {
    rawBody = await request.text();
  } catch {
    return NextResponse.json(
      { error: "Invalid request." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }
  if (new TextEncoder().encode(rawBody).byteLength > 4096) {
    return NextResponse.json(
      { error: "Invalid request." },
      { status: 413, headers: { "Cache-Control": "no-store" } },
    );
  }

  let body: unknown;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return NextResponse.json(
      { error: "Invalid request." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const parsed = statusRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Enter a valid status link." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const tokenHash = hashGuestStatusToken(parsed.data.token);
  const url = new URL(`${supabaseUrl.replace(/\/$/, "")}/rest/v1/reservations`);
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

  try {
    const response = await fetch(url, {
      headers: getSupabaseHeaders(supabaseKey),
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });

    if (!response.ok) {
      return NextResponse.json(
        { error: "Guest status is temporarily unavailable." },
        { status: 503, headers: { "Cache-Control": "no-store" } },
      );
    }

    const rows = (await response.json()) as Array<{
      public_reference: string;
      status: string;
      check_in: string;
      check_out: string;
    }>;
    const reservation = rows[0];

    if (!reservation) {
      return NextResponse.json(
        { error: "This status link is invalid or has expired." },
        { status: 404, headers: { "Cache-Control": "no-store" } },
      );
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
    return NextResponse.json(
      { error: "Guest status is temporarily unavailable." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
