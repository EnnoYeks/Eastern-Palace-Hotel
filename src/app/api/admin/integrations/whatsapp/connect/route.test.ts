import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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

function request(
  body: unknown = {
    accessToken: "synthetic-meta-access-token-long-enough",
    phoneNumberId: "123456789",
    businessAccountId: "987654321",
  },
) {
  return new Request(
    "https://hotel.example/api/admin/integrations/whatsapp/connect",
    {
      method: "POST",
      headers: {
        origin: "https://hotel.example",
        "content-type": "application/json",
      },
      body: JSON.stringify(body),
    },
  );
}

describe("POST /api/admin/integrations/whatsapp/connect", () => {
  beforeEach(() => {
    hasSameOrigin.mockReset();
    requireStaff.mockReset();
    hasSameOrigin.mockReturnValue(true);
    requireStaff.mockResolvedValue({ staff: owner });
    vi.stubEnv("WHATSAPP_API_VERSION", "v27.0");
    vi.stubEnv(
      "INTEGRATION_ENCRYPTION_KEY",
      Buffer.alloc(32, 7).toString("base64"),
    );
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://database.example");
    vi.stubEnv("SUPABASE_SECRET_KEY", "sb_secret_test_key");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    vi.stubGlobal("fetch", vi.fn());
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
    expect(fetch).not.toHaveBeenCalled();
  });

  it("requires fresh MFA and an owner or manager role", async () => {
    requireStaff.mockResolvedValue({ staff: { ...owner, role: "reception" } });
    const response = await POST(request());
    expect(response.status).toBe(403);
    expect(requireStaff).toHaveBeenCalledWith(expect.any(Request), {
      maxMfaAgeSeconds: 300,
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("rejects malformed credentials without calling Meta", async () => {
    const response = await POST(
      request({ accessToken: "short", phoneNumberId: "bad id" }),
    );
    expect(response.status).toBe(400);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("verifies the Meta phone identity and persists only an encrypted secret envelope", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            id: "123456789",
            verified_name: "Eastern Palace",
            display_phone_number: "+256700000000",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ data: [{ id: "123456789" }] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ status: "connected" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      );
    vi.stubGlobal("fetch", fetcher);

    const response = await POST(request());
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload).toMatchObject({
      ok: true,
      status: "connected",
      accountLabel: "Eastern Palace",
    });
    expect(fetcher).toHaveBeenCalledTimes(3);
    const metaCall = fetcher.mock.calls[0];
    expect(String(metaCall[0])).toContain("graph.facebook.com/v27.0/123456789");
    expect(new Headers(metaCall[1]?.headers).get("Authorization")).toBe(
      "Bearer synthetic-meta-access-token-long-enough",
    );
    const businessCall = fetcher.mock.calls[1];
    expect(String(businessCall[0])).toContain(
      "graph.facebook.com/v27.0/987654321/phone_numbers",
    );
    expect(new Headers(businessCall[1]?.headers).get("Authorization")).toBe(
      "Bearer synthetic-meta-access-token-long-enough",
    );
    const saveCall = fetcher.mock.calls[2];
    expect(String(saveCall[0])).toContain(
      "complete_whatsapp_business_connection",
    );
    const savedBody = JSON.parse(String(saveCall[1]?.body));
    expect(savedBody.p_property_id).toBe(owner.propertyId);
    expect(savedBody.p_business_account_id).toBe("987654321");
    expect(savedBody.p_ciphertext_base64).toBeTruthy();
    expect(savedBody.p_ciphertext_base64).not.toContain(
      "synthetic-meta-access-token",
    );
    expect(saveCall[1].body).not.toContain(
      "synthetic-meta-access-token-long-enough",
    );
  });

  it("rejects a phone number that is not attached to the supplied business account", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ id: "123456789" }), { status: 200 }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ data: [{ id: "different-number" }] }), {
          status: 200,
        }),
      );
    vi.stubGlobal("fetch", fetcher);
    const response = await POST(request());
    expect(response.status).toBe(422);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("does not persist credentials when Meta rejects verification", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(new Response("{}", { status: 401 }));
    const response = await POST(request());
    expect(response.status).toBe(422);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
