import { NextResponse } from "next/server";
import { getServerEnv } from "@/lib/env";
import {
  isValidWhatsAppVerification,
  isWhatsAppOptOutMessage,
  parseWhatsAppWebhookEvents,
  verifyWhatsAppSignature,
} from "@/lib/whatsapp/webhook";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

function response(message: string, status: number) {
  return NextResponse.json(
    { error: message },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

function serviceHeaders(key: string): HeadersInit {
  const headers: Record<string, string> = {
    apikey: key,
    "Content-Type": "application/json",
  };
  if (!key.startsWith("sb_secret_")) headers.Authorization = `Bearer ${key}`;
  return headers;
}

export async function GET(request: Request) {
  const env = getServerEnv();
  if (!env.WHATSAPP_WEBHOOK_VERIFY_TOKEN)
    return response("Webhook verification is not configured.", 503);
  const url = new URL(request.url);
  const mode = url.searchParams.get("hub.mode");
  const token = url.searchParams.get("hub.verify_token");
  const challenge = url.searchParams.get("hub.challenge");
  if (
    !challenge ||
    !isValidWhatsAppVerification({
      mode,
      token,
      challenge,
      expectedToken: env.WHATSAPP_WEBHOOK_VERIFY_TOKEN,
    }) ||
    challenge.length > 512
  ) {
    return new Response("Forbidden", {
      status: 403,
      headers: { "Cache-Control": "no-store" },
    });
  }
  return new Response(challenge, {
    status: 200,
    headers: { "Content-Type": "text/plain", "Cache-Control": "no-store" },
  });
}

export async function POST(request: Request) {
  const env = getServerEnv();
  if (env.WHATSAPP_WEBHOOK_ENABLED !== "true")
    return response("WhatsApp webhook is disabled.", 404);
  if (
    !env.WHATSAPP_APP_SECRET ||
    !env.WHATSAPP_PHONE_NUMBER_ID ||
    !env.NEXT_PUBLIC_SUPABASE_URL ||
    !env.RESERVATION_PROPERTY_ID
  )
    return response("WhatsApp webhook is not configured.", 503);

  const declaredLength = Number(request.headers.get("content-length") ?? "0");
  if (declaredLength > 256 * 1024)
    return response("Webhook payload is too large.", 413);

  let rawBody: Buffer;
  try {
    const bytes = await request.arrayBuffer();
    if (bytes.byteLength === 0 || bytes.byteLength > 256 * 1024)
      return response("Webhook payload size is invalid.", 413);
    rawBody = Buffer.from(bytes);
  } catch {
    return response("Webhook payload is invalid.", 400);
  }

  if (
    !verifyWhatsAppSignature(
      rawBody,
      request.headers.get("x-hub-signature-256"),
      env.WHATSAPP_APP_SECRET,
    )
  )
    return response("Webhook signature is invalid.", 401);

  let events;
  try {
    events = parseWhatsAppWebhookEvents(rawBody);
  } catch {
    return response("Webhook payload is invalid.", 400);
  }
  if (
    [...events.messages, ...events.statuses].some(
      (event) => event.phoneNumberId !== env.WHATSAPP_PHONE_NUMBER_ID,
    )
  )
    return response(
      "Webhook phone number does not match this hotel connection.",
      403,
    );
  if (events.messages.length === 0 && events.statuses.length === 0) {
    return NextResponse.json(
      { received: true, stored: 0, optedOut: 0, reconciled: 0 },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  const serviceKey = env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey)
    return response("WhatsApp webhook storage is not configured.", 503);

  try {
    const baseUrl = env.NEXT_PUBLIC_SUPABASE_URL.replace(/\/$/, "");
    let stored = 0;
    let optedOut = 0;
    let reconciled = 0;
    for (const message of events.messages) {
      const result = await fetch(
        baseUrl + "/rest/v1/rpc/ingest_whatsapp_message",
        {
          method: "POST",
          headers: serviceHeaders(serviceKey),
          cache: "no-store",
          signal: AbortSignal.timeout(8_000),
          body: JSON.stringify({
            p_property_id: env.RESERVATION_PROPERTY_ID,
            p_provider_message_id: message.providerMessageId,
            p_wa_id: message.from,
            p_phone_number_id: message.phoneNumberId,
            p_profile_name: message.profileName,
            p_message_type: message.type,
            p_body: message.text,
            p_provider_timestamp: new Date(
              Number(message.timestamp) * 1000,
            ).toISOString(),
          }),
        },
      );
      if (!result.ok)
        return response(
          "WhatsApp webhook storage is temporarily unavailable.",
          503,
        );
      const saved = (await result.json()) as {
        status?: unknown;
        error?: unknown;
      };
      if (saved.error)
        return response("WhatsApp webhook storage rejected a message.", 400);
      if (saved.status === "stored") stored += 1;

      if (isWhatsAppOptOutMessage(message.text)) {
        const optOut = await fetch(
          baseUrl + "/rest/v1/rpc/opt_out_whatsapp_contact",
          {
            method: "POST",
            headers: serviceHeaders(serviceKey),
            cache: "no-store",
            signal: AbortSignal.timeout(8_000),
            body: JSON.stringify({
              p_property_id: env.RESERVATION_PROPERTY_ID,
              p_wa_id: message.from,
            }),
          },
        );
        if (!optOut.ok)
          return response(
            "WhatsApp preference update is temporarily unavailable.",
            503,
          );
        const optOutResult = (await optOut.json()) as {
          status?: unknown;
          error?: unknown;
        };
        if (optOutResult.error)
          return response("WhatsApp preference update failed.", 503);
        if (optOutResult.status === "opted_out") optedOut += 1;
      }
    }

    for (const status of events.statuses) {
      const result = await fetch(
        baseUrl + "/rest/v1/rpc/reconcile_whatsapp_message_status",
        {
          method: "POST",
          headers: serviceHeaders(serviceKey),
          cache: "no-store",
          signal: AbortSignal.timeout(8_000),
          body: JSON.stringify({
            p_property_id: env.RESERVATION_PROPERTY_ID,
            p_provider_message_id: status.providerMessageId,
            p_status: status.status,
            p_error_code: status.errorCode,
            p_provider_timestamp: new Date(
              Number(status.timestamp) * 1000,
            ).toISOString(),
          }),
        },
      );
      if (!result.ok)
        return response(
          "WhatsApp delivery status is temporarily unavailable.",
          503,
        );
      const statusResult = (await result.json()) as {
        status?: unknown;
        error?: unknown;
      };
      if (statusResult.error)
        return response(
          "WhatsApp delivery status could not be reconciled.",
          503,
        );
      if (statusResult.status === "updated") reconciled += 1;
    }

    return NextResponse.json(
      { received: true, stored, optedOut, reconciled },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return response(
      "WhatsApp webhook storage is temporarily unavailable.",
      503,
    );
  }
}
