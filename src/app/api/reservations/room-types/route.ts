import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function getSupabaseHeaders(key: string): Record<string, string> {
  const headers: Record<string, string> = { apikey: key };
  if (!key.startsWith("sb_secret_")) {
    headers.Authorization = `Bearer ${key}`;
  }
  return headers;
}

export async function GET() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey =
    process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  const propertyId = process.env.RESERVATION_PROPERTY_ID;

  if (!supabaseUrl || !supabaseKey || !propertyId) {
    return NextResponse.json(
      { roomTypes: [], available: false },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  const url = new URL(`${supabaseUrl.replace(/\/$/, "")}/rest/v1/room_types`);
  url.searchParams.set("select", "id,name,description,max_guests");
  url.searchParams.set("property_id", `eq.${propertyId}`);
  url.searchParams.set("active", "eq.true");
  url.searchParams.set("order", "name.asc");
  url.searchParams.set("limit", "50");

  try {
    const response = await fetch(url, {
      headers: getSupabaseHeaders(supabaseKey),
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });

    if (!response.ok) {
      return NextResponse.json(
        { roomTypes: [], available: false },
        { status: 503, headers: { "Cache-Control": "no-store" } },
      );
    }

    const rows = (await response.json()) as Array<{
      id: string;
      name: string;
      description: string | null;
      max_guests: number;
    }>;

    const roomTypes = rows
      .filter(
        (row) =>
          typeof row.id === "string" &&
          typeof row.name === "string" &&
          !row.name.toUpperCase().includes("DEV_PLACEHOLDER") &&
          !(row.description ?? "").toUpperCase().includes("DEV_PLACEHOLDER") &&
          Number.isInteger(row.max_guests) &&
          row.max_guests >= 1 &&
          row.max_guests <= 30,
      )
      .map((row) => ({
        id: row.id,
        name: row.name,
        description: row.description,
        maxGuests: row.max_guests,
      }));

    return NextResponse.json(
      { roomTypes, available: roomTypes.length > 0 },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json(
      { roomTypes: [], available: false },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
