import {
  decryptIntegrationSecrets,
  type EncryptedIntegrationSecrets,
} from "@/lib/integrations/secret-vault";

export type CalendarSyncItem = {
  id: string;
  propertyId: string;
  attempts: number;
  maxAttempts: number;
  lockToken: string;
};

export type CalendarEventPayload = {
  id: string;
  summary: "Reserved stay";
  visibility: "private";
  transparency: "opaque";
  start: { date: string; timeZone: string };
  end: { date: string; timeZone: string };
};

export type CalendarSyncStore = {
  claim(limit: number): Promise<CalendarSyncItem[]>;
  getPayload(
    itemId: string,
    lockToken: string,
  ): Promise<CalendarEventPayload | null>;
  getSecrets(
    propertyId: string,
  ): Promise<EncryptedIntegrationSecrets | null>;
  markConnectionError(
    propertyId: string,
    errorCode: "reauthorization_required" | "credential_missing" | "provider_rejected",
  ): Promise<void>;
  finish(input: {
    itemId: string;
    lockToken: string;
    outcome: "synced" | "retry" | "cancelled" | "dead";
    providerEventId?: string;
    errorCode?: string;
    retryAt?: string;
  }): Promise<void>;
};

export type GoogleCalendarProvider = {
  refreshAccessToken(refreshToken: string): Promise<string>;
  upsertEvent(
    accessToken: string,
    event: CalendarEventPayload,
  ): Promise<string>;
};

export type CalendarSyncSummary = {
  claimed: number;
  synced: number;
  retried: number;
  cancelled: number;
  dead: number;
  leaseFailures: number;
};

export class CalendarProviderError extends Error {
  constructor(
    readonly code: string,
    readonly retryable: boolean,
  ) {
    super("Google Calendar provider operation failed.");
  }
}

const SAFE_ERRORS = new Set([
  "reauthorization_required",
  "credential_missing",
  "provider_rejected",
  "provider_unavailable",
]);

function retryDelayMs(attempt: number): number {
  return Math.min(
    30_000 * 2 ** Math.max(0, attempt - 1),
    6 * 60 * 60 * 1000,
  );
}

export async function dispatchCalendarSyncBatch(input: {
  store: CalendarSyncStore;
  provider: GoogleCalendarProvider;
  limit?: number;
  now?: () => Date;
}): Promise<CalendarSyncSummary> {
  const summary: CalendarSyncSummary = {
    claimed: 0,
    synced: 0,
    retried: 0,
    cancelled: 0,
    dead: 0,
    leaseFailures: 0,
  };
  const limit = Math.min(Math.max(Math.trunc(input.limit ?? 10), 1), 50);
  const now = input.now ?? (() => new Date());
  const items = await input.store.claim(limit);
  summary.claimed = items.length;

  for (const item of items) {
    let outcome: "synced" | "retry" | "cancelled" | "dead" = "retry";
    let providerEventId: string | undefined;
    let errorCode: string | undefined;
    let retryAt: string | undefined;

    try {
      const event = await input.store.getPayload(item.id, item.lockToken);
      if (!event) {
        outcome = "cancelled";
        errorCode = "payload_unavailable";
      } else {
        const envelope = await input.store.getSecrets(item.propertyId);
        if (!envelope) {
          throw new CalendarProviderError("credential_missing", false);
        }

        let secrets: Record<string, string>;
        try {
          secrets = decryptIntegrationSecrets(
            item.propertyId,
            "google_calendar",
            envelope,
          );
        } catch {
          throw new CalendarProviderError("credential_missing", false);
        }

        const refreshToken = secrets.refresh_token;
        if (!refreshToken) {
          throw new CalendarProviderError("credential_missing", false);
        }

        const accessToken =
          await input.provider.refreshAccessToken(refreshToken);
        providerEventId = await input.provider.upsertEvent(accessToken, event);
        outcome = "synced";
      }
    } catch (cause) {
      const failure =
        cause instanceof CalendarProviderError
          ? cause
          : new CalendarProviderError("provider_unavailable", true);
      errorCode = SAFE_ERRORS.has(failure.code)
        ? failure.code
        : "provider_unavailable";

      if (!failure.retryable) {
        outcome = "dead";
        if (
          errorCode === "reauthorization_required" ||
          errorCode === "credential_missing" ||
          errorCode === "provider_rejected"
        ) {
          try {
            await input.store.markConnectionError(
              item.propertyId,
              errorCode,
            );
          } catch {
            // The item is still marked dead below; a later admin audit can
            // identify a connection that needs manual review.
          }
        }
      } else if (item.attempts >= item.maxAttempts) {
        outcome = "dead";
      } else {
        outcome = "retry";
        retryAt = new Date(
          now().getTime() + retryDelayMs(item.attempts),
        ).toISOString();
      }
    }

    try {
      await input.store.finish({
        itemId: item.id,
        lockToken: item.lockToken,
        outcome,
        providerEventId,
        errorCode,
        retryAt,
      });
      summary[outcome === "retry" ? "retried" : outcome] += 1;
    } catch {
      summary.leaseFailures += 1;
    }
  }

  return summary;
}
