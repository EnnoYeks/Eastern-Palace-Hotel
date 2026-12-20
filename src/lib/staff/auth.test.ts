import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { requireStaff } from "./auth";

const USER_ID = "d6b7e4e8-9a6f-4b14-ae18-6c9a9d7f10b2";
const PROPERTY_ID = "a6b7e4e8-9a6f-4b14-ae18-6c9a9d7f10b2";

function accessToken(
  role: "aal1" | "aal2",
  amr: { method: string; timestamp: number }[] = [],
) {
  const payload = Buffer.from(
    JSON.stringify({
      sub: USER_ID,
      aal: role,
      exp: Math.floor(Date.now() / 1000) + 3600,
      amr,
    }),
  ).toString("base64url");
  return "header." + payload + ".signature";
}

function mockAuth(role: string) {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ id: USER_ID }), { status: 200 }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify([{ role }]), { status: 200 }),
      ),
  );
}

function request(token: string) {
  return new Request("https://hotel.example/api/admin/integrations/manage", {
    headers: { authorization: "Bearer " + token },
  });
}

describe("requireStaff recent MFA assurance", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://project.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-test-key");
    vi.stubEnv("SUPABASE_SECRET_KEY", "sb_secret_test_key");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    vi.stubEnv("RESERVATION_PROPERTY_ID", PROPERTY_ID);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("allows an owner with a recent TOTP assurance method", async () => {
    const now = Math.floor(Date.now() / 1000);
    mockAuth("owner");

    const result = await requireStaff(
      request(accessToken("aal2", [{ method: "totp", timestamp: now - 60 }])),
      { maxMfaAgeSeconds: 300 },
    );

    expect(result.staff).toMatchObject({
      userId: USER_ID,
      propertyId: PROPERTY_ID,
      role: "owner",
    });
  });

  it("rejects an owner whose last TOTP verification is stale", async () => {
    const now = Math.floor(Date.now() / 1000);
    mockAuth("owner");

    const result = await requireStaff(
      request(accessToken("aal2", [{ method: "totp", timestamp: now - 301 }])),
      { maxMfaAgeSeconds: 300 },
    );

    expect(result.response?.status).toBe(403);
  });

  it("rejects an AAL2 token without a TOTP assurance timestamp", async () => {
    mockAuth("manager");

    const result = await requireStaff(
      request(
        accessToken("aal2", [
          { method: "password", timestamp: Date.now() / 1000 },
        ]),
      ),
      { maxMfaAgeSeconds: 300 },
    );

    expect(result.response?.status).toBe(403);
  });

  it("does not accept a future TOTP timestamp", async () => {
    const now = Math.floor(Date.now() / 1000);
    mockAuth("owner");

    const result = await requireStaff(
      request(accessToken("aal2", [{ method: "totp", timestamp: now + 60 }])),
      { maxMfaAgeSeconds: 300 },
    );

    expect(result.response?.status).toBe(403);
  });

  it("does not require the management MFA freshness window for reception", async () => {
    mockAuth("reception");

    const result = await requireStaff(request(accessToken("aal1")), {
      maxMfaAgeSeconds: 300,
    });

    expect(result.staff?.role).toBe("reception");
  });
});
