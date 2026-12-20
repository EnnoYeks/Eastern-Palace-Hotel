import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/staff/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function serviceHeaders(key: string): Record<string, string> {
  const headers: Record<string, string> = { apikey: key };
  if (!key.startsWith("sb_secret_")) {
    headers.Authorization = `Bearer ${key}`;
  }
  return headers;
}

function error(message: string, status: number) {
  return NextResponse.json(
    { error: message },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

export async function GET(
  request: Request,
  context: { params: Promise<{ reservationId: string }> },
) {
  const auth = await requireStaff(request);
  if (!auth.staff) return auth.response;

  const { reservationId } = await context.params;
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      reservationId,
    )
  ) {
    return error("Reservation not found.", 404);
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey =
    process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey) {
    return error("Room availability is not configured.", 503);
  }

  const baseUrl = supabaseUrl.replace(/\/$/, "");
  const headers = serviceHeaders(serviceKey);

  try {
    const reservationQuery = new URLSearchParams({
      select: "id,status,requested_room_type_id,check_in,check_out",
      id: `eq.${reservationId}`,
      property_id: `eq.${auth.staff.propertyId}`,
      limit: "1",
    });
    const reservationResponse = await fetch(
      `${baseUrl}/rest/v1/reservations?${reservationQuery}`,
      { headers, cache: "no-store", signal: AbortSignal.timeout(8_000) },
    );
    if (!reservationResponse.ok) {
      return error("Room availability could not be checked.", 503);
    }
    const [reservation] = (await reservationResponse.json()) as Array<{
      id: string;
      status: string;
      requested_room_type_id: string | null;
      check_in: string;
      check_out: string;
    }>;
    if (!reservation) return error("Reservation not found.", 404);
    if (
      reservation.status !== "pending" ||
      !reservation.requested_room_type_id
    ) {
      return error("Only pending requests can be assigned a room.", 409);
    }

    const roomQuery = new URLSearchParams({
      select: "id,room_code",
      property_id: `eq.${auth.staff.propertyId}`,
      room_type_id: `eq.${reservation.requested_room_type_id}`,
      status: "eq.active",
      order: "room_code.asc",
      limit: "100",
    });
    const roomResponse = await fetch(`${baseUrl}/rest/v1/rooms?${roomQuery}`, {
      headers,
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });
    if (!roomResponse.ok) {
      return error("Room availability could not be checked.", 503);
    }
    const rooms = (await roomResponse.json()) as Array<{
      id: string;
      room_code: string;
    }>;
    if (rooms.length === 0) {
      return NextResponse.json(
        { rooms: [], checkedAt: new Date().toISOString() },
        { headers: { "Cache-Control": "no-store" } },
      );
    }

    const roomIds = `in.(${rooms.map((room) => room.id).join(",")})`;
    const overlap = new URLSearchParams({
      select: "room_id",
      property_id: `eq.${auth.staff.propertyId}`,
      room_id: roomIds,
      check_in: `lt.${reservation.check_out}`,
      check_out: `gt.${reservation.check_in}`,
    });
    const allocationQuery = new URLSearchParams({
      ...Object.fromEntries(overlap),
      status: "in.(held,confirmed)",
    });
    const [blocksResponse, allocationsResponse] = await Promise.all([
      fetch(`${baseUrl}/rest/v1/room_blocks?${overlap}`, {
        headers,
        cache: "no-store",
        signal: AbortSignal.timeout(8_000),
      }),
      fetch(`${baseUrl}/rest/v1/stay_allocations?${allocationQuery}`, {
        headers,
        cache: "no-store",
        signal: AbortSignal.timeout(8_000),
      }),
    ]);

    if (!blocksResponse.ok || !allocationsResponse.ok) {
      return error("Room availability could not be verified.", 503);
    }

    const [blocks, allocations] = (await Promise.all([
      blocksResponse.json(),
      allocationsResponse.json(),
    ])) as [Array<{ room_id: string }>, Array<{ room_id: string }>];
    const unavailable = new Set([
      ...blocks.map((row) => row.room_id),
      ...allocations.map((row) => row.room_id),
    ]);

    return NextResponse.json(
      {
        rooms: rooms.filter((room) => !unavailable.has(room.id)),
        checkedAt: new Date().toISOString(),
        note: "Availability is rechecked transactionally when a room is assigned.",
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return error("Room availability is temporarily unavailable.", 503);
  }
}
