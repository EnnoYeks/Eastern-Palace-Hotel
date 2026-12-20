export type NotificationChannel = "email" | "whatsapp" | "staff";

export type NotificationDelivery = {
  id: string;
  channel: NotificationChannel;
  recipientRef: string | null;
  templateKey: string;
  attempts: number;
  maxAttempts: number;
  lockToken: string;
};

export type DeliveryOutcome =
  | { kind: "delivered"; providerMessageId?: string }
  | { kind: "retry"; errorCode: string }
  | { kind: "suppressed"; errorCode?: string }
  | { kind: "dead"; errorCode: string };

export type NotificationAdapter = {
  send(delivery: NotificationDelivery): Promise<DeliveryOutcome>;
};

export type NotificationStore = {
  claim(
    limit: number,
    channels: NotificationChannel[],
  ): Promise<NotificationDelivery[]>;
  finish(input: {
    deliveryId: string;
    lockToken: string;
    outcome: "delivered" | "retry" | "suppressed" | "dead";
    providerMessageId?: string;
    errorCode?: string;
    retryAt?: string;
  }): Promise<void>;
};

export type DispatchSummary = {
  claimed: number;
  delivered: number;
  retried: number;
  suppressed: number;
  dead: number;
  leaseFailures: number;
};

const SAFE_ERROR_CODE = /^[a-z0-9_.-]{1,80}$/;

function safeErrorCode(value: string | undefined): string {
  return value && SAFE_ERROR_CODE.test(value) ? value : "provider_error";
}

function retryDelayMs(attempt: number, random: () => number): number {
  const base = Math.min(
    30_000 * 2 ** Math.max(0, attempt - 1),
    6 * 60 * 60 * 1000,
  );
  const jitter = 0.5 + Math.min(Math.max(random(), 0), 1);
  return Math.min(Math.round(base * jitter), 24 * 60 * 60 * 1000);
}

/**
 * Provider-neutral delivery engine. Only channels with explicitly supplied
 * adapters are eligible for claiming, so an unconfigured channel stays queued.
 * The caller must provide a store that applies the channel filter atomically.
 */
export async function dispatchNotificationBatch(input: {
  store: NotificationStore;
  adapters: Partial<Record<NotificationChannel, NotificationAdapter>>;
  limit?: number;
  now?: () => Date;
  random?: () => number;
}): Promise<DispatchSummary> {
  const channels = (["email", "whatsapp", "staff"] as const).filter((channel) =>
    Boolean(input.adapters[channel]),
  );
  const summary: DispatchSummary = {
    claimed: 0,
    delivered: 0,
    retried: 0,
    suppressed: 0,
    dead: 0,
    leaseFailures: 0,
  };

  if (channels.length === 0) return summary;

  const limit = Math.min(Math.max(Math.trunc(input.limit ?? 20), 1), 50);
  const now = input.now ?? (() => new Date());
  const random = input.random ?? Math.random;
  const deliveries = await input.store.claim(limit, channels);
  summary.claimed = deliveries.length;

  for (const delivery of deliveries) {
    const adapter = input.adapters[delivery.channel];
    // Defensive guard: a store must never return a channel we did not enable.
    if (!adapter || !channels.includes(delivery.channel)) continue;

    let result: DeliveryOutcome;
    try {
      result = await adapter.send(delivery);
    } catch {
      result = { kind: "retry", errorCode: "provider_unavailable" };
    }

    let outcome = result.kind;
    let retryAt: string | undefined;
    const errorCode =
      result.kind === "delivered"
        ? undefined
        : safeErrorCode(result.errorCode);

    if (result.kind === "retry") {
      if (delivery.attempts >= delivery.maxAttempts) {
        outcome = "dead";
      } else {
        retryAt = new Date(
          now().getTime() + retryDelayMs(delivery.attempts, random),
        ).toISOString();
      }
    }

    try {
      await input.store.finish({
        deliveryId: delivery.id,
        lockToken: delivery.lockToken,
        outcome,
        providerMessageId:
          result.kind === "delivered" ? result.providerMessageId : undefined,
        errorCode,
        retryAt,
      });
      summary[outcome === "retry" ? "retried" : outcome] += 1;
    } catch {
      // Do not retry a completion with a stale lease. The DB lease timeout
      // makes the item recoverable without allowing this worker to overwrite
      // a newer worker's result.
      summary.leaseFailures += 1;
    }
  }

  return summary;
}
