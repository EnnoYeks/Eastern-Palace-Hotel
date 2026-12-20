import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/staff/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const statuses = [
  "pending",
  "confirmed",
  "not_available",
  "cancelled",
  "expired",
  "completed",
] as const;

function serviceHeaders(key: string): Record<string, string> {
  const headers: Record<string, string> = { apikey: key };
  if (!key.startsWith("sb_secret_")) {
    headers.Authorization = `Bearer ${key}`;
  }
  return headers;
}

export async function GET(request: Request) {
  const auth = await requireStaff(request);
  if (!auth.staff) return auth.response;

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey =
    process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey) {
    return NextResponse.json(
      { error: "Staff inbox is not configured." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  const params = new URL(request.url).searchParams;
  const status = params.get("status") || "pending";
  if (
    status !== "all" &&
    !statuses.includes(status as (typeof statuses)[number])
  ) {
    return NextResponse.json(
      { error: "Choose a valid reservation status." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const requestedLimit = Number(params.get("limit") || "50");
  const requestedOffset = Number(params.get("offset") || "0");
  const limit = Number.isInteger(requestedLimit)
    ? Math.min(Math.max(requestedLimit, 1), 100)
    : 50;
  const offset = Number.isInteger(requestedOffset)
    ? Math.min(Math.max(requestedOffset, 0), 10_000)
    : 0;

  const query = new URLSearchParams({
    select:
      "id,public_reference,status,check_in,check_out,adults,children,created_at,guest_message,guests(full_name,email,phone_e164),room_types(name)",
    property_id: `eq.${auth.staff.propertyId}`,
    order: status === "pending" ? "created_at.asc" : "created_at.desc",
    limit: String(limit),
    offset: String(offset),
  });
  if (status !== "all") query.set("status", `eq.${status}`);

  try {
    const response = await fetch(
      `${supabaseUrl.replace(/\/$/, "")}/rest/v1/reservations?${query}`,
      {
        headers: serviceHeaders(serviceKey),
        cache: "no-store",
        signal: AbortSignal.timeout(8_000),
      },
    );
    if (!response.ok) {
      return NextResponse.json(
        { error: "Reservations could not be loaded." },
        { status: 503, headers: { "Cache-Control": "no-store" } },
      );
    }

    const reservations = await response.json();
    return NextResponse.json(
      { reservations, limit, offset, status },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json(
      { error: "Staff inbox is temporarily unavailable." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
