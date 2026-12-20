import { NextResponse } from "next/server";
import { z } from "zod";
import { hasSameOrigin, requireStaff } from "@/lib/staff/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z
  .object({
    providerKey: z.enum(["email", "whatsapp", "google_calendar"]),
    action: z.enum(["disable", "disconnect", "enable_sync", "disable_sync"]),
  })
  .superRefine((value, context) => {
    if (
      (value.action === "enable_sync" || value.action === "disable_sync") &&
      value.providerKey !== "google_calendar"
    ) {
      context.addIssue({
        code: "custom",
        path: ["providerKey"],
        message: "Calendar sync actions are only valid for Google Calendar.",
      });
    }
  });

function serviceHeaders(key: string): HeadersInit {
  const headers: Record<string, string> = {
    apikey: key,
    "Content-Type": "application/json",
  };
  if (!key.startsWith("sb_secret_")) {
    headers.Authorization = `Bearer ${key}`;
  }
  return headers;
}

export async function POST(request: Request) {
  if (!hasSameOrigin(request)) {
    return NextResponse.json(
      { error: "Request origin is not allowed." },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }

  const auth = await requireStaff(request, { maxMfaAgeSeconds: 300 });
  if (!auth.staff) return auth.response;

  if (auth.staff.role !== "owner" && auth.staff.role !== "manager") {
    return NextResponse.json(
      { error: "Only hotel owners and managers can change integrations." },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "A valid integration action is required." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Choose a supported provider and action." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const baseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  const serviceKey =
    process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!baseUrl || !serviceKey) {
    return NextResponse.json(
      { error: "Integration management is not configured." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const response = await fetch(
      baseUrl + "/rest/v1/rpc/manage_integration_connection",
      {
        method: "POST",
        headers: serviceHeaders(serviceKey),
        cache: "no-store",
        signal: AbortSignal.timeout(8_000),
        body: JSON.stringify({
          p_property_id: auth.staff.propertyId,
          p_actor_user_id: auth.staff.userId,
          p_provider_key: parsed.data.providerKey,
          p_action: parsed.data.action,
        }),
      },
    );

    if (!response.ok) {
      return NextResponse.json(
        { error: "The integration action could not be completed." },
        { status: 503, headers: { "Cache-Control": "no-store" } },
      );
    }

    const result = (await response.json()) as {
      status?: unknown;
      sync_enabled?: unknown;
      error?: unknown;
    };
    if (result.error === "not_connected") {
      return NextResponse.json(
        { error: "This provider has no active connection to change." },
        { status: 409, headers: { "Cache-Control": "no-store" } },
      );
    }
    if (result.error === "credential_missing") {
      return NextResponse.json(
        {
          error:
            "The encrypted Google Calendar credentials are missing. Reconnect the account first.",
        },
        { status: 409, headers: { "Cache-Control": "no-store" } },
      );
    }
    if (result.error === "forbidden") {
      return NextResponse.json(
        { error: "Your management permissions could not be verified." },
        { status: 403, headers: { "Cache-Control": "no-store" } },
      );
    }
    if (
      result.error === "invalid_request" ||
      typeof result.status !== "string"
    ) {
      return NextResponse.json(
        { error: "The integration action was rejected." },
        { status: 400, headers: { "Cache-Control": "no-store" } },
      );
    }

    return NextResponse.json(
      {
        ok: true,
        status: result.status,
        syncEnabled: result.sync_enabled === true,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json(
      { error: "Integration management is temporarily unavailable." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
