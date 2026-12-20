import "server-only";

import type {
  NotificationChannel,
  NotificationDelivery,
  NotificationStore,
} from "./worker";

type StoreOptions = {
  supabaseUrl: string;
  serviceKey: string;
  fetcher?: typeof fetch;
};

type ClaimedRow = {
  id?: unknown;
  channel?: unknown;
  recipient_ref?: unknown;
  template_key?: unknown;
  attempts?: unknown;
  max_attempts?: unknown;
  lock_token?: unknown;
};

type FinishResult = {
  status?: unknown;
  error?: unknown;
};

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CHANNELS: readonly NotificationChannel[] = ["email", "whatsapp", "staff"];

function serviceHeaders(key: string): HeadersInit {
  const headers: Record<string, string> = {
    apikey: key,
    "Content-Type": "application/json",
  };
  if (!key.startsWith("sb_secret_")) {
    headers.Authorization = `Bearer ${key}`;
  }
  return headers;
}

function parseDelivery(
  row: ClaimedRow,
  allowed: readonly NotificationChannel[],
): NotificationDelivery {
  if (
    typeof row.id !== "string" ||
    !UUID.test(row.id) ||
    typeof row.channel !== "string" ||
    !CHANNELS.includes(row.channel as NotificationChannel) ||
    !allowed.includes(row.channel as NotificationChannel) ||
    (row.recipient_ref !== null &&
      (typeof row.recipient_ref !== "string" ||
        !UUID.test(row.recipient_ref))) ||
    typeof row.template_key !== "string" ||
    !/^[a-z][a-z0-9_]{2,79}$/.test(row.template_key) ||
    typeof row.attempts !== "number" ||
    !Number.isInteger(row.attempts) ||
    typeof row.max_attempts !== "number" ||
    !Number.isInteger(row.max_attempts) ||
    (row.attempts as number) < 1 ||
    (row.max_attempts as number) < 1 ||
    (row.attempts as number) > (row.max_attempts as number) ||
    typeof row.lock_token !== "string" ||
    !UUID.test(row.lock_token)
  ) {
    throw new Error("Notification store returned an invalid delivery.");
  }

  return {
    id: row.id,
    channel: row.channel as NotificationChannel,
    recipientRef: row.recipient_ref as string | null,
    templateKey: row.template_key,
    attempts: row.attempts as number,
    maxAttempts: row.max_attempts as number,
    lockToken: row.lock_token,
  };
}

/**
 * Server-only PostgREST store. The database RPC applies the enabled-channel
 * allowlist atomically before leasing any rows.
 */
export function createPostgrestNotificationStore(
  options: StoreOptions,
): NotificationStore {
  const baseUrl = options.supabaseUrl.replace(/\/$/, "");
  const fetcher = options.fetcher ?? fetch;
  const headers = serviceHeaders(options.serviceKey);

  if (!/^https?:\/\//.test(baseUrl) || options.serviceKey.length === 0) {
    throw new Error("Notification store configuration is invalid.");
  }

  return {
    async claim(limit, channels) {
      if (
        !Number.isInteger(limit) ||
        limit < 1 ||
        limit > 50 ||
        channels.length < 1 ||
        channels.length > CHANNELS.length ||
        new Set(channels).size !== channels.length ||
        channels.some((channel) => !CHANNELS.includes(channel))
      ) {
        throw new Error("Notification claim request is invalid.");
      }

      let response: Response;
      try {
        response = await fetcher(
          `${baseUrl}/rest/v1/rpc/claim_notification_deliveries`,
          {
            method: "POST",
            headers,
            cache: "no-store",
            signal: AbortSignal.timeout(8_000),
            body: JSON.stringify({
              p_limit: limit,
              p_channels: channels,
            }),
          },
        );
      } catch {
        throw new Error("Notification claim service is unavailable.");
      }

      if (!response.ok) {
        throw new Error("Notification claim service rejected the request.");
      }

      let rows: unknown;
      try {
        rows = await response.json();
      } catch {
        throw new Error("Notification claim response was invalid.");
      }
      if (!Array.isArray(rows)) {
        throw new Error("Notification claim response was invalid.");
      }

      return rows.map((row) => parseDelivery(row as ClaimedRow, channels));
    },

    async finish(input) {
      if (
        !UUID.test(input.deliveryId) ||
        !UUID.test(input.lockToken) ||
        !["delivered", "retry", "suppressed", "dead"].includes(input.outcome)
      ) {
        throw new Error("Notification completion request is invalid.");
      }

      let response: Response;
      try {
        response = await fetcher(
          `${baseUrl}/rest/v1/rpc/finish_notification_delivery`,
          {
            method: "POST",
            headers,
            cache: "no-store",
            signal: AbortSignal.timeout(8_000),
            body: JSON.stringify({
              p_delivery_id: input.deliveryId,
              p_lock_token: input.lockToken,
              p_outcome: input.outcome,
              p_provider_message_id: input.providerMessageId ?? null,
              p_error_code: input.errorCode ?? null,
              p_retry_at: input.retryAt ?? null,
            }),
          },
        );
      } catch {
        throw new Error("Notification completion service is unavailable.");
      }

      if (!response.ok) {
        throw new Error(
          "Notification completion service rejected the request.",
        );
      }

      let result: FinishResult;
      try {
        result = (await response.json()) as FinishResult;
      } catch {
        throw new Error("Notification completion response was invalid.");
      }
      if (
        result.error === "lease_lost" ||
        result.error === "invalid_request" ||
        typeof result.status !== "string"
      ) {
        throw new Error("Notification delivery lease could not be completed.");
      }
    },
  };
}
