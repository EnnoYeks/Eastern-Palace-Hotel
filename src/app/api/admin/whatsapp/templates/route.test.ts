import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET, POST } from "./route";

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
function request(body?: unknown) {
  return new Request("https://hotel.example/api/admin/whatsapp/templates", {
    method: "POST",
    headers: {
      origin: "https://hotel.example",
      "content-type": "application/json",
    },
    body: JSON.stringify(
      body ?? {
        templateName: "reservation_confirmed",
        languageCode: "en_US",
        category: "utility",
        purpose: "Tell a guest that staff confirmed a reservation.",
        parameterCount: 2,
      },
    ),
  });
}

describe("WhatsApp template registry", () => {
  beforeEach(() => {
    hasSameOrigin.mockReset().mockReturnValue(true);
    requireStaff.mockReset().mockResolvedValue({ staff: owner });
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://project.supabase.co");
    vi.stubEnv("SUPABASE_SECRET_KEY", "sb_secret_synthetic");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    vi.stubGlobal("fetch", vi.fn());
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("lists only the authenticated property's templates and never caches", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValue(
        new Response(
          JSON.stringify([
            {
              template_name: "reservation_confirmed",
              status: "pending_review",
            },
          ]),
          { status: 200 },
        ),
      );
    vi.stubGlobal("fetch", fetcher);
    const response = await GET(
      new Request("https://hotel.example/api/admin/whatsapp/templates"),
    );
    const payload = await response.json();
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(String(fetcher.mock.calls[0][0])).toContain(
      "property_id=eq." + owner.propertyId,
    );
    expect(payload.templates[0].status).toBe("pending_review");
  });

  it("rejects cross-origin registration", async () => {
    hasSameOrigin.mockReturnValue(false);
    const response = await POST(request());
    expect(response.status).toBe(403);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("requires owner or manager with fresh MFA", async () => {
    requireStaff.mockResolvedValue({ staff: { ...owner, role: "reception" } });
    const response = await POST(request());
    expect(response.status).toBe(403);
    expect(requireStaff).toHaveBeenCalledWith(expect.any(Request), {
      maxMfaAgeSeconds: 300,
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("rejects invalid template definitions", async () => {
    const response = await POST(
      request({
        templateName: "Bad Name",
        languageCode: "en_US",
        category: "utility",
        purpose: "Hello",
        parameterCount: 1,
      }),
    );
    expect(response.status).toBe(400);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("registers metadata through the service-only RPC and does not mark it approved", async () => {
    const fetcher = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          status: "saved",
          template: {
            template_name: "reservation_confirmed",
            status: "pending_review",
          },
        }),
        { status: 200 },
      ),
    );
    vi.stubGlobal("fetch", fetcher);
    const response = await POST(request());
    const payload = await response.json();
    expect(response.status).toBe(200);
    expect(String(fetcher.mock.calls[0][0])).toContain(
      "register_whatsapp_template",
    );
    expect(JSON.parse(String(fetcher.mock.calls[0][1].body))).toMatchObject({
      p_property_id: owner.propertyId,
      p_actor_user_id: owner.userId,
      p_template_name: "reservation_confirmed",
      p_language_code: "en_US",
      p_category: "utility",
      p_parameter_count: 2,
    });
    expect(payload.template.status).toBe("pending_review");
  });
});
