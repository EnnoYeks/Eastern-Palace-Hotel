import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/staff/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

function headers(key: string): Record<string, string> {
  const value: Record<string, string> = { apikey: key };
  if (!key.startsWith("sb_secret_")) value.Authorization = "Bearer " + key;
  return value;
}

function reply(data: unknown, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: { "Cache-Control": "no-store", Pragma: "no-cache" },
  });
}

export async function GET(request: Request) {
  const auth = await requireStaff(request);
  if (!auth.staff) return auth.response;

  const base = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  const key =
    process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!base || !key)
    return reply({ error: "WhatsApp inbox is not configured." }, 503);

  const params = new URL(request.url).searchParams;
  const conversationId = params.get("conversationId");
  const limitRaw = Number(params.get("limit") || "40");
  const offsetRaw = Number(params.get("offset") || "0");
  const limit = Number.isInteger(limitRaw)
    ? Math.min(Math.max(limitRaw, 1), 100)
    : 40;
  const offset = Number.isInteger(offsetRaw)
    ? Math.min(Math.max(offsetRaw, 0), 10000)
    : 0;

  if (conversationId) {
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        conversationId,
      )
    ) {
      return reply({ error: "Choose a valid conversation." }, 400);
    }
    const conversationQuery = new URLSearchParams({
      select: "id,wa_id,profile_name,last_message_at",
      property_id: "eq." + auth.staff.propertyId,
      id: "eq." + conversationId,
      limit: "1",
    });
    const messageQuery = new URLSearchParams({
      select:
        "id,direction,message_type,body,provider_timestamp,delivery_status",
      property_id: "eq." + auth.staff.propertyId,
      conversation_id: "eq." + conversationId,
      order: "provider_timestamp.desc",
      limit: "100",
    });
    try {
      const [conversationResponse, messageResponse] = await Promise.all([
        fetch(base + "/rest/v1/whatsapp_conversations?" + conversationQuery, {
          headers: headers(key),
          cache: "no-store",
          signal: AbortSignal.timeout(8000),
        }),
        fetch(base + "/rest/v1/whatsapp_messages?" + messageQuery, {
          headers: headers(key),
          cache: "no-store",
          signal: AbortSignal.timeout(8000),
        }),
      ]);
      if (!conversationResponse.ok || !messageResponse.ok) {
        return reply({ error: "The conversation could not be loaded." }, 503);
      }
      const conversations: unknown = await conversationResponse.json();
      const messages: unknown = await messageResponse.json();
      if (
        !Array.isArray(conversations) ||
        conversations.length !== 1 ||
        !Array.isArray(messages)
      ) {
        return reply({ error: "Conversation not found." }, 404);
      }
      return reply({
        conversation: conversations[0],
        messages: messages.reverse(),
      });
    } catch {
      return reply(
        { error: "WhatsApp inbox is temporarily unavailable." },
        503,
      );
    }
  }

  const query = new URLSearchParams({
    select: "id,wa_id,profile_name,last_message_at,created_at",
    property_id: "eq." + auth.staff.propertyId,
    order: "last_message_at.desc.nullslast",
    limit: String(limit),
    offset: String(offset),
  });
  try {
    const response = await fetch(
      base + "/rest/v1/whatsapp_conversations?" + query,
      {
        headers: headers(key),
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      },
    );
    if (!response.ok)
      return reply({ error: "Conversations could not be loaded." }, 503);
    const conversations: unknown = await response.json();
    if (!Array.isArray(conversations))
      return reply({ error: "Inbox response was invalid." }, 503);
    return reply({ conversations, limit, offset });
  } catch {
    return reply({ error: "WhatsApp inbox is temporarily unavailable." }, 503);
  }
}
