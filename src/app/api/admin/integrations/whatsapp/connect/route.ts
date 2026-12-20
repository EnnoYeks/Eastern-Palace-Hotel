import { NextResponse } from "next/server";
import { z } from "zod";
import { encryptIntegrationSecrets } from "@/lib/integrations/secret-vault";
import { hasSameOrigin, requireStaff } from "@/lib/staff/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({
  accessToken: z.string().min(20).max(4096),
  phoneNumberId: z.string().regex(/^[0-9]{5,30}$/),
  businessAccountId: z.string().regex(/^[0-9]{5,30}$/),
});

function serviceHeaders(key: string): HeadersInit {
  const headers: Record<string, string> = {
    apikey: key,
    "Content-Type": "application/json",
  };
  if (!key.startsWith("sb_secret_")) headers.Authorization = "Bearer " + key;
  return headers;
}

function unavailable(message: string, status: number) {
  return NextResponse.json(
    { error: message },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: Request) {
  if (!hasSameOrigin(request)) {
    return unavailable("Request origin is not allowed.", 403);
  }

  const auth = await requireStaff(request, { maxMfaAgeSeconds: 300 });
  if (!auth.staff) return auth.response;
  if (auth.staff.role !== "owner" && auth.staff.role !== "manager") {
    return unavailable(
      "Only hotel owners and managers can connect WhatsApp.",
      403,
    );
  }

  const contentLength = Number(request.headers.get("content-length") || "0");
  if (contentLength > 12_000)
    return unavailable("Connection request is too large.", 413);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return unavailable("A valid WhatsApp connection request is required.", 400);
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return unavailable(
      "Enter a valid Meta access token and phone number ID.",
      400,
    );
  }

  const apiVersion = process.env.WHATSAPP_API_VERSION;
  const encryptionKey = process.env.INTEGRATION_ENCRYPTION_KEY;
  const baseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  const serviceKey =
    process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!apiVersion || !encryptionKey || !baseUrl || !serviceKey) {
    return unavailable(
      "WhatsApp connection is not configured or approved.",
      503,
    );
  }

  try {
    const verifyResponse = await fetch(
      `https://graph.facebook.com/${apiVersion}/${parsed.data.phoneNumberId}?fields=id,verified_name,display_phone_number`,
      {
        headers: { Authorization: "Bearer " + parsed.data.accessToken },
        cache: "no-store",
        signal: AbortSignal.timeout(12_000),
      },
    );
    if (!verifyResponse.ok) {
      return unavailable(
        "Meta could not verify this business phone number and access token.",
        422,
      );
    }

    const verified: unknown = await verifyResponse.json();
    if (
      typeof verified !== "object" ||
      verified === null ||
      !("id" in verified) ||
      verified.id !== parsed.data.phoneNumberId
    ) {
      return unavailable(
        "Meta returned a different phone number identity.",
        422,
      );
    }
    const businessResponse = await fetch(
      `https://graph.facebook.com/${apiVersion}/${parsed.data.businessAccountId}/phone_numbers?fields=id&limit=100`,
      {
        headers: { Authorization: "Bearer " + parsed.data.accessToken },
        cache: "no-store",
        signal: AbortSignal.timeout(12_000),
      },
    );
    if (!businessResponse.ok) {
      return unavailable(
        "Meta could not verify this WhatsApp Business Account.",
        422,
      );
    }
    const businessPayload: unknown = await businessResponse.json();
    if (
      typeof businessPayload !== "object" ||
      businessPayload === null ||
      !("data" in businessPayload) ||
      !Array.isArray(businessPayload.data) ||
      !businessPayload.data.some(
        (item) =>
          typeof item === "object" &&
          item !== null &&
          "id" in item &&
          item.id === parsed.data.phoneNumberId,
      )
    ) {
      return unavailable(
        "The phone number does not belong to the supplied WhatsApp Business Account.",
        422,
      );
    }

    const record = verified as {
      id: string;
      verified_name?: unknown;
      display_phone_number?: unknown;
    };
    const accountLabel =
      typeof record.verified_name === "string" &&
      record.verified_name.length <= 120
        ? record.verified_name
        : typeof record.display_phone_number === "string"
          ? record.display_phone_number.slice(0, 120)
          : "Verified WhatsApp Business number";

    const encrypted = encryptIntegrationSecrets(
      auth.staff.propertyId,
      "whatsapp",
      {
        access_token: parsed.data.accessToken,
        phone_number_id: parsed.data.phoneNumberId,
        business_account_id: parsed.data.businessAccountId,
        api_version: apiVersion,
      },
    );

    const saved = await fetch(
      baseUrl + "/rest/v1/rpc/complete_whatsapp_business_connection",
      {
        method: "POST",
        headers: serviceHeaders(serviceKey),
        cache: "no-store",
        signal: AbortSignal.timeout(10_000),
        body: JSON.stringify({
          p_property_id: auth.staff.propertyId,
          p_actor_user_id: auth.staff.userId,
          p_phone_number_id: parsed.data.phoneNumberId,
          p_business_account_id: parsed.data.businessAccountId,
          p_account_label: accountLabel,
          p_ciphertext_base64: encrypted.ciphertextBase64,
          p_iv_base64: encrypted.ivBase64,
          p_auth_tag_base64: encrypted.authTagBase64,
          p_key_version: encrypted.keyVersion,
        }),
      },
    );
    if (!saved.ok) {
      return unavailable(
        "The verified WhatsApp connection could not be saved.",
        503,
      );
    }
    const result = (await saved.json()) as {
      status?: unknown;
      error?: unknown;
    };
    if (result.status !== "connected" || result.error) {
      return unavailable(
        "The verified WhatsApp connection could not be saved.",
        503,
      );
    }

    return NextResponse.json(
      { ok: true, status: "connected", accountLabel },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return unavailable(
      "WhatsApp connection verification is temporarily unavailable.",
      503,
    );
  }
}
