import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET, POST } from "./route";

const APP_SECRET = "synthetic-whatsapp-app-secret-at-least-32";
const VERIFY_TOKEN = "synthetic-whatsapp-verify-token-at-least-32";
const PROPERTY_ID = "d6b7e4e8-9a6f-4b14-ae18-6c9a9d7f10b2";

function signedRequest(body: string, phoneNumberId = "123456789") {
  const payload = JSON.parse(body) as {
    entry: {
      changes: { value: { metadata: { phone_number_id: string } } }[];
    }[];
  };
  payload.entry[0].changes[0].value.metadata.phone_number_id = phoneNumberId;
  const raw = JSON.stringify(payload);
  const signature = createHmac("sha256", APP_SECRET).update(raw).digest("hex");
  return new Request("https://hotel.example/api/webhooks/whatsapp", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-hub-signature-256": `sha256=${signature}`,
    },
    body: raw,
  });
}

function messagePayload() {
  return JSON.stringify({
    object: "whatsapp_business_account",
    entry: [
      {
        changes: [
          {
            field: "messages",
            value: {
              metadata: { phone_number_id: "123456789" },
              contacts: [{ profile: { name: "Synthetic Guest" } }],
              messages: [
                {
                  id: "wamid.synthetic_message_1",
                  from: "256700000000",
                  timestamp: String(Math.floor(Date.now() / 1000)),
                  type: "text",
                  text: { body: "Hello, I have a question." },
                },
              ],
            },
          },
        ],
      },
    ],
  });
}

describe("WhatsApp webhook route", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
    vi.stubEnv("WHATSAPP_WEBHOOK_ENABLED", "false");
    vi.stubEnv("WHATSAPP_APP_SECRET", APP_SECRET);
    vi.stubEnv("WHATSAPP_WEBHOOK_VERIFY_TOKEN", VERIFY_TOKEN);
    vi.stubEnv("WHATSAPP_PHONE_NUMBER_ID", "123456789");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://project.supabase.co");
    vi.stubEnv("SUPABASE_SECRET_KEY", "sb_secret_synthetic_key");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    vi.stubEnv("RESERVATION_PROPERTY_ID", PROPERTY_ID);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("answers Meta's webhook subscription challenge", async () => {
    const request = new Request(
      `https://hotel.example/api/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=${VERIFY_TOKEN}&hub.challenge=challenge-123`,
    );
    const response = await GET(request);
    expect(response.status).toBe(200);
    await expect(response.text()).resolves.toBe("challenge-123");
  });

  it("rejects an invalid subscription token", async () => {
    const request = new Request(
      "https://hotel.example/api/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=challenge",
    );
    const response = await GET(request);
    expect(response.status).toBe(403);
  });

  it("keeps inbound processing disabled by default", async () => {
    const response = await POST(signedRequest(messagePayload()));
    expect(response.status).toBe(404);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("rejects a bad Meta signature before calling storage", async () => {
    vi.stubEnv("WHATSAPP_WEBHOOK_ENABLED", "true");
    const response = await POST(
      new Request("https://hotel.example/api/webhooks/whatsapp", {
        method: "POST",
        headers: { "x-hub-signature-256": "sha256=" + "0".repeat(64) },
        body: messagePayload(),
      }),
    );
    expect(response.status).toBe(401);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("stores a verified inbound message through the server-only RPC", async () => {
    vi.stubEnv("WHATSAPP_WEBHOOK_ENABLED", "true");
    const fetcher = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ status: "stored" }), { status: 200 }),
      );
    vi.stubGlobal("fetch", fetcher);
    const response = await POST(signedRequest(messagePayload()));
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      received: true,
      stored: 1,
    });
    expect(fetcher).toHaveBeenCalledOnce();
    expect(String(fetcher.mock.calls[0][0])).toContain(
      "/rpc/ingest_whatsapp_message",
    );
    expect(JSON.parse(String(fetcher.mock.calls[0][1].body))).toMatchObject({
      p_property_id: PROPERTY_ID,
      p_wa_id: "256700000000",
      p_phone_number_id: "123456789",
      p_message_type: "text",
      p_body: "Hello, I have a question.",
    });
  });

  it("rejects messages addressed to another phone number", async () => {
    vi.stubEnv("WHATSAPP_WEBHOOK_ENABLED", "true");
    const response = await POST(signedRequest(messagePayload(), "999999999"));
    expect(response.status).toBe(403);
    expect(fetch).not.toHaveBeenCalled();
  });
});
