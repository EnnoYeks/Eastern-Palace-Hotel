import { createHmac, timingSafeEqual } from "node:crypto";

export type WhatsAppInboundMessage = {
  providerMessageId: string;
  from: string;
  phoneNumberId: string;
  timestamp: string;
  type:
    | "text"
    | "image"
    | "audio"
    | "video"
    | "document"
    | "location"
    | "interactive"
    | "unknown";
  text: string | null;
  profileName: string | null;
};

const MAX_BODY_BYTES = 256 * 1024;
const HEX_SHA256 = /^[a-f0-9]{64}$/i;
const ID = /^[A-Za-z0-9_-]{1,200}$/;
const MESSAGE_ID = /^[A-Za-z0-9._=-]{1,200}$/;
const PHONE = /^\d{7,20}$/;

export function verifyWhatsAppSignature(
  rawBody: Buffer,
  signatureHeader: string | null,
  appSecret: string,
): boolean {
  if (
    !signatureHeader ||
    !signatureHeader.startsWith("sha256=") ||
    appSecret.length < 1
  )
    return false;
  const supplied = signatureHeader.slice(7);
  if (!HEX_SHA256.test(supplied)) return false;
  const expected = createHmac("sha256", appSecret).update(rawBody).digest();
  const actual = Buffer.from(supplied, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export type WhatsAppMessageStatus = {
  providerMessageId: string;
  phoneNumberId: string;
  recipientId: string;
  timestamp: string;
  status: "sent" | "delivered" | "read" | "failed";
  errorCode: string | null;
};

export type WhatsAppWebhookEvents = {
  messages: WhatsAppInboundMessage[];
  statuses: WhatsAppMessageStatus[];
};

export function parseWhatsAppWebhookEvents(
  rawBody: Buffer,
): WhatsAppWebhookEvents {
  if (rawBody.length === 0 || rawBody.length > MAX_BODY_BYTES) {
    throw new Error("Webhook payload size is invalid.");
  }
  let payload: unknown;
  try {
    payload = JSON.parse(rawBody.toString("utf8"));
  } catch {
    throw new Error("Webhook payload is invalid.");
  }
  if (
    !isRecord(payload) ||
    payload.object !== "whatsapp_business_account" ||
    !Array.isArray(payload.entry)
  ) {
    throw new Error("Webhook object is not supported.");
  }

  const messages: WhatsAppInboundMessage[] = [];
  const statuses: WhatsAppMessageStatus[] = [];
  const supported = new Set([
    "text",
    "image",
    "audio",
    "video",
    "document",
    "location",
    "interactive",
  ]);
  for (const entry of payload.entry) {
    if (!isRecord(entry) || !Array.isArray(entry.changes)) continue;
    for (const change of entry.changes) {
      if (
        !isRecord(change) ||
        change.field !== "messages" ||
        !isRecord(change.value)
      )
        continue;
      const value = change.value;
      const metadata = isRecord(value.metadata) ? value.metadata : {};
      const phoneNumberId = metadata.phone_number_id;
      if (typeof phoneNumberId !== "string" || !ID.test(phoneNumberId))
        continue;
      const contacts = Array.isArray(value.contacts) ? value.contacts : [];
      const profileName =
        contacts
          .map((contact) =>
            isRecord(contact) &&
            isRecord(contact.profile) &&
            typeof contact.profile.name === "string"
              ? contact.profile.name.slice(0, 120)
              : null,
          )
          .find(Boolean) ?? null;

      if (Array.isArray(value.messages)) {
        for (const item of value.messages) {
          if (
            !isRecord(item) ||
            typeof item.id !== "string" ||
            !MESSAGE_ID.test(item.id) ||
            typeof item.from !== "string" ||
            !PHONE.test(item.from) ||
            typeof item.timestamp !== "string" ||
            !/^\d{1,12}$/.test(item.timestamp) ||
            typeof item.type !== "string"
          )
            continue;
          const type = (
            supported.has(item.type) ? item.type : "unknown"
          ) as WhatsAppInboundMessage["type"];
          let text: string | null = null;
          if (
            type === "text" &&
            isRecord(item.text) &&
            typeof item.text.body === "string"
          ) {
            text = item.text.body.slice(0, 4096);
          }
          messages.push({
            providerMessageId: item.id,
            from: item.from,
            phoneNumberId,
            timestamp: item.timestamp,
            type,
            text,
            profileName,
          });
        }
      }

      if (Array.isArray(value.statuses)) {
        for (const item of value.statuses) {
          if (
            !isRecord(item) ||
            typeof item.id !== "string" ||
            !MESSAGE_ID.test(item.id) ||
            typeof item.recipient_id !== "string" ||
            !PHONE.test(item.recipient_id) ||
            typeof item.timestamp !== "string" ||
            !/^\d{1,12}$/.test(item.timestamp) ||
            !["sent", "delivered", "read", "failed"].includes(
              String(item.status),
            )
          )
            continue;
          const error = Array.isArray(item.errors) ? item.errors[0] : null;
          const rawCode =
            isRecord(error) &&
            (typeof error.code === "number" || typeof error.code === "string")
              ? String(error.code)
              : "";
          statuses.push({
            providerMessageId: item.id,
            phoneNumberId,
            recipientId: item.recipient_id,
            timestamp: item.timestamp,
            status: item.status as WhatsAppMessageStatus["status"],
            errorCode: /^\d{1,8}$/.test(rawCode) ? "meta_" + rawCode : null,
          });
        }
      }
    }
  }
  return { messages, statuses };
}

export function parseWhatsAppWebhook(
  rawBody: Buffer,
): WhatsAppInboundMessage[] {
  return parseWhatsAppWebhookEvents(rawBody).messages;
}

export function isWhatsAppOptOutMessage(text: string | null): boolean {
  if (!text) return false;
  return ["stop", "unsubscribe", "cancel", "end", "quit"].includes(
    text.trim().toLowerCase(),
  );
}

export function isValidWhatsAppVerification(input: {
  mode: string | null;
  token: string | null;
  challenge: string | null;
  expectedToken: string;
}): boolean {
  if (
    input.mode !== "subscribe" ||
    !input.token ||
    !input.challenge ||
    !input.expectedToken
  )
    return false;
  const supplied = Buffer.from(input.token);
  const expected = Buffer.from(input.expectedToken);
  return (
    supplied.length === expected.length && timingSafeEqual(supplied, expected)
  );
}
