import { describe, expect, it, vi } from "vitest";
import { createWhatsAppNotificationAdapter } from "./whatsapp-adapter";
import type { NotificationDelivery } from "./worker";

const { decryptIntegrationSecrets } = vi.hoisted(() => ({
  decryptIntegrationSecrets: vi.fn(),
}));
vi.mock("@/lib/integrations/secret-vault", () => ({
  decryptIntegrationSecrets,
}));
vi.mock("server-only", () => ({}));

const propertyId = "a6b7e4e8-9a6f-4b14-ae18-6c9a9d7f10b2";
const guestId = "b6b7e4e8-9a6f-4b14-ae18-6c9a9d7f10b2";
const delivery: NotificationDelivery = {
  id: "c6b7e4e8-9a6f-4b14-ae18-6c9a9d7f10b2",
  channel: "whatsapp",
  recipientRef: guestId,
  templateKey: "reservation_confirmed",
  attempts: 1,
  maxAttempts: 8,
  lockToken: "d6b7e4e8-9a6f-4b14-ae18-6c9a9d7f10b2",
};
const config = {
  supabaseUrl: "https://project.supabase.co",
  serviceKey: "sb_secret_synthetic",
  propertyId,
  apiVersion: "v27.0",
  consentNoticeApproved: true,
  consentNoticeVersion: "hotel-privacy-v1",
};
const rows = {
  connection: [
    {
      status: "connected",
      external_account_ref: "123456789",
      business_account_ref: "987654321",
    },
  ],
  secret: [
    {
      ciphertext_base64: "cipher",
      iv_base64: "AAAAAAAAAAAAAAAA",
      auth_tag_base64: "AAAAAAAAAAAAAAAAAAAAAA==",
      key_version: 1,
    },
  ],
  template: [
    {
      template_name: "reservation_confirmed",
      language_code: "en_US",
      category: "utility",
      status: "approved",
      parameter_count: 0,
      meta_template_id: "555001",
      verified_at: "2026-12-20T10:00:00Z",
    },
  ],
  guest: [{ phone_e164: "+256700000000" }],
  preference: [{ opted_in: true, consent_text_version: "hotel-privacy-v1" }],
};
function json(value: unknown) {
  return new Response(JSON.stringify(value), { status: 200 });
}
function baseFetcher(preference: unknown[] = rows.preference) {
  return vi
    .fn()
    .mockResolvedValueOnce(json([{ enabled: true }]))
    .mockResolvedValueOnce(json([{ enabled: true }]))
    .mockResolvedValueOnce(json(rows.connection))
    .mockResolvedValueOnce(json(rows.secret))
    .mockResolvedValueOnce(json(rows.template))
    .mockResolvedValueOnce(json(rows.guest))
    .mockResolvedValueOnce(json(preference))
    .mockResolvedValueOnce(json({ messages: [{ id: "wamid.synthetic.123" }] }));
}

describe("WhatsApp notification adapter", () => {
  it("does not register until the owner-approved notice is configured", async () => {
    const fetcher = vi.fn();
    const adapter = await createWhatsAppNotificationAdapter({
      ...config,
      consentNoticeApproved: false,
      fetcher,
    });
    expect(adapter).toBeNull();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("sends only an approved zero-parameter utility template to a currently opted-in guest", async () => {
    decryptIntegrationSecrets.mockReturnValue({
      access_token: "synthetic-meta-token",
      phone_number_id: "123456789",
      business_account_id: "987654321",
      api_version: "v27.0",
    });
    const fetcher = baseFetcher();
    const adapter = await createWhatsAppNotificationAdapter({
      ...config,
      fetcher,
    });
    expect(adapter).not.toBeNull();
    const result = await adapter!.send(delivery);
    expect(result).toEqual({
      kind: "delivered",
      providerMessageId: "wamid.synthetic.123",
    });
    const sendCall = fetcher.mock.calls[7];
    expect(String(sendCall[0])).toContain("/123456789/messages");
    expect(new Headers(sendCall[1]?.headers).get("Authorization")).toBe(
      "Bearer synthetic-meta-token",
    );
    expect(JSON.parse(String(sendCall[1]?.body))).toEqual({
      messaging_product: "whatsapp",
      to: "256700000000",
      type: "template",
      template: { name: "reservation_confirmed", language: { code: "en_US" } },
    });
    expect(String(fetcher.mock.calls[6][0])).toContain(
      "consent_text_version=eq.hotel-privacy-v1",
    );
  });

  it("suppresses a guest without the current explicit consent record", async () => {
    const fetcher = baseFetcher([]);
    const adapter = await createWhatsAppNotificationAdapter({
      ...config,
      fetcher,
    });
    const result = await adapter!.send(delivery);
    expect(result).toEqual({
      kind: "suppressed",
      errorCode: "whatsapp_consent_required",
    });
    expect(fetcher).toHaveBeenCalledTimes(7);
  });

  it("does not register when the owner outbound switch is off", async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(json([{ enabled: false }]));
    const adapter = await createWhatsAppNotificationAdapter({
      ...config,
      fetcher,
    });
    expect(adapter).toBeNull();
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});
