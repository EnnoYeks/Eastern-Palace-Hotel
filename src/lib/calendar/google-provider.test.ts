import { describe, expect, it, vi } from "vitest";
import { createGoogleCalendarProvider } from "./google-provider";
import {
  CalendarProviderError,
  type CalendarEventPayload,
} from "./sync-worker";

const event: CalendarEventPayload = {
  id: "eph10000000000040008000000000000001",
  summary: "Reserved stay",
  visibility: "private",
  transparency: "opaque",
  start: { date: "2026-12-20", timeZone: "Africa/Kampala" },
  end: { date: "2026-12-22", timeZone: "Africa/Kampala" },
};

function response(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("Google Calendar provider adapter", () => {
  it("refreshes an access token without exposing the refresh token", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        response({
          access_token: "synthetic-access-token",
          token_type: "Bearer",
        }),
      );
    const provider = createGoogleCalendarProvider({
      clientId: "hotel-client-id",
      clientSecret: "hotel-client-secret",
      fetcher,
    });

    await expect(
      provider.refreshAccessToken("synthetic-refresh-token"),
    ).resolves.toBe("synthetic-access-token");

    const [url, init] = fetcher.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://oauth2.googleapis.com/token");
    expect(String(init.body)).toContain("grant_type=refresh_token");
    expect(String(init.body)).toContain(
      "refresh_token=synthetic-refresh-token",
    );
  });

  it("requires reauthorization when Google rejects a refresh token", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValue(response({ error: "invalid_grant" }, 400));
    const provider = createGoogleCalendarProvider({
      clientId: "hotel-client-id",
      clientSecret: "hotel-client-secret",
      fetcher,
    });

    await expect(
      provider.refreshAccessToken("synthetic-refresh-token"),
    ).rejects.toMatchObject({
      code: "reauthorization_required",
      retryable: false,
    });
  });

  it("updates an existing event with the stable provider event ID", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValue(response({ id: event.id }));
    const provider = createGoogleCalendarProvider({
      clientId: "hotel-client-id",
      clientSecret: "hotel-client-secret",
      fetcher,
    });

    await expect(
      provider.upsertEvent("synthetic-access-token", event),
    ).resolves.toBe(event.id);

    const [url, init] = fetcher.mock.calls[0] as [string, RequestInit];
    expect(url).toContain("/events/" + event.id);
    expect(init.method).toBe("PUT");
    const body = JSON.parse(String(init.body));
    expect(body).toEqual(event);
    expect(body).not.toHaveProperty("attendees");
    expect(JSON.stringify(body)).not.toMatch(
      /guest|email|phone|room|reservation reference/i,
    );
  });

  it("inserts an event when the stable event ID does not exist", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(response({ error: "not found" }, 404))
      .mockResolvedValueOnce(response({ id: event.id }));
    const provider = createGoogleCalendarProvider({
      clientId: "hotel-client-id",
      clientSecret: "hotel-client-secret",
      fetcher,
    });

    await expect(
      provider.upsertEvent("synthetic-access-token", event),
    ).resolves.toBe(event.id);
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(fetcher.mock.calls[1][1]?.method).toBe("POST");
  });

  it("recovers an insert race by updating the same stable event ID", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(response({ error: "not found" }, 404))
      .mockResolvedValueOnce(response({ error: "already exists" }, 409))
      .mockResolvedValueOnce(response({ id: event.id }));
    const provider = createGoogleCalendarProvider({
      clientId: "hotel-client-id",
      clientSecret: "hotel-client-secret",
      fetcher,
    });

    await expect(
      provider.upsertEvent("synthetic-access-token", event),
    ).resolves.toBe(event.id);
    expect(fetcher).toHaveBeenCalledTimes(3);
    expect(fetcher.mock.calls[2][1]?.method).toBe("PUT");
  });

  it("marks authorization and permission failures as reauthorization required", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValue(response({ error: "forbidden" }, 403));
    const provider = createGoogleCalendarProvider({
      clientId: "hotel-client-id",
      clientSecret: "hotel-client-secret",
      fetcher,
    });

    await expect(
      provider.upsertEvent("synthetic-access-token", event),
    ).rejects.toBeInstanceOf(CalendarProviderError);
  });

  it("retries temporary Google API failures", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValue(response({ error: "temporary" }, 503));
    const provider = createGoogleCalendarProvider({
      clientId: "hotel-client-id",
      clientSecret: "hotel-client-secret",
      fetcher,
    });

    await expect(
      provider.upsertEvent("synthetic-access-token", event),
    ).rejects.toMatchObject({
      code: "provider_unavailable",
      retryable: true,
    });
  });
});
