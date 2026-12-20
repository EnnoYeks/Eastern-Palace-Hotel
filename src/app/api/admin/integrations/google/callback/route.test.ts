import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";

const { requireStaff } = vi.hoisted(() => ({
  requireStaff: vi.fn(),
}));

vi.mock("@/lib/staff/auth", () => ({ requireStaff }));

const owner = {
  userId: "d6b7e4e8-9a6f-4b14-ae18-6c9a9d7f10b2",
  propertyId: "a6b7e4e8-9a6f-4b14-ae18-6c9a9d7f10b2",
  role: "owner" as const,
};
const STATE = "state-value-from-oauth-start";
const VERIFIER = "pkce-verifier-from-oauth-start";

function callback(extra = "") {
  return new Request(
    "https://hotel.example/api/admin/integrations/google/callback?state=" +
      STATE +
      extra,
    {
      headers: {
        cookie:
          "eph_google_oauth_state=" +
          STATE +
          "; eph_google_oauth_verifier=" +
          VERIFIER,
      },
    },
  );
}

function jsonResponse(value: unknown, status = 200) {
  return new Response(JSON.stringify(value), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("GET /api/admin/integrations/google/callback", () => {
  beforeEach(() => {
    requireStaff.mockReset();
    requireStaff.mockResolvedValue({ staff: owner });
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://hotel.example");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://project.supabase.co");
    vi.stubEnv("SUPABASE_SECRET_KEY", "sb_secret_test_key");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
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
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("rejects a missing or mismatched OAuth state before any network call", async () => {
    vi.stubGlobal("fetch", vi.fn());

    const response = await GET(
      new Request(
        "https://hotel.example/api/admin/integrations/google/callback?state=attacker",
        {
          headers: {
            cookie:
              "eph_google_oauth_state=" +
              STATE +
              "; eph_google_oauth_verifier=" +
              VERIFIER,
          },
        },
      ),
    );

    expect(response.headers.get("location")).toContain("google=state_invalid");
    expect(fetch).not.toHaveBeenCalled();
    expect(requireStaff).not.toHaveBeenCalled();
  });

  it("handles a denied consent response without exchanging tokens", async () => {
    vi.stubGlobal("fetch", vi.fn());

    const response = await GET(callback("&error=access_denied"));

    expect(response.headers.get("location")).toContain("google=consent_denied");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("requires fresh owner or manager MFA again at the callback", async () => {
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    requireStaff.mockResolvedValue({
      response: new Response("reauth required", { status: 403 }),
    });

    const response = await GET(callback("&code=authorization-code"));

    expect(response.headers.get("location")).toContain(
      "google=reauth_required",
    );
    expect(requireStaff).toHaveBeenCalledWith(expect.any(Request), {
      maxMfaAgeSeconds: 300,
    });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("refuses to connect when Google does not return offline refresh access", async () => {
    const fetcher = vi.fn().mockResolvedValue(
      jsonResponse({
        access_token: "synthetic-access-token",
        scope:
          "openid email https://www.googleapis.com/auth/calendar.events.owned",
        token_type: "Bearer",
      }),
    );
    vi.stubGlobal("fetch", fetcher);

    const response = await GET(callback("&code=authorization-code"));

    expect(response.headers.get("location")).toContain(
      "google=required_scope_missing",
    );
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("verifies Google identity and calendar access, then stores only an encrypted refresh token", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({
          access_token: "synthetic-access-token",
          refresh_token: "synthetic-refresh-token",
          scope:
            "openid email https://www.googleapis.com/auth/calendar.events.owned",
          token_type: "Bearer",
          expires_in: 3600,
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          email: "hotel-owner@example.com",
          email_verified: true,
        }),
      )
      .mockResolvedValueOnce(jsonResponse({ items: [] }))
      .mockResolvedValueOnce(jsonResponse({ status: "connected" }));
    vi.stubGlobal("fetch", fetcher);

    const response = await GET(callback("&code=authorization-code"));
    const location = response.headers.get("location") || "";
    const rpcCall = fetcher.mock.calls[3];
    const rpcBody = JSON.parse(rpcCall[1].body as string);

    expect(response.status).toBe(307);
    expect(location).toContain("google=connected");
    expect(fetcher).toHaveBeenCalledTimes(4);
    expect(rpcCall[0]).toBe(
      "https://project.supabase.co/rest/v1/rpc/complete_google_calendar_connection",
    );
    expect(rpcBody).toMatchObject({
      p_property_id: owner.propertyId,
      p_actor_user_id: owner.userId,
      p_account_email: "hotel-owner@example.com",
      p_calendar_id: "primary",
      p_key_version: 1,
    });
    expect(rpcBody.p_ciphertext_base64).not.toContain(
      "synthetic-refresh-token",
    );
    expect(JSON.stringify(rpcBody)).not.toContain("synthetic-access-token");
    expect(response.headers.getSetCookie().join("; ")).toContain("Max-Age=0");
  });
});
