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

function request() {
  return new Request(
    "https://hotel.example/api/admin/integrations/google/start",
    {
      method: "POST",
      headers: {
        origin: "https://hotel.example",
        "content-type": "application/json",
      },
      body: "{}",
    },
  );
}

describe("POST /api/admin/integrations/google/start", () => {
  beforeEach(() => {
    hasSameOrigin.mockReset();
    requireStaff.mockReset();
    hasSameOrigin.mockReturnValue(true);
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://hotel.example");
    vi.stubEnv("GOOGLE_CALENDAR_CLIENT_ID", "");
    vi.stubEnv("GOOGLE_CALENDAR_CLIENT_SECRET", "");
    vi.stubEnv("GOOGLE_CALENDAR_REDIRECT_URI", "");
    vi.stubEnv("INTEGRATION_ENCRYPTION_KEY", "");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("rejects cross-origin requests before staff authentication", async () => {
    hasSameOrigin.mockReturnValue(false);

    const response = await POST(request());

    expect(response.status).toBe(403);
    expect(requireStaff).not.toHaveBeenCalled();
  });

  it("requires fresh management MFA", async () => {
    const authResponse = NextResponse.json(
      { error: "Re-verify your authenticator before changing integrations." },
      { status: 403 },
    );
    requireStaff.mockResolvedValue({ response: authResponse });

    const response = await POST(request());

    expect(response).toBe(authResponse);
    expect(requireStaff).toHaveBeenCalledWith(expect.any(Request), {
      maxMfaAgeSeconds: 300,
    });
  });

  it("rejects reception users", async () => {
    requireStaff.mockResolvedValue({
      staff: { ...owner, role: "reception" },
    });

    const response = await POST(request());

    expect(response.status).toBe(403);
  });

  it("keeps OAuth unavailable until owner-controlled setup is configured", async () => {
    requireStaff.mockResolvedValue({ staff: owner });

    const response = await POST(request());

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toMatchObject({
      error: "Google Calendar connection is not configured or approved.",
    });
  });

  it("rejects a redirect URI outside the configured site callback", async () => {
    requireStaff.mockResolvedValue({ staff: owner });
    vi.stubEnv("GOOGLE_CALENDAR_CLIENT_ID", "client-id");
    vi.stubEnv("GOOGLE_CALENDAR_CLIENT_SECRET", "client-secret");
    vi.stubEnv(
      "GOOGLE_CALENDAR_REDIRECT_URI",
      "https://attacker.example/callback",
    );
    vi.stubEnv(
      "INTEGRATION_ENCRYPTION_KEY",
      Buffer.alloc(32, 7).toString("base64"),
    );

    const response = await POST(request());

    expect(response.status).toBe(503);
  });

  it("creates a PKCE authorization URL and short-lived HttpOnly state cookies", async () => {
    requireStaff.mockResolvedValue({ staff: owner });
    vi.stubEnv("GOOGLE_CALENDAR_CLIENT_ID", "hotel-client-id");
    vi.stubEnv("GOOGLE_CALENDAR_CLIENT_SECRET", "hotel-client-secret");
    vi.stubEnv(
      "GOOGLE_CALENDAR_REDIRECT_URI",
      "https://hotel.example/api/admin/integrations/google/callback",
    );
    vi.stubEnv(
      "INTEGRATION_ENCRYPTION_KEY",
      Buffer.alloc(32, 7).toString("base64"),
    );

    const response = await POST(request());
    const payload = await response.json();
    const authorizationUrl = new URL(payload.authorizationUrl);

    expect(response.status).toBe(200);
    expect(authorizationUrl.origin).toBe("https://accounts.google.com");
    expect(authorizationUrl.searchParams.get("client_id")).toBe(
      "hotel-client-id",
    );
    expect(authorizationUrl.searchParams.get("code_challenge_method")).toBe(
      "S256",
    );
    expect(authorizationUrl.searchParams.get("access_type")).toBe("offline");
    expect(authorizationUrl.searchParams.get("prompt")).toBe("consent");
    expect(authorizationUrl.searchParams.get("scope")).toContain(
      "calendar.events.owned",
    );
    expect(payload.authorizationUrl).not.toContain("hotel-client-secret");
    const cookies = response.headers.getSetCookie().join("; ");
    expect(cookies).toContain("eph_google_oauth_state=");
    expect(cookies).toContain("eph_google_oauth_verifier=");
    expect(cookies).toContain("HttpOnly");
    expect(cookies).toContain("SameSite=lax");
    expect(cookies).toContain("Max-Age=600");
  });
});
