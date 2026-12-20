import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";
import { POST } from "./route";

const { hasSameOrigin, requireStaff } = vi.hoisted(() => ({
  hasSameOrigin: vi.fn(),
  requireStaff: vi.fn(),
}));

vi.mock("@/lib/staff/auth", () => ({ hasSameOrigin, requireStaff }));

const owner = {
  userId: "d6b7e4e8-9a6f-4b14-ae18-6c9a9d7f10b2",
  propertyId: "a6b7e4e8-9a6f-4b14-ae18-6c9a9d7f10b2",
  role: "owner" as const,
};

function makeRequest(body: unknown) {
  return new Request("https://hotel.example/api/admin/integrations/manage", {
    method: "POST",
    headers: {
      origin: "https://hotel.example",
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
  });
}

function mockRpc(result: unknown, status = 200) {
  const fetcher = vi.fn().mockResolvedValue(
    new Response(JSON.stringify(result), {
      status,
      headers: { "Content-Type": "application/json" },
    }),
  );
  vi.stubGlobal("fetch", fetcher);
  return fetcher;
}

describe("POST /api/admin/integrations/manage", () => {
  beforeEach(() => {
    hasSameOrigin.mockReset();
    requireStaff.mockReset();
    hasSameOrigin.mockReturnValue(true);
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://project.supabase.co");
    vi.stubEnv("SUPABASE_SECRET_KEY", "sb_secret_test_key");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    vi.stubGlobal("fetch", vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("rejects cross-origin requests before authentication or database access", async () => {
    hasSameOrigin.mockReturnValue(false);

    const response = await POST(
      makeRequest({ providerKey: "email", action: "disable" }),
    );

    expect(response.status).toBe(403);
    expect(requireStaff).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("returns the staff authentication response when fresh MFA is missing", async () => {
    const authResponse = NextResponse.json(
      { error: "Re-verify your authenticator before changing integrations." },
      { status: 403 },
    );
    requireStaff.mockResolvedValue({ response: authResponse });

    const response = await POST(
      makeRequest({ providerKey: "email", action: "disable" }),
    );

    expect(response).toBe(authResponse);
    expect(requireStaff).toHaveBeenCalledWith(expect.any(Request), {
      maxMfaAgeSeconds: 300,
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("rejects reception users", async () => {
    requireStaff.mockResolvedValue({
      staff: { ...owner, role: "reception" },
    });

    const response = await POST(
      makeRequest({ providerKey: "email", action: "disable" }),
    );

    expect(response.status).toBe(403);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("rejects unsupported provider actions", async () => {
    requireStaff.mockResolvedValue({ staff: owner });

    const response = await POST(
      makeRequest({ providerKey: "email", action: "connect" }),
    );

    expect(response.status).toBe(400);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("calls the server-only audited RPC with property and actor scope", async () => {
    requireStaff.mockResolvedValue({ staff: owner });
    const fetcher = mockRpc({ status: "disabled" });

    const response = await POST(
      makeRequest({ providerKey: "google_calendar", action: "disable" }),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      ok: true,
      status: "disabled",
    });
    expect(fetcher).toHaveBeenCalledWith(
      "https://project.supabase.co/rest/v1/rpc/manage_integration_connection",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          p_property_id: owner.propertyId,
          p_actor_user_id: owner.userId,
          p_provider_key: "google_calendar",
          p_action: "disable",
        }),
      }),
    );
  });

  it("reports missing provider links without pretending the action succeeded", async () => {
    requireStaff.mockResolvedValue({ staff: owner });
    mockRpc({ error: "not_connected" });

    const response = await POST(
      makeRequest({ providerKey: "email", action: "disconnect" }),
    );

    expect(response.status).toBe(409);
  });

  it("fails closed when the database RPC is unavailable", async () => {
    requireStaff.mockResolvedValue({ staff: owner });
    mockRpc({ message: "private provider response" }, 503);

    const response = await POST(
      makeRequest({ providerKey: "email", action: "disable" }),
    );

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toEqual({
      error: "The integration action could not be completed.",
    });
  });
});
