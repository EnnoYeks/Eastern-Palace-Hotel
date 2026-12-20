import "server-only";

import { z } from "zod";
import {
  CalendarProviderError,
  type CalendarEventPayload,
  type GoogleCalendarProvider,
} from "./sync-worker";

const eventSchema = z
  .object({
    id: z.string().regex(/^[a-v0-9]{5,1024}$/),
    summary: z.literal("Reserved stay"),
    visibility: z.literal("private"),
    transparency: z.literal("opaque"),
    start: z.object({
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      timeZone: z.string().min(1).max(80),
    }),
    end: z.object({
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      timeZone: z.string().min(1).max(80),
    }),
  })
  .strict();

type GoogleTokenResponse = {
  access_token?: unknown;
  token_type?: unknown;
};

type ProviderOptions = {
  clientId: string;
  clientSecret: string;
  fetcher?: typeof fetch;
};

function providerFailure(response: Response): CalendarProviderError {
  if (
    response.status === 400 ||
    response.status === 401 ||
    response.status === 403
  ) {
    return new CalendarProviderError("reauthorization_required", false);
  }
  if (response.status === 429 || response.status >= 500) {
    return new CalendarProviderError("provider_unavailable", true);
  }
  return new CalendarProviderError("provider_rejected", false);
}

export function createGoogleCalendarProvider(
  options: ProviderOptions,
): GoogleCalendarProvider {
  const fetcher = options.fetcher ?? fetch;
  if (!options.clientId || !options.clientSecret) {
    throw new Error("Google Calendar provider configuration is invalid.");
  }

  return {
    async refreshAccessToken(refreshToken) {
      let response: Response;
      try {
        response = await fetcher("https://oauth2.googleapis.com/token", {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          cache: "no-store",
          signal: AbortSignal.timeout(10_000),
          body: new URLSearchParams({
            client_id: options.clientId,
            client_secret: options.clientSecret,
            refresh_token: refreshToken,
            grant_type: "refresh_token",
          }),
        });
      } catch {
        throw new CalendarProviderError("provider_unavailable", true);
      }

      if (!response.ok) throw providerFailure(response);

      let token: GoogleTokenResponse;
      try {
        token = (await response.json()) as GoogleTokenResponse;
      } catch {
        throw new CalendarProviderError("provider_unavailable", true);
      }
      if (
        typeof token.access_token !== "string" ||
        token.access_token.length < 1 ||
        typeof token.token_type !== "string" ||
        token.token_type.toLowerCase() !== "bearer"
      ) {
        throw new CalendarProviderError("provider_rejected", false);
      }
      return token.access_token;
    },

    async upsertEvent(accessToken, input) {
      const parsed = eventSchema.safeParse(input);
      if (!parsed.success) {
        throw new CalendarProviderError("provider_rejected", false);
      }
      const event: CalendarEventPayload = parsed.data;
      const base =
        "https://www.googleapis.com/calendar/v3/calendars/primary/events";
      const eventUrl = base + "/" + encodeURIComponent(event.id);
      const headers = {
        Authorization: "Bearer " + accessToken,
        "Content-Type": "application/json",
      };

      let response: Response;
      try {
        response = await fetcher(eventUrl, {
          method: "PUT",
          headers,
          cache: "no-store",
          signal: AbortSignal.timeout(10_000),
          body: JSON.stringify(event),
        });
      } catch {
        throw new CalendarProviderError("provider_unavailable", true);
      }

      if (response.status === 404) {
        try {
          response = await fetcher(base, {
            method: "POST",
            headers,
            cache: "no-store",
            signal: AbortSignal.timeout(10_000),
            body: JSON.stringify(event),
          });
        } catch {
          throw new CalendarProviderError("provider_unavailable", true);
        }

        if (response.status === 409) {
          try {
            response = await fetcher(eventUrl, {
              method: "PUT",
              headers,
              cache: "no-store",
              signal: AbortSignal.timeout(10_000),
              body: JSON.stringify(event),
            });
          } catch {
            throw new CalendarProviderError("provider_unavailable", true);
          }
        }
      }

      if (!response.ok) throw providerFailure(response);
      return event.id;
    },
  };
}
