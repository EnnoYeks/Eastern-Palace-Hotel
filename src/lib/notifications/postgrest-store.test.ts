import { describe, expect, it, vi } from "vitest";
import { createPostgrestNotificationStore } from "./postgrest-store";

const deliveryId = "10000000-0000-4000-8000-000000000001";
const guestId = "10000000-0000-4000-8000-000000000002";
const lockToken = "10000000-0000-4000-8000-000000000003";

function response(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("PostgREST notification store", () => {
  it("claims only the supplied channels and maps database rows", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      response([
        {
          id: deliveryId,
          channel: "email",
          recipient_ref: guestId,
          template_key: "reservation_confirmed",
          attempts: 1,
          max_attempts: 8,
          lock_token: lockToken,
        },
      ]),
    );
    const store = createPostgrestNotificationStore({
      supabaseUrl: "https://example.supabase.co/",
      serviceKey: "sb_secret_test",
      fetcher,
    });

    const rows = await store.claim(12, ["email"]);

    expect(fetcher).toHaveBeenCalledOnce();
    const [url, init] = fetcher.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(
      "https://example.supabase.co/rest/v1/rpc/claim_notification_deliveries",
    );
    expect(JSON.parse(String(init.body))).toEqual({
      p_limit: 12,
      p_channels: ["email"],
    });
    expect(new Headers(init.headers).get("apikey")).toBe("sb_secret_test");
    expect(new Headers(init.headers).get("authorization")).toBeNull();
    expect(rows).toEqual([
      {
        id: deliveryId,
        channel: "email",
        recipientRef: guestId,
        templateKey: "reservation_confirmed",
        attempts: 1,
        maxAttempts: 8,
        lockToken,
      },
    ]);
  });

  it("rejects invalid channel allowlists before making a request", async () => {
    const fetcher = vi.fn<typeof fetch>();
    const store = createPostgrestNotificationStore({
      supabaseUrl: "https://example.supabase.co",
      serviceKey: "service-role-key",
      fetcher,
    });

    await expect(store.claim(10, [])).rejects.toThrow(
      "Notification claim request is invalid.",
    );
    await expect(store.claim(10, ["email", "email"])).rejects.toThrow(
      "Notification claim request is invalid.",
    );
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("rejects any database row outside the enabled channel set", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      response([
        {
          id: deliveryId,
          channel: "whatsapp",
          recipient_ref: guestId,
          template_key: "reservation_confirmed",
          attempts: 1,
          max_attempts: 8,
          lock_token: lockToken,
        },
      ]),
    );
    const store = createPostgrestNotificationStore({
      supabaseUrl: "https://example.supabase.co",
      serviceKey: "service-role-key",
      fetcher,
    });

    await expect(store.claim(10, ["email"])).rejects.toThrow(
      "Notification store returned an invalid delivery.",
    );
  });

  it("finishes a delivery using its lease token", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValue(response({ status: "delivered" }));
    const store = createPostgrestNotificationStore({
      supabaseUrl: "https://example.supabase.co",
      serviceKey: "service-role-key",
      fetcher,
    });

    await store.finish({
      deliveryId,
      lockToken,
      outcome: "delivered",
      providerMessageId: "provider-message-1",
    });

    const [url, init] = fetcher.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(
      "https://example.supabase.co/rest/v1/rpc/finish_notification_delivery",
    );
    expect(JSON.parse(String(init.body))).toEqual({
      p_delivery_id: deliveryId,
      p_lock_token: lockToken,
      p_outcome: "delivered",
      p_provider_message_id: "provider-message-1",
      p_error_code: null,
      p_retry_at: null,
    });
  });

  it("treats a lost lease as a failed completion", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValue(response({ error: "lease_lost" }));
    const store = createPostgrestNotificationStore({
      supabaseUrl: "https://example.supabase.co",
      serviceKey: "service-role-key",
      fetcher,
    });

    await expect(
      store.finish({ deliveryId, lockToken, outcome: "delivered" }),
    ).rejects.toThrow("Notification delivery lease could not be completed.");
  });

  it("does not expose provider or database response text in errors", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        new Response("sensitive database detail", { status: 500 }),
      );
    const store = createPostgrestNotificationStore({
      supabaseUrl: "https://example.supabase.co",
      serviceKey: "service-role-key",
      fetcher,
    });

    await expect(store.claim(10, ["email"])).rejects.toThrow(
      "Notification claim service rejected the request.",
    );
  });
});
