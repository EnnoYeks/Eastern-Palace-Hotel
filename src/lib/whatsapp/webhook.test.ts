import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  isValidWhatsAppVerification,
  parseWhatsAppWebhook,
  verifyWhatsAppSignature,
} from "./webhook";

const secret = "synthetic-meta-app-secret";

describe("WhatsApp webhook security", () => {
  it("verifies Meta's raw-body SHA-256 signature", () => {
    const body = Buffer.from(
      '{"object":"whatsapp_business_account","entry":[]}',
    );
    const signature = createHmac("sha256", secret).update(body).digest("hex");
    expect(verifyWhatsAppSignature(body, `sha256=${signature}`, secret)).toBe(
      true,
    );
    expect(
      verifyWhatsAppSignature(body, `sha256=${signature}`, "wrong-secret"),
    ).toBe(false);
    expect(verifyWhatsAppSignature(body, "sha256=bad", secret)).toBe(false);
  });

  it("rejects missing or malformed signatures", () => {
    expect(verifyWhatsAppSignature(Buffer.from("{}"), null, secret)).toBe(
      false,
    );
    expect(verifyWhatsAppSignature(Buffer.from("{}"), "sha1=abc", secret)).toBe(
      false,
    );
  });

  it("validates the webhook subscription challenge", () => {
    expect(
      isValidWhatsAppVerification({
        mode: "subscribe",
        token: "test-token",
        challenge: "123",
        expectedToken: "test-token",
      }),
    ).toBe(true);
    expect(
      isValidWhatsAppVerification({
        mode: "subscribe",
        token: "wrong",
        challenge: "123",
        expectedToken: "test-token",
      }),
    ).toBe(false);
  });

  it("normalizes inbound text messages without retaining the raw payload", () => {
    const body = Buffer.from(
      JSON.stringify({
        object: "whatsapp_business_account",
        entry: [
          {
            changes: [
              {
                field: "messages",
                value: {
                  metadata: { phone_number_id: "123456789" },
                  contacts: [{ profile: { name: "Guest" } }],
                  messages: [
                    {
                      id: "wamid.synthetic_1",
                      from: "256700000000",
                      timestamp: "1797782400",
                      type: "text",
                      text: { body: "Hello hotel" },
                    },
                  ],
                },
              },
            ],
          },
        ],
      }),
    );
    expect(parseWhatsAppWebhook(body)).toEqual([
      {
        providerMessageId: "wamid.synthetic_1",
        from: "256700000000",
        phoneNumberId: "123456789",
        timestamp: "1797782400",
        type: "text",
        text: "Hello hotel",
        profileName: "Guest",
      },
    ]);
  });

  it("rejects malformed JSON and oversized payloads", () => {
    expect(() => parseWhatsAppWebhook(Buffer.from("{"))).toThrow();
    expect(() => parseWhatsAppWebhook(Buffer.alloc(256 * 1024 + 1))).toThrow();
  });

  it("ignores unsupported webhook object types", () => {
    expect(() =>
      parseWhatsAppWebhook(Buffer.from('{"object":"page","entry":[]}')),
    ).toThrow();
  });
});
