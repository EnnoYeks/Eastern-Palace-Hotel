import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";

const { requireStaff } = vi.hoisted(() => ({ requireStaff: vi.fn() }));
vi.mock("@/lib/staff/auth", () => ({ requireStaff }));

const staff = {
  userId: "d6b7e4e8-9a6f-4b14-ae18-6c9a9d7f10b2",
  propertyId: "a6b7e4e8-9a6f-4b14-ae18-6c9a9d7f10b2",
  role: "reception" as const,
};

function request(query = "") {
  return new Request(
    "https://hotel.example/api/admin/whatsapp/conversations" + query,
  );
}

describe("GET /api/admin/whatsapp/conversations", () => {
  beforeEach(() => {
    requireStaff.mockReset().mockResolvedValue({ staff });
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://project.supabase.co");
    vi.stubEnv("SUPABASE_SECRET_KEY", "sb_secret_test");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    vi.stubGlobal("fetch", vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("returns the authentication response without querying data", async () => {
    const response = new Response(JSON.stringify({ error: "Sign in" }), {
      status: 401,
    });
    requireStaff.mockResolvedValue({ response });
    const result = await GET(request());
    expect(result).toBe(response);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("lists only conversations belonging to the authenticated property", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValue(
        new Response(
          JSON.stringify([
            {
              id: "b6b7e4e8-9a6f-4b14-ae18-6c9a9d7f10b2",
              wa_id: "256700000000",
              profile_name: "Guest",
            },
          ]),
          { status: 200 },
        ),
      );
    vi.stubGlobal("fetch", fetcher);
    const response = await GET(request("?limit=999&offset=-2"));
    const payload = await response.json();
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(payload.limit).toBe(100);
    expect(payload.offset).toBe(0);
    expect(String(fetcher.mock.calls[0][0])).toContain(
      "property_id=eq." + staff.propertyId,
    );
  });

  it("rejects malformed conversation identifiers", async () => {
    const response = await GET(request("?conversationId=not-a-uuid"));
    expect(response.status).toBe(400);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("loads a property-scoped thread and its messages", async () => {
    const conversationId = "b6b7e4e8-9a6f-4b14-ae18-6c9a9d7f10b2";
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify([
            {
              id: conversationId,
              wa_id: "256700000000",
              profile_name: "Guest",
            },
          ]),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify([
            {
              id: "c6b7e4e8-9a6f-4b14-ae18-6c9a9d7f10b2",
              body: "Hello",
              direction: "inbound",
            },
          ]),
          { status: 200 },
        ),
      );
    vi.stubGlobal("fetch", fetcher);
    const response = await GET(request("?conversationId=" + conversationId));
    const payload = await response.json();
    expect(response.status).toBe(200);
    expect(payload.messages).toHaveLength(1);
    expect(String(fetcher.mock.calls[0][0])).toContain(
      "property_id=eq." + staff.propertyId,
    );
    expect(String(fetcher.mock.calls[1][0])).toContain(
      "conversation_id=eq." + conversationId,
    );
    expect(String(fetcher.mock.calls[1][0])).toContain(
      "property_id=eq." + staff.propertyId,
    );
  });
});
