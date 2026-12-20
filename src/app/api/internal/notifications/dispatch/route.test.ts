import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";
const { createWhatsAppNotificationAdapter } = vi.hoisted(() => ({
  createWhatsAppNotificationAdapter: vi.fn(),
}));
vi.mock("@/lib/notifications/whatsapp-adapter", () => ({
  createWhatsAppNotificationAdapter,
}));

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("internal notification dispatch route", () => {
  it("stays disabled by default", async () => {
    vi.stubEnv("NOTIFICATION_WORKER_ENABLED", "false");
    const response = await POST(
      new Request("https://hotel.example/api/internal/notifications/dispatch", {
        method: "POST",
      }),
    );

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      error: "Notification dispatch is disabled.",
    });
  });

  it("rejects requests without the configured bearer secret", async () => {
    vi.stubEnv("NOTIFICATION_WORKER_ENABLED", "true");
    vi.stubEnv("NOTIFICATION_WORKER_SECRET", "s".repeat(32));

    const response = await POST(
      new Request("https://hotel.example/api/internal/notifications/dispatch", {
        method: "POST",
        headers: { Authorization: "Bearer incorrect-secret" },
      }),
    );

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "Unauthorized." });
  });

  it("does not initialize the WhatsApp adapter while the outbound kill switch is off", async () => {
    vi.stubEnv("NOTIFICATION_WORKER_ENABLED", "true");
    vi.stubEnv("NOTIFICATION_WORKER_SECRET", "s".repeat(32));
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("SUPABASE_SECRET_KEY", "sb_secret_test");
    vi.stubEnv("WHATSAPP_OUTBOUND_ENABLED", "false");
    const secret = "s".repeat(32);
    const response = await POST(
      new Request("https://hotel.example/api/internal/notifications/dispatch", {
        method: "POST",
        headers: { Authorization: `Bearer ${secret}` },
      }),
    );
    expect(response.status).toBe(200);
    expect(createWhatsAppNotificationAdapter).not.toHaveBeenCalled();
  });

  it("returns idle without claiming rows when no adapters are registered", async () => {
    const secret = "s".repeat(32);
    vi.stubEnv("NOTIFICATION_WORKER_ENABLED", "true");
    vi.stubEnv("NOTIFICATION_WORKER_SECRET", secret);
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("SUPABASE_SECRET_KEY", "sb_secret_test");

    const response = await POST(
      new Request("https://hotel.example/api/internal/notifications/dispatch", {
        method: "POST",
        headers: { Authorization: `Bearer ${secret}` },
      }),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      status: "idle",
      summary: {
        claimed: 0,
        delivered: 0,
        retried: 0,
        suppressed: 0,
        dead: 0,
        leaseFailures: 0,
      },
    });
  });
});
