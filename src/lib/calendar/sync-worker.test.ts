import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { encryptIntegrationSecrets } from "@/lib/integrations/secret-vault";
import {
  CalendarProviderError,
  dispatchCalendarSyncBatch,
  type CalendarSyncItem,
  type CalendarSyncStore,
  type GoogleCalendarProvider,
} from "./sync-worker";

const item: CalendarSyncItem = {
  id: "10000000-0000-4000-8000-000000000001",
  propertyId: "10000000-0000-4000-8000-000000000002",
  attempts: 1,
  maxAttempts: 8,
  lockToken: "10000000-0000-4000-8000-000000000003",
};
const event = {
  id: "eph10000000000040008000000000000001",
  summary: "Reserved stay" as const,
  visibility: "private" as const,
  transparency: "opaque" as const,
  start: { date: "2026-12-20", timeZone: "Africa/Kampala" },
  end: { date: "2026-12-22", timeZone: "Africa/Kampala" },
};
const KEY = Buffer.alloc(32, 42).toString("base64");

function store(overrides: Partial<CalendarSyncStore> = {}): CalendarSyncStore {
  return {
    claim: vi.fn().mockResolvedValue([item]),
    getPayload: vi.fn().mockResolvedValue(event),
    getSecrets: vi.fn().mockResolvedValue(
      encryptIntegrationSecrets(item.propertyId, "google_calendar", {
        refresh_token: "synthetic-refresh-token",
      }),
    ),
    markConnectionError: vi.fn().mockResolvedValue(undefined),
    finish: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
}

function provider(overrides: Partial<GoogleCalendarProvider> = {}) {
  return {
    refreshAccessToken: vi.fn().mockResolvedValue("synthetic-access-token"),
    upsertEvent: vi.fn().mockResolvedValue(event.id),
    ...overrides,
  };
}

describe("Google Calendar sync worker", () => {
  beforeEach(() => {
    vi.stubEnv("INTEGRATION_ENCRYPTION_KEY", KEY);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("refreshes credentials and upserts a privacy-minimised event", async () => {
    const queue = store();
    const adapter = provider();

    const summary = await dispatchCalendarSyncBatch({
      store: queue,
      provider: adapter,
    });

    expect(summary).toEqual({
      claimed: 1,
      synced: 1,
      retried: 0,
      cancelled: 0,
      dead: 0,
      leaseFailures: 0,
    });
    expect(adapter.refreshAccessToken).toHaveBeenCalledWith(
      "synthetic-refresh-token",
    );
    expect(adapter.upsertEvent).toHaveBeenCalledWith(
      "synthetic-access-token",
      event,
    );
    expect(queue.finish).toHaveBeenCalledWith({
      itemId: item.id,
      lockToken: item.lockToken,
      outcome: "synced",
      providerEventId: event.id,
      errorCode: undefined,
      retryAt: undefined,
    });
  });

  it("cancels a claimed item when its confirmed-reservation payload is unavailable", async () => {
    const queue = store({
      getPayload: vi.fn().mockResolvedValue(null),
    });
    const adapter = provider();

    const summary = await dispatchCalendarSyncBatch({
      store: queue,
      provider: adapter,
    });

    expect(summary.cancelled).toBe(1);
    expect(adapter.refreshAccessToken).not.toHaveBeenCalled();
    expect(queue.finish).toHaveBeenCalledWith(
      expect.objectContaining({
        outcome: "cancelled",
        errorCode: "payload_unavailable",
      }),
    );
  });

  it("marks the connection for attention when encrypted credentials are missing", async () => {
    const queue = store({
      getSecrets: vi.fn().mockResolvedValue(null),
    });

    const summary = await dispatchCalendarSyncBatch({
      store: queue,
      provider: provider(),
    });

    expect(summary.dead).toBe(1);
    expect(queue.markConnectionError).toHaveBeenCalledWith(
      item.propertyId,
      "credential_missing",
    );
    expect(queue.finish).toHaveBeenCalledWith(
      expect.objectContaining({
        outcome: "dead",
        errorCode: "credential_missing",
      }),
    );
  });

  it("stops projection and marks reauthorization when Google rejects the refresh token", async () => {
    const queue = store();
    const adapter = provider({
      refreshAccessToken: vi
        .fn()
        .mockRejectedValue(
          new CalendarProviderError("reauthorization_required", false),
        ),
    });

    const summary = await dispatchCalendarSyncBatch({
      store: queue,
      provider: adapter,
    });

    expect(summary.dead).toBe(1);
    expect(queue.markConnectionError).toHaveBeenCalledWith(
      item.propertyId,
      "reauthorization_required",
    );
    expect(queue.finish).toHaveBeenCalledWith(
      expect.objectContaining({
        outcome: "dead",
        errorCode: "reauthorization_required",
      }),
    );
  });

  it("retries temporary provider failures with bounded backoff", async () => {
    const queue = store();
    const adapter = provider({
      upsertEvent: vi
        .fn()
        .mockRejectedValue(
          new CalendarProviderError("provider_unavailable", true),
        ),
    });
    const now = new Date("2026-12-20T12:00:00.000Z");

    const summary = await dispatchCalendarSyncBatch({
      store: queue,
      provider: adapter,
      now: () => now,
    });

    expect(summary.retried).toBe(1);
    expect(queue.finish).toHaveBeenCalledWith(
      expect.objectContaining({
        outcome: "retry",
        errorCode: "provider_unavailable",
        retryAt: "2026-12-20T12:00:30.000Z",
      }),
    );
  });

  it("marks exhausted transient failures dead", async () => {
    const exhausted = { ...item, attempts: 8, maxAttempts: 8 };
    const queue = store({
      claim: vi.fn().mockResolvedValue([exhausted]),
    });
    const adapter = provider({
      upsertEvent: vi
        .fn()
        .mockRejectedValue(
          new CalendarProviderError("provider_unavailable", true),
        ),
    });

    const summary = await dispatchCalendarSyncBatch({
      store: queue,
      provider: adapter,
    });

    expect(summary.dead).toBe(1);
    expect(queue.finish).toHaveBeenCalledWith(
      expect.objectContaining({
        outcome: "dead",
        errorCode: "provider_unavailable",
      }),
    );
  });

  it("records lease failures without overwriting a newer worker result", async () => {
    const queue = store({
      finish: vi.fn().mockRejectedValue(new Error("lease lost")),
    });

    const summary = await dispatchCalendarSyncBatch({
      store: queue,
      provider: provider(),
    });

    expect(summary.leaseFailures).toBe(1);
    expect(summary.synced).toBe(0);
  });

  it("clamps the requested batch size", async () => {
    const queue = store({
      claim: vi.fn().mockResolvedValue([]),
    });

    await dispatchCalendarSyncBatch({
      store: queue,
      provider: provider(),
      limit: 500,
    });

    expect(queue.claim).toHaveBeenCalledWith(50);
  });
});
