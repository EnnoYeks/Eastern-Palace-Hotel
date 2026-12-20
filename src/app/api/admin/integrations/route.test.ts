import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";
import { GET } from "./route";

const { requireStaff } = vi.hoisted(() => ({
  requireStaff: vi.fn(),
}));

vi.mock("@/lib/staff/auth", () => ({ requireStaff }));

describe("GET /api/admin/integrations", () => {
  beforeEach(() => {
    requireStaff.mockReset();
  });

  it("returns the verified authentication response when staff access fails", async () => {
    const response = NextResponse.json(
      { error: "Sign in to continue." },
      { status: 401 },
    );
    requireStaff.mockResolvedValue({ response });

    const result = await GET(
      new Request("https://hotel.example/api/admin/integrations"),
    );

    expect(result).toBe(response);
  });

  it("restricts integration visibility to owners and managers", async () => {
    requireStaff.mockResolvedValue({
      staff: {
        userId: "d6b7e4e8-9a6f-4b14-ae18-6c9a9d7f10b2",
        propertyId: "d6b7e4e8-9a6f-4b14-ae18-6c9a9d7f10b2",
        role: "reception",
      },
    });

    const response = await GET(
      new Request("https://hotel.example/api/admin/integrations"),
    );

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toMatchObject({
      error: "Only hotel owners and managers can view integrations.",
    });
  });

  it("reports planned providers as disconnected and dispatch as disabled", async () => {
    requireStaff.mockResolvedValue({
      staff: {
        userId: "d6b7e4e8-9a6f-4b14-ae18-6c9a9d7f10b2",
        propertyId: "d6b7e4e8-9a6f-4b14-ae18-6c9a9d7f10b2",
        role: "owner",
      },
    });

    const response = await GET(
      new Request("https://hotel.example/api/admin/integrations"),
    );
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(payload.integrations).toHaveLength(3);
    expect(
      payload.integrations.every(
        (item: { status: string }) => item.status === "not_connected",
      ),
    ).toBe(true);
    expect(payload.notificationEngine).toMatchObject({
      adapterCount: 0,
      dispatchEnabled: false,
    });
    expect(payload.controlsAvailable).toBe(false);
  });

  it("allows managers with verified staff access", async () => {
    requireStaff.mockResolvedValue({
      staff: {
        userId: "d6b7e4e8-9a6f-4b14-ae18-6c9a9d7f10b2",
        propertyId: "d6b7e4e8-9a6f-4b14-ae18-6c9a9d7f10b2",
        role: "manager",
      },
    });

    const response = await GET(
      new Request("https://hotel.example/api/admin/integrations"),
    );

    expect(response.status).toBe(200);
  });
});
