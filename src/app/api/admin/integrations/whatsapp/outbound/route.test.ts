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
function request(action: "enable" | "disable") {
  return new Request(
    "https://hotel.example/api/admin/integrations/whatsapp/outbound",
    {
      method: "POST",
      headers: {
        origin: "https://hotel.example",
        "content-type": "application/json",
      },
      body: JSON.stringify({ action }),
    },
  );
}

describe("WhatsApp outbound management", () => {
  beforeEach(() => {
    hasSameOrigin.mockReset().mockReturnValue(true);
    requireStaff.mockReset().mockResolvedValue({ staff: owner });
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://project.supabase.co");
    vi.stubEnv("SUPABASE_SECRET_KEY", "sb_secret_synthetic");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    vi.stubEnv("WHATSAPP_OUTBOUND_ENABLED", "false");
    vi.stubEnv("WHATSAPP_CONSENT_NOTICE_APPROVED", "false");
    vi.stubEnv("WHATSAPP_CONSENT_NOTICE_VERSION", "");
    vi.stubEnv("WHATSAPP_CONSENT_NOTICE_TEXT", "");
    vi.stubEnv("NOTIFICATION_WORKER_ENABLED", "false");
    vi.stubEnv("NOTIFICATION_WORKER_SECRET", "");
    vi.stubEnv("WHATSAPP_API_VERSION", "v27.0");
    vi.stubEnv(
      "INTEGRATION_ENCRYPTION_KEY",
      Buffer.alloc(32, 7).toString("base64"),
    );
    vi.stubGlobal("fetch", vi.fn());
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("does not allow enabling before server and privacy approval gates are set", async () => {
    const response = await POST(request("enable"));
    expect(response.status).toBe(409);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("allows owners to pause outbound messaging even when the safety switch is off", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(JSON.stringify({ status: "updated", enabled: false }), {
        status: 200,
      }),
    );
    const response = await POST(request("disable"));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, enabled: false });
    expect(requireStaff).toHaveBeenCalledWith(expect.any(Request), {
      maxMfaAgeSeconds: 300,
    });
  });

  it("requires owner or manager with fresh MFA", async () => {
    requireStaff.mockResolvedValue({ staff: { ...owner, role: "reception" } });
    const response = await POST(request("disable"));
    expect(response.status).toBe(403);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("enables only through the service-only control RPC", async () => {
    vi.stubEnv("WHATSAPP_OUTBOUND_ENABLED", "true");
    vi.stubEnv("WHATSAPP_CONSENT_NOTICE_APPROVED", "true");
    vi.stubEnv("WHATSAPP_CONSENT_NOTICE_VERSION", "hotel-privacy-v1");
    vi.stubEnv(
      "WHATSAPP_CONSENT_NOTICE_TEXT",
      "Approved synthetic notice text for test only.",
    );
    vi.stubEnv("NOTIFICATION_WORKER_ENABLED", "true");
    vi.stubEnv("NOTIFICATION_WORKER_SECRET", "s".repeat(32));
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(JSON.stringify({ status: "updated", enabled: true }), {
        status: 200,
      }),
    );
    const response = await POST(request("enable"));
    expect(response.status).toBe(200);
    expect(String(vi.mocked(fetch).mock.calls[0][0])).toContain(
      "manage_whatsapp_outbound_delivery",
    );
    expect(
      JSON.parse(String(vi.mocked(fetch).mock.calls[0][1]?.body)),
    ).toMatchObject({
      p_property_id: owner.propertyId,
      p_actor_user_id: owner.userId,
      p_action: "enable",
    });
  });
});
