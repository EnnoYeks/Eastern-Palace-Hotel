import "server-only";

import type { EncryptedIntegrationSecrets } from "@/lib/integrations/secret-vault";
import type {
  CalendarEventPayload,
  CalendarSyncItem,
  CalendarSyncStore,
} from "./sync-worker";

type StoreOptions = {
  supabaseUrl: string;
  serviceKey: string;
  fetcher?: typeof fetch;
};

type Row = {
  id?: unknown;
  property_id?: unknown;
  attempts?: unknown;
  max_attempts?: unknown;
  lock_token?: unknown;
};

type SecretRow = {
  ciphertext_base64?: unknown;
  iv_base64?: unknown;
  auth_tag_base64?: unknown;
  key_version?: unknown;
};

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function serviceHeaders(key: string): HeadersInit {
  const headers: Record<string, string> = {
    apikey: key,
    "Content-Type": "application/json",
  };
  if (!key.startsWith("sb_secret_")) {
    headers.Authorization = "Bearer " + key;
  }
  return headers;
}

function parseItem(row: Row): CalendarSyncItem {
  if (
    typeof row.id !== "string" ||
    !UUID.test(row.id) ||
    typeof row.property_id !== "string" ||
    !UUID.test(row.property_id) ||
    typeof row.attempts !== "number" ||
    !Number.isInteger(row.attempts) ||
    row.attempts < 1 ||
    typeof row.max_attempts !== "number" ||
    !Number.isInteger(row.max_attempts) ||
    row.max_attempts < row.attempts ||
    typeof row.lock_token !== "string" ||
    !UUID.test(row.lock_token)
  ) {
    throw new Error("Calendar sync store returned an invalid lease.");
  }

  return {
    id: row.id,
    propertyId: row.property_id,
    attempts: row.attempts,
    maxAttempts: row.max_attempts,
    lockToken: row.lock_token,
  };
}

async function postRpc<T>(
  fetcher: typeof fetch,
  baseUrl: string,
  headers: HeadersInit,
  name: string,
  body: Record<string, unknown>,
): Promise<T> {
  let response: Response;
  try {
    response = await fetcher(baseUrl + "/rest/v1/rpc/" + name, {
      method: "POST",
      headers,
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error("Calendar sync service is unavailable.");
  }
  if (!response.ok) {
    throw new Error("Calendar sync service rejected the request.");
  }
  try {
    return (await response.json()) as T;
  } catch {
    throw new Error("Calendar sync response was invalid.");
  }
}

export function createPostgrestCalendarSyncStore(
  options: StoreOptions,
): CalendarSyncStore {
  const baseUrl = options.supabaseUrl.replace(/\/$/, "");
  const fetcher = options.fetcher ?? fetch;
  const headers = serviceHeaders(options.serviceKey);
  if (!/^https?:\/\//.test(baseUrl) || options.serviceKey.length === 0) {
    throw new Error("Calendar sync store configuration is invalid.");
  }

  return {
    async claim(limit) {
      if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
        throw new Error("Calendar sync claim limit is invalid.");
      }
      const rows = await postRpc<unknown>(
        fetcher,
        baseUrl,
        headers,
        "claim_calendar_sync_items",
        { p_limit: limit },
      );
      if (!Array.isArray(rows)) {
        throw new Error("Calendar sync claim response was invalid.");
      }
      return rows.map((row) => parseItem(row as Row));
    },

    async getPayload(itemId, lockToken) {
      if (!UUID.test(itemId) || !UUID.test(lockToken)) {
        throw new Error("Calendar sync payload request is invalid.");
      }
      const payload = await postRpc<unknown>(
        fetcher,
        baseUrl,
        headers,
        "get_calendar_sync_payload",
        { p_item_id: itemId, p_lock_token: lockToken },
      );
      if (payload === null) return null;
      if (
        typeof payload !== "object" ||
        !payload ||
        Array.isArray(payload)
      ) {
        throw new Error("Calendar sync payload response was invalid.");
      }
      return payload as CalendarEventPayload;
    },

    async getSecrets(propertyId) {
      if (!UUID.test(propertyId)) {
        throw new Error("Calendar sync property is invalid.");
      }
      const query = new URLSearchParams({
        select: "ciphertext_base64,iv_base64,auth_tag_base64,key_version",
        property_id: "eq." + propertyId,
        provider_key: "eq.google_calendar",
        limit: "1",
      });
      let response: Response;
      try {
        response = await fetcher(
          baseUrl + "/rest/v1/integration_secrets?" + query.toString(),
          {
            headers,
            cache: "no-store",
            signal: AbortSignal.timeout(8_000),
          },
        );
      } catch {
        throw new Error("Calendar secret store is unavailable.");
      }
      if (!response.ok) {
        throw new Error("Calendar secret store rejected the request.");
      }
      const rows: unknown = await response.json();
      if (!Array.isArray(rows)) {
        throw new Error("Calendar secret response was invalid.");
      }
      if (rows.length === 0) return null;
      const row = rows[0] as SecretRow;
      if (
        typeof row.ciphertext_base64 !== "string" ||
        typeof row.iv_base64 !== "string" ||
        typeof row.auth_tag_base64 !== "string" ||
        row.key_version !== 1
      ) {
        throw new Error("Calendar secret envelope is invalid.");
      }
      return {
        ciphertextBase64: row.ciphertext_base64,
        ivBase64: row.iv_base64,
        authTagBase64: row.auth_tag_base64,
        keyVersion: 1,
      } satisfies EncryptedIntegrationSecrets;
    },

    async markConnectionError(propertyId, errorCode) {
      const result = await postRpc<{ status?: unknown; error?: unknown }>(
        fetcher,
        baseUrl,
        headers,
        "mark_google_calendar_connection_error",
        {
          p_property_id: propertyId,
          p_error_code: errorCode,
        },
      );
      if (result.error || result.status !== "error") {
        throw new Error("Calendar connection status could not be updated.");
      }
    },

    async finish(input) {
      const result = await postRpc<{ status?: unknown; error?: unknown }>(
        fetcher,
        baseUrl,
        headers,
        "finish_calendar_sync_item",
        {
          p_item_id: input.itemId,
          p_lock_token: input.lockToken,
          p_outcome: input.outcome,
          p_provider_event_id: input.providerEventId ?? null,
          p_error_code: input.errorCode ?? null,
          p_retry_at: input.retryAt ?? null,
        },
      );
      if (
        result.error === "lease_lost" ||
        result.error === "invalid_request" ||
        typeof result.status !== "string"
      ) {
        throw new Error("Calendar sync lease could not be completed.");
      }
    },
  };
}
