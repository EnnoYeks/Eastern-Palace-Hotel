import { NextResponse } from "next/server";
import { z } from "zod";
import { hasSameOrigin, requireStaff } from "@/lib/staff/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

const schema = z.object({
  waId: z.string().regex(/^[0-9]{7,20}$/),
  consentConfirmed: z.literal(true),
  noticeVersion: z.string().regex(/^[A-Za-z0-9._-]{1,40}$/),
});

function serviceHeaders(key: string): HeadersInit {
  const headers: Record<string, string> = {
    apikey: key,
    "Content-Type": "application/json",
  };
  if (!key.startsWith("sb_secret_")) headers.Authorization = `Bearer ${key}`;
  return headers;
}

function failure(message: string, status: number) {
  return NextResponse.json(
    { error: message },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

function approvedNotice() {
  const version = process.env.WHATSAPP_CONSENT_NOTICE_VERSION;
  const text = process.env.WHATSAPP_CONSENT_NOTICE_TEXT?.trim();
  if (
    process.env.WHATSAPP_CONSENT_NOTICE_APPROVED !== "true" ||
    !version ||
    !/^[A-Za-z0-9._-]{1,40}$/.test(version) ||
    !text ||
    text.length < 20 ||
    text.length > 2000
  )
    return null;
  return { version, text };
}

export async function GET(request: Request) {
  const auth = await requireStaff(request);
  if (!auth.staff) return auth.response;
  const notice = approvedNotice();
  if (!notice) {
    return failure(
      "The hotel has not supplied and approved the WhatsApp consent notice.",
      503,
    );
  }
  return NextResponse.json(
    { notice: notice.text, version: notice.version },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: Request) {
  if (!hasSameOrigin(request))
    return failure("Request origin is not allowed.", 403);

  const auth = await requireStaff(request, { maxMfaAgeSeconds: 300 });
  if (!auth.staff) return auth.response;

  const notice = approvedNotice();
  if (!notice) {
    return failure(
      "The hotel has not supplied and approved the WhatsApp consent notice.",
      503,
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return failure("A valid consent record is required.", 400);
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return failure(
      "Confirm that the guest explicitly agreed before recording consent.",
      400,
    );
  }

  if (parsed.data.noticeVersion !== notice.version) {
    return failure(
      "The approved notice changed. Reload the page and ask the guest to review the current wording.",
      409,
    );
  }

  const baseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  const serviceKey =
    process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!baseUrl || !serviceKey) {
    return failure("WhatsApp consent recording is not configured.", 503);
  }

  try {
    const response = await fetch(
      baseUrl + "/rest/v1/rpc/record_whatsapp_contact_consent",
      {
        method: "POST",
        headers: serviceHeaders(serviceKey),
        cache: "no-store",
        signal: AbortSignal.timeout(8_000),
        body: JSON.stringify({
          p_property_id: auth.staff.propertyId,
          p_actor_user_id: auth.staff.userId,
          p_wa_id: parsed.data.waId,
          p_consent_text_version: notice.version,
        }),
      },
    );
    if (!response.ok)
      return failure("WhatsApp consent could not be recorded.", 503);
    const result = (await response.json()) as {
      status?: unknown;
      error?: unknown;
    };
    if (result.error === "forbidden")
      return failure("Your staff role cannot record consent.", 403);
    if (result.error || result.status !== "opted_in") {
      return failure("WhatsApp consent could not be recorded.", 503);
    }
    return NextResponse.json(
      { ok: true, status: "opted_in" },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return failure("WhatsApp consent service is temporarily unavailable.", 503);
  }
}
