import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

const { hasSameOrigin, requireStaff, decryptIntegrationSecrets } = vi.hoisted(
  () => ({
    hasSameOrigin: vi.fn(),
    requireStaff: vi.fn(),
    decryptIntegrationSecrets: vi.fn(),
  }),
);
vi.mock("@/lib/staff/auth", () => ({ hasSameOrigin, requireStaff }));
vi.mock("@/lib/integrations/secret-vault", () => ({
  decryptIntegrationSecrets,
}));

const owner = {
  userId: "d6b7e4e8-9a6f-4b14-ae18-6c9a9d7f10b2",
  propertyId: "a6b7e4e8-9a6f-4b14-ae18-6c9a9d7f10b2",
  role: "owner" as const,
};
const request = () =>
  new Request(
    "https://hotel.example/api/admin/integrations/whatsapp/templates/sync",
    {
      method: "POST",
      headers: { origin: "https://hotel.example" },
    },
  );

describe("WhatsApp Meta template status sync", () => {
  beforeEach(() => {
    hasSameOrigin.mockReset().mockReturnValue(true);
    requireStaff.mockReset().mockResolvedValue({ staff: owner });
    decryptIntegrationSecrets.mockReset().mockReturnValue({
      access_token: "synthetic-meta-token",
      phone_number_id: "123456789",
      business_account_id: "987654321",
      api_version: "v27.0",
    });
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://project.supabase.co");
    vi.stubEnv("SUPABASE_SECRET_KEY", "sb_secret_synthetic");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    vi.stubEnv("WHATSAPP_API_VERSION", "v27.0");
    vi.stubGlobal("fetch", vi.fn());
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("rejects cross-origin requests before authentication", async () => {
    hasSameOrigin.mockReturnValue(false);
    const response = await POST(request());
    expect(response.status).toBe(403);
    expect(requireStaff).not.toHaveBeenCalled();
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

  it("syncs exact registered template names and records Meta approval", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify([
            {
              status: "connected",
              external_account_ref: "123456789",
              business_account_ref: "987654321",
            },
          ]),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify([
            {
              ciphertext_base64: "cipher",
              iv_base64: "AAAAAAAAAAAAAAAA",
              auth_tag_base64: "AAAAAAAAAAAAAAAAAAAAAA==",
              key_version: 1,
            },
          ]),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: [
              {
                id: "555001",
                name: "reservation_confirmed",
                language: "en_US",
                status: "APPROVED",
                category: "UTILITY",
              },
            ],
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify([
            {
              template_name: "reservation_confirmed",
              language_code: "en_US",
              category: "utility",
            },
          ]),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ status: "synced" }), { status: 200 }),
      );
    vi.stubGlobal("fetch", fetcher);

    const response = await POST(request());
    const result = await response.json();
    expect(response.status).toBe(200);
    expect(result).toEqual({ ok: true, synced: 1 });
    expect(decryptIntegrationSecrets).toHaveBeenCalledWith(
      owner.propertyId,
      "whatsapp",
      {
        ciphertextBase64: "cipher",
        ivBase64: "AAAAAAAAAAAAAAAA",
        authTagBase64: "AAAAAAAAAAAAAAAAAAAAAA==",
        keyVersion: 1,
      },
    );
    expect(String(fetcher.mock.calls[2][0])).toContain(
      "/987654321/message_templates",
    );
    expect(
      new Headers(fetcher.mock.calls[2][1]?.headers).get("Authorization"),
    ).toBe("Bearer synthetic-meta-token");
    expect(String(fetcher.mock.calls[4][0])).toContain(
      "sync_whatsapp_template_status",
    );
    expect(JSON.parse(String(fetcher.mock.calls[4][1].body))).toMatchObject({
      p_property_id: owner.propertyId,
      p_actor_user_id: owner.userId,
      p_template_name: "reservation_confirmed",
      p_language_code: "en_US",
      p_meta_template_id: "555001",
      p_status: "approved",
      p_category: "utility",
    });
  });

  it("does not update records when Meta template retrieval fails", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify([
            {
              status: "connected",
              external_account_ref: "123456789",
              business_account_ref: "987654321",
            },
          ]),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify([
            {
              ciphertext_base64: "cipher",
              iv_base64: "AAAAAAAAAAAAAAAA",
              auth_tag_base64: "AAAAAAAAAAAAAAAAAAAAAA==",
              key_version: 1,
            },
          ]),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(new Response("{}", { status: 401 }));
    vi.stubGlobal("fetch", fetcher);
    const response = await POST(request());
    expect(response.status).toBe(502);
    expect(fetcher).toHaveBeenCalledTimes(3);
  });
});
