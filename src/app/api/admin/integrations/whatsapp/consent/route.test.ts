import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET, POST } from "./route";

const { hasSameOrigin, requireStaff } = vi.hoisted(() => ({
  hasSameOrigin: vi.fn(),
  requireStaff: vi.fn(),
}));

vi.mock("@/lib/staff/auth", () => ({ hasSameOrigin, requireStaff }));

const staff = {
  userId: "d6b7e4e8-9a6f-4b14-ae18-6c9a9d7f10b2",
  propertyId: "a6b7e4e8-9a6f-4b14-ae18-6c9a9d7f10b2",
  role: "reception" as const,
};

function request(
  body: unknown = {
    waId: "256700000000",
    consentConfirmed: true,
    noticeVersion: "hotel-wa-v1",
  },
) {
  return new Request(
    "https://hotel.example/api/admin/integrations/whatsapp/consent",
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

describe("POST /api/admin/integrations/whatsapp/consent", () => {
  beforeEach(() => {
    hasSameOrigin.mockReset().mockReturnValue(true);
    requireStaff.mockReset().mockResolvedValue({ staff });
    vi.stubEnv("WHATSAPP_CONSENT_NOTICE_APPROVED", "true");
    vi.stubEnv("WHATSAPP_CONSENT_NOTICE_VERSION", "hotel-wa-v1");
    vi.stubEnv(
      "WHATSAPP_CONSENT_NOTICE_TEXT",
      "Synthetic approved notice text for unit tests only.",
    );
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://project.supabase.co");
    vi.stubEnv("SUPABASE_SECRET_KEY", "sb_secret_synthetic");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    vi.stubGlobal("fetch", vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("returns only the exact approved notice and version to staff", async () => {
    const response = await GET(
      new Request(
        "https://hotel.example/api/admin/integrations/whatsapp/consent",
      ),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      notice: "Synthetic approved notice text for unit tests only.",
      version: "hotel-wa-v1",
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("fails closed when no approved notice text exists", async () => {
    vi.stubEnv("WHATSAPP_CONSENT_NOTICE_TEXT", "");
    const response = await GET(
      new Request(
        "https://hotel.example/api/admin/integrations/whatsapp/consent",
      ),
    );
    expect(response.status).toBe(503);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("rejects cross-origin requests", async () => {
    hasSameOrigin.mockReturnValue(false);
    const response = await POST(request());
    expect(response.status).toBe(403);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("fails closed until the hotel approves a notice", async () => {
    vi.stubEnv("WHATSAPP_CONSENT_NOTICE_APPROVED", "false");
    const response = await POST(request());
    expect(response.status).toBe(503);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("requires explicit guest confirmation and a valid WhatsApp number", async () => {
    const response = await POST(
      request({ waId: "bad", consentConfirmed: false }),
    );
    expect(response.status).toBe(400);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("rejects a stale notice version before writing consent", async () => {
    const response = await POST(
      request({
        waId: "256700000000",
        consentConfirmed: true,
        noticeVersion: "old-version",
      }),
    );
    expect(response.status).toBe(409);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("records the staff attestation and approved notice version", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ status: "opted_in" }), { status: 200 }),
      );
    vi.stubGlobal("fetch", fetcher);
    const response = await POST(request());
    expect(response.status).toBe(200);
    expect(requireStaff).toHaveBeenCalledWith(expect.any(Request), {
      maxMfaAgeSeconds: 300,
    });
    expect(String(fetcher.mock.calls[0][0])).toContain(
      "record_whatsapp_contact_consent",
    );
    expect(JSON.parse(String(fetcher.mock.calls[0][1].body))).toEqual({
      p_property_id: staff.propertyId,
      p_actor_user_id: staff.userId,
      p_wa_id: "256700000000",
      p_consent_text_version: "hotel-wa-v1",
    });
  });
});
