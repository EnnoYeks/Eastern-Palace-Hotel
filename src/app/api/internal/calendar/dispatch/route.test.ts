import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

function request(secret = "calendar-worker-secret-with-at-least-32-chars") {
  return new Request("https://hotel.example/api/internal/calendar/dispatch", {
    method: "POST",
    headers: { authorization: "Bearer " + secret },
  });
}

describe("POST /api/internal/calendar/dispatch", () => {
  beforeEach(() => {
    vi.stubEnv("CALENDAR_SYNC_WORKER_ENABLED", "false");
    vi.stubEnv("CALENDAR_SYNC_WORKER_SECRET", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://project.supabase.co");
    vi.stubEnv("SUPABASE_SECRET_KEY", "sb_secret_test_key");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    vi.stubEnv("GOOGLE_CALENDAR_CLIENT_ID", "hotel-client-id");
    vi.stubEnv("GOOGLE_CALENDAR_CLIENT_SECRET", "hotel-client-secret");
    vi.stubEnv(
      "INTEGRATION_ENCRYPTION_KEY",
      Buffer.alloc(32, 7).toString("base64"),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("keeps calendar dispatch disabled by default", async () => {
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);

    const response = await POST(request());

    expect(response.status).toBe(404);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("rejects an invalid worker bearer secret", async () => {
    vi.stubEnv("CALENDAR_SYNC_WORKER_ENABLED", "true");
    vi.stubEnv(
      "CALENDAR_SYNC_WORKER_SECRET",
      "calendar-worker-secret-with-at-least-32-chars",
    );
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);

    const response = await POST(request("wrong-secret"));

    expect(response.status).toBe(401);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("fails closed when provider configuration is incomplete", async () => {
    vi.stubEnv("CALENDAR_SYNC_WORKER_ENABLED", "true");
    vi.stubEnv(
      "CALENDAR_SYNC_WORKER_SECRET",
      "calendar-worker-secret-with-at-least-32-chars",
    );
    vi.stubEnv("GOOGLE_CALENDAR_CLIENT_SECRET", "");
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);

    const response = await POST(request());

    expect(response.status).toBe(503);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("returns idle without external calls when the queue is empty", async () => {
    vi.stubEnv("CALENDAR_SYNC_WORKER_ENABLED", "true");
    vi.stubEnv(
      "CALENDAR_SYNC_WORKER_SECRET",
      "calendar-worker-secret-with-at-least-32-chars",
    );
    const fetcher = vi.fn().mockResolvedValue(
      new Response("[]", {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetcher);

    const response = await POST(request());
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload.status).toBe("completed");
    expect(payload.summary).toEqual({
      claimed: 0,
      synced: 0,
      retried: 0,
      cancelled: 0,
      dead: 0,
      leaseFailures: 0,
    });
    expect(fetcher).toHaveBeenCalledOnce();
    expect(String(fetcher.mock.calls[0][0])).toContain(
      "claim_calendar_sync_items",
    );
  });
});
