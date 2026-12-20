import { NextResponse } from "next/server";
import { z } from "zod";
import { hasSameOrigin, requireStaff } from "@/lib/staff/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const schema = z.object({ action: z.enum(["enable", "disable"]) }).strict();

function reply(data: unknown, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}
function serviceHeaders(key: string): Record<string, string> {
  const headers: Record<string, string> = {
    apikey: key,
    "Content-Type": "application/json",
  };
  if (!key.startsWith("sb_secret_")) headers.Authorization = "Bearer " + key;
  return headers;
}

export async function POST(request: Request) {
  if (!hasSameOrigin(request))
    return reply({ error: "Request origin is not allowed." }, 403);
  const auth = await requireStaff(request, { maxMfaAgeSeconds: 300 });
  if (!auth.staff) return auth.response;
  if (auth.staff.role !== "owner" && auth.staff.role !== "manager") {
    return reply(
      { error: "Only hotel owners and managers can change WhatsApp delivery." },
      403,
    );
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return reply({ error: "Choose enable or disable." }, 400);
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success)
    return reply({ error: "Choose enable or disable." }, 400);

  if (
    parsed.data.action === "enable" &&
    (process.env.WHATSAPP_OUTBOUND_ENABLED !== "true" ||
      process.env.WHATSAPP_CONSENT_NOTICE_APPROVED !== "true" ||
      !/^[A-Za-z0-9._-]{1,40}$/.test(
        process.env.WHATSAPP_CONSENT_NOTICE_VERSION || "",
      ) ||
      (process.env.WHATSAPP_CONSENT_NOTICE_TEXT?.trim().length ?? 0) < 20 ||
      (process.env.WHATSAPP_CONSENT_NOTICE_TEXT?.trim().length ?? 0) > 2000 ||
      process.env.NOTIFICATION_WORKER_ENABLED !== "true" ||
      (process.env.NOTIFICATION_WORKER_SECRET || "").length < 32 ||
      !/^v[0-9]{1,3}\\.[0-9]+$/.test(process.env.WHATSAPP_API_VERSION || "") ||
      !process.env.INTEGRATION_ENCRYPTION_KEY ||
      Buffer.from(process.env.INTEGRATION_ENCRYPTION_KEY, "base64").length !==
        32 ||
      Buffer.from(process.env.INTEGRATION_ENCRYPTION_KEY, "base64").toString(
        "base64",
      ) !== process.env.INTEGRATION_ENCRYPTION_KEY)
  ) {
    return reply(
      {
        error:
          "Outbound delivery is blocked until the hotel approves the consent notice and enables the server-side safety switch.",
      },
      409,
    );
  }

  const base = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  const key =
    process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!base || !key)
    return reply(
      { error: "WhatsApp delivery controls are not configured." },
      503,
    );

  try {
    const response = await fetch(
      base + "/rest/v1/rpc/manage_whatsapp_outbound_delivery",
      {
        method: "POST",
        headers: serviceHeaders(key),
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
        body: JSON.stringify({
          p_property_id: auth.staff.propertyId,
          p_actor_user_id: auth.staff.userId,
          p_action: parsed.data.action,
        }),
      },
    );
    if (!response.ok)
      return reply(
        { error: "WhatsApp delivery settings could not be changed." },
        503,
      );
    const result = (await response.json()) as {
      status?: unknown;
      enabled?: unknown;
      error?: unknown;
    };
    if (result.error === "not_ready")
      return reply(
        {
          error:
            "Connect the hotel Meta account and verify at least one zero-parameter utility template before enabling delivery.",
        },
        409,
      );
    if (result.error === "forbidden")
      return reply(
        { error: "Your management permissions could not be verified." },
        403,
      );
    if (result.status !== "updated" || typeof result.enabled !== "boolean")
      return reply({ error: "WhatsApp delivery settings were rejected." }, 400);
    return reply({ ok: true, enabled: result.enabled });
  } catch {
    return reply(
      { error: "WhatsApp delivery controls are temporarily unavailable." },
      503,
    );
  }
}
