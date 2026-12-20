import { describe, expect, it, vi } from "vitest";
import {
  dispatchNotificationBatch,
  type NotificationDelivery,
  type NotificationStore,
} from "./worker";

const delivery = (
  overrides: Partial<NotificationDelivery> = {},
): NotificationDelivery => ({
  id: "delivery-1",
  channel: "email",
  recipientRef: "guest-1",
  templateKey: "reservation_confirmed",
  attempts: 1,
  maxAttempts: 8,
  lockToken: "lease-1",
  ...overrides,
});

function storeWith(rows: NotificationDelivery[]) {
  const claim = vi.fn(async () => rows);
  const finish = vi.fn(async () => undefined);
  const store: NotificationStore = { claim, finish };
  return { store, claim, finish };
}

describe("dispatchNotificationBatch", () => {
  it("does not claim anything when no provider adapters are enabled", async () => {
    const { store, claim, finish } = storeWith([delivery()]);
    const result = await dispatchNotificationBatch({ store, adapters: {} });

    expect(result.claimed).toBe(0);
    expect(claim).not.toHaveBeenCalled();
    expect(finish).not.toHaveBeenCalled();
  });

  it("claims only channels with configured adapters", async () => {
    const { store, claim } = storeWith([]);
    await dispatchNotificationBatch({
      store,
      adapters: { email: { send: vi.fn() } },
    });

    expect(claim).toHaveBeenCalledWith(20, ["email"]);
  });

  it("clamps batch size and records successful provider delivery", async () => {
    const row = delivery();
    const { store, claim, finish } = storeWith([row]);
    const send = vi.fn(async () => ({
      kind: "delivered" as const,
      providerMessageId: "provider-123",
    }));

    const result = await dispatchNotificationBatch({
      store,
      adapters: { email: { send } },
      limit: 500,
    });

    expect(claim).toHaveBeenCalledWith(50, ["email"]);
    expect(send).toHaveBeenCalledWith(row);
    expect(finish).toHaveBeenCalledWith({
      deliveryId: row.id,
      lockToken: row.lockToken,
      outcome: "delivered",
      providerMessageId: "provider-123",
      errorCode: undefined,
      retryAt: undefined,
    });
    expect(result.delivered).toBe(1);
  });

  it("uses bounded retry scheduling for transient provider failures", async () => {
    const row = delivery({ attempts: 2 });
    const { store, finish } = storeWith([row]);
    const now = new Date("2026-12-20T09:00:00.000Z");

    const result = await dispatchNotificationBatch({
      store,
      adapters: {
        email: {
          send: async () => ({ kind: "retry", errorCode: "timeout" }),
        },
      },
      now: () => now,
      random: () => 0.5,
    });

    expect(finish).toHaveBeenCalledWith({
      deliveryId: row.id,
      lockToken: row.lockToken,
      outcome: "retry",
      providerMessageId: undefined,
      errorCode: "timeout",
      retryAt: "2026-12-20T09:01:00.000Z",
    });
    expect(result.retried).toBe(1);
  });

  it("moves exhausted transient failures to dead", async () => {
    const row = delivery({ attempts: 8, maxAttempts: 8 });
    const { store, finish } = storeWith([row]);

    const result = await dispatchNotificationBatch({
      store,
      adapters: {
        email: {
          send: async () => ({ kind: "retry", errorCode: "timeout" }),
        },
      },
    });

    expect(finish).toHaveBeenCalledWith(
      expect.objectContaining({ deliveryId: row.id, outcome: "dead" }),
    );
    expect(result.dead).toBe(1);
  });

  it("converts unexpected provider exceptions into safe retry outcomes", async () => {
    const row = delivery();
    const { store, finish } = storeWith([row]);

    const result = await dispatchNotificationBatch({
      store,
      adapters: {
        email: {
          send: async () => {
            throw new Error("secret token must not be stored");
          },
        },
      },
      now: () => new Date("2026-12-20T09:00:00.000Z"),
      random: () => 0.5,
    });

    expect(finish).toHaveBeenCalledWith(
      expect.objectContaining({
        outcome: "retry",
        errorCode: "provider_unavailable",
      }),
    );
    expect(result.retried).toBe(1);
  });

  it("does not overwrite a delivery when lease completion fails", async () => {
    const row = delivery();
    const claim = vi.fn(async () => [row]);
    const finish = vi.fn(async () => {
      throw new Error("lease lost");
    });
    const result = await dispatchNotificationBatch({
      store: { claim, finish },
      adapters: { email: { send: async () => ({ kind: "delivered" }) } },
    });

    expect(result.leaseFailures).toBe(1);
    expect(result.delivered).toBe(0);
  });
});
