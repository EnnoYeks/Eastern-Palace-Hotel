import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";
import { GET } from "./route";

const { requireStaff } = vi.hoisted(() => ({
  requireStaff: vi.fn(),
}));

vi.mock("@/lib/staff/auth", () => ({ requireStaff }));

const owner = {
  userId: "d6b7e4e8-9a6f-4b14-ae18-6c9a9d7f10b2",
  propertyId: "d6b7e4e8-9a6f-4b14-ae18-6c9a9d7f10b2",
  role: "owner" as const,
};

function mockRegistryFetch(
  registry: unknown[] = [],
  audit: unknown[] = [],
  status = 200,
) {
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(
      new Response(JSON.stringify(registry), {
        status,
        headers: { "Content-Type": "application/json" },
      }),
    )
    .mockResolvedValueOnce(
      new Response(JSON.stringify(audit), {
        status,
        headers: { "Content-Type": "application/json" },
      }),
    )
    .mockResolvedValueOnce(
      new Response(JSON.stringify([]), {
        status,
        headers: { "Content-Type": "application/json" },
      }),
    )
    .mockResolvedValueOnce(
      new Response(JSON.stringify([]), {
        status,
        headers: { "Content-Type": "application/json" },
      }),
    );
  vi.stubGlobal("fetch", fetcher);
  return fetcher;
}

describe("GET /api/admin/integrations", () => {
  beforeEach(() => {
    requireStaff.mockReset();
    vi.stubGlobal("fetch", vi.fn());
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://project.supabase.co");
    vi.stubEnv("SUPABASE_SECRET_KEY", "sb_secret_test_key");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    vi.stubEnv("GOOGLE_CALENDAR_CLIENT_ID", "");
    vi.stubEnv("GOOGLE_CALENDAR_CLIENT_SECRET", "");
    vi.stubEnv("GOOGLE_CALENDAR_REDIRECT_URI", "");
    vi.stubEnv("INTEGRATION_ENCRYPTION_KEY", "");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://hotel.example");
    vi.stubEnv("CALENDAR_SYNC_WORKER_ENABLED", "false");
    vi.stubEnv("CALENDAR_SYNC_WORKER_SECRET", "");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("returns the verified authentication response when staff access fails", async () => {
    const response = NextResponse.json(
      { error: "Sign in to continue." },
      { status: 401 },
    );
    requireStaff.mockResolvedValue({ response });

    const result = await GET(
      new Request("https://hotel.example/api/admin/integrations"),
    );

    expect(result).toBe(response);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("restricts integration visibility to owners and managers", async () => {
    requireStaff.mockResolvedValue({
      staff: { ...owner, role: "reception" },
    });

    const response = await GET(
      new Request("https://hotel.example/api/admin/integrations"),
    );

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toMatchObject({
      error: "Only hotel owners and managers can view integrations.",
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("returns safe disconnected defaults when the registry has no rows", async () => {
    requireStaff.mockResolvedValue({ staff: owner });
    const fetcher = mockRegistryFetch();

    const response = await GET(
      new Request("https://hotel.example/api/admin/integrations"),
    );
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(payload.integrations).toHaveLength(3);
    expect(
      payload.integrations.every(
        (item: { status: string }) => item.status === "not_connected",
      ),
    ).toBe(true);
    expect(payload.auditEvents).toEqual([]);
    expect(payload.notificationEngine).toMatchObject({
      adapterCount: 0,
      dispatchEnabled: false,
    });
    expect(payload.controlsAvailable).toBe(true);
    expect(payload.connectionActions.googleCalendarConnectReady).toBe(false);
    expect(payload.connectionActions.calendarSyncWorkerReady).toBe(false);
    expect(payload.whatsappOutboundEnabled).toBe(false);
    expect(payload.connectionActions.whatsappOutboundReady).toBe(false);
    expect(fetcher).toHaveBeenCalledTimes(4);
    expect(String(fetcher.mock.calls[0][0])).toContain(
      "property_id=eq." + owner.propertyId,
    );
  });

  it("reflects verified registry state and safe audit events without exposing secrets", async () => {
    requireStaff.mockResolvedValue({ staff: owner });
    mockRegistryFetch(
      [
        {
          provider_key: "google_calendar",
          status: "connected",
          account_label: "Hotel operations calendar",
          last_verified_at: "2026-12-20T10:00:00.000Z",
          last_error_code: null,
        },
      ],
      [
        {
          id: "9a7d6d70-2a32-4e1a-94ac-9d2f47a0a6e1",
          provider_key: "google_calendar",
          action: "connection_verified",
          outcome: "success",
          safe_error_code: null,
          created_at: "2026-12-20T10:00:00.000Z",
        },
      ],
    );

    const response = await GET(
      new Request("https://hotel.example/api/admin/integrations"),
    );
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload.integrations).toContainEqual(
      expect.objectContaining({
        id: "google_calendar",
        status: "connected",
        accountLabel: "Hotel operations calendar",
      }),
    );
    expect(payload.auditEvents).toContainEqual(
      expect.objectContaining({
        provider: "google_calendar",
        action: "connection_verified",
        outcome: "success",
      }),
    );
    expect(JSON.stringify(payload)).not.toMatch(
      /access_token|refresh_token|client_secret|guest@example/i,
    );
  });

  it("fails closed when the registry cannot be read", async () => {
    requireStaff.mockResolvedValue({ staff: owner });
    mockRegistryFetch([], [], 503);

    const response = await GET(
      new Request("https://hotel.example/api/admin/integrations"),
    );

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toMatchObject({
      error: "Integration status is temporarily unavailable.",
    });
  });

  it("allows managers with verified staff access", async () => {
    requireStaff.mockResolvedValue({
      staff: { ...owner, role: "manager" },
    });
    mockRegistryFetch();

    const response = await GET(
      new Request("https://hotel.example/api/admin/integrations"),
    );

    expect(response.status).toBe(200);
  });
});
