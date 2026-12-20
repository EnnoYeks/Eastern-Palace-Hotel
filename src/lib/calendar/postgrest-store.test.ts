import { describe, expect, it, vi } from "vitest";
import { createPostgrestCalendarSyncStore } from "./postgrest-store";

const itemId = "10000000-0000-4000-8000-000000000001";
const propertyId = "10000000-0000-4000-8000-000000000002";
const lockToken = "10000000-0000-4000-8000-000000000003";
const event = {
  id: "eph10000000000040008000000000000001",
  summary: "Reserved stay",
  visibility: "private",
  transparency: "opaque",
  start: { date: "2026-12-20", timeZone: "Africa/Kampala" },
  end: { date: "2026-12-22", timeZone: "Africa/Kampala" },
};

function response(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("PostgREST calendar sync store", () => {
  it("claims property-scoped queue rows and maps leases", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      response([
        {
          id: itemId,
          property_id: propertyId,
          attempts: 1,
          max_attempts: 8,
          lock_token: lockToken,
        },
      ]),
    );
    const store = createPostgrestCalendarSyncStore({
      supabaseUrl: "https://example.supabase.co/",
      serviceKey: "sb_secret_test",
      fetcher,
    });

    const rows = await store.claim(10);

    expect(rows).toEqual([
      {
        id: itemId,
        propertyId,
        attempts: 1,
        maxAttempts: 8,
        lockToken,
      },
    ]);
    const [url, init] = fetcher.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(
      "https://example.supabase.co/rest/v1/rpc/claim_calendar_sync_items",
    );
    expect(JSON.parse(String(init.body))).toEqual({ p_limit: 10 });
    expect(new Headers(init.headers).get("authorization")).toBeNull();
  });

  it("rejects malformed queue leases", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValue(response([{ id: itemId, property_id: propertyId }]));
    const store = createPostgrestCalendarSyncStore({
      supabaseUrl: "https://example.supabase.co",
      serviceKey: "service-role-key",
      fetcher,
    });

    await expect(store.claim(10)).rejects.toThrow(
      "Calendar sync store returned an invalid lease.",
    );
  });

  it("loads the lease-bound privacy-minimised event payload", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(response(event));
    const store = createPostgrestCalendarSyncStore({
      supabaseUrl: "https://example.supabase.co",
      serviceKey: "service-role-key",
      fetcher,
    });

    await expect(store.getPayload(itemId, lockToken)).resolves.toEqual(event);
    const [url, init] = fetcher.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(
      "https://example.supabase.co/rest/v1/rpc/get_calendar_sync_payload",
    );
    expect(JSON.parse(String(init.body))).toEqual({
      p_item_id: itemId,
      p_lock_token: lockToken,
    });
  });

  it("reads only the encrypted secret envelope for the matching property", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      response([
        {
          ciphertext_base64: "c2VjcmV0",
          iv_base64: "MTIzNDU2Nzg5MDEy",
          auth_tag_base64: "MTIzNDU2Nzg5MDEyMzQ1Ng==",
          key_version: 1,
        },
      ]),
    );
    const store = createPostgrestCalendarSyncStore({
      supabaseUrl: "https://example.supabase.co",
      serviceKey: "service-role-key",
      fetcher,
    });

    const secret = await store.getSecrets(propertyId);
    const [url] = fetcher.mock.calls[0] as [string, RequestInit];
    expect(url).toContain("integration_secrets?");
    expect(url).toContain("property_id=eq." + propertyId);
    expect(url).toContain("provider_key=eq.google_calendar");
    expect(secret).toMatchObject({
      ciphertextBase64: "c2VjcmV0",
      keyVersion: 1,
    });
  });

  it("marks a provider connection as requiring attention", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValue(response({ status: "error" }));
    const store = createPostgrestCalendarSyncStore({
      supabaseUrl: "https://example.supabase.co",
      serviceKey: "service-role-key",
      fetcher,
    });

    await store.markConnectionError(propertyId, "reauthorization_required");
    const [url, init] = fetcher.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(
      "https://example.supabase.co/rest/v1/rpc/mark_google_calendar_connection_error",
    );
    expect(JSON.parse(String(init.body))).toEqual({
      p_property_id: propertyId,
      p_error_code: "reauthorization_required",
    });
  });

  it("finishes a sync item with its lease token", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValue(response({ status: "synced" }));
    const store = createPostgrestCalendarSyncStore({
      supabaseUrl: "https://example.supabase.co",
      serviceKey: "service-role-key",
      fetcher,
    });

    await store.finish({
      itemId,
      lockToken,
      outcome: "synced",
      providerEventId: event.id,
    });

    const [url, init] = fetcher.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(
      "https://example.supabase.co/rest/v1/rpc/finish_calendar_sync_item",
    );
    expect(JSON.parse(String(init.body))).toEqual({
      p_item_id: itemId,
      p_lock_token: lockToken,
      p_outcome: "synced",
      p_provider_event_id: event.id,
      p_error_code: null,
      p_retry_at: null,
    });
  });

  it("does not expose database response bodies in errors", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        new Response("private database details", { status: 500 }),
      );
    const store = createPostgrestCalendarSyncStore({
      supabaseUrl: "https://example.supabase.co",
      serviceKey: "service-role-key",
      fetcher,
    });

    await expect(store.claim(10)).rejects.toThrow(
      "Calendar sync service rejected the request.",
    );
  });
});
