import { z } from "zod";

const optionalUrl = z.preprocess(
  (value) => (value === "" ? undefined : value),
  z.string().url().optional(),
);
const optionalSecret = z.preprocess(
  (value) => (value === "" ? undefined : value),
  z.string().min(32).optional(),
);
const optionalEncryptionKey = z.preprocess(
  (value) => (value === "" ? undefined : value),
  z
    .string()
    .regex(/^[A-Za-z0-9+/]{43}=$/)
    .optional(),
);
const optionalUuid = z.preprocess(
  (value) => (value === "" ? undefined : value),
  z.string().uuid().optional(),
);

const schema = z.object({
  NEXT_PUBLIC_SITE_URL: optionalUrl,
  NEXT_PUBLIC_SUPABASE_URL: optionalUrl,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().optional(),
  SUPABASE_SECRET_KEY: z.string().optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional(),
  RESERVATION_PROPERTY_ID: optionalUuid,
  TURNSTILE_SECRET_KEY: z.string().optional(),
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: z.string().optional(),
  GUEST_REQUEST_SECRET: optionalSecret,
  GUEST_PRIVACY_NOTICE_APPROVED: z.enum(["true", "false"]).default("false"),
  NOTIFICATION_WORKER_ENABLED: z.enum(["true", "false"]).default("false"),
  NOTIFICATION_WORKER_SECRET: optionalSecret,
  INTEGRATION_ENCRYPTION_KEY: optionalEncryptionKey,
  GOOGLE_CALENDAR_CLIENT_ID: z.string().optional(),
  GOOGLE_CALENDAR_CLIENT_SECRET: z.string().optional(),
  GOOGLE_CALENDAR_REDIRECT_URI: optionalUrl,
  CALENDAR_SYNC_WORKER_ENABLED: z.enum(["true", "false"]).default("false"),
  CALENDAR_SYNC_WORKER_SECRET: optionalSecret,
  R2_ACCOUNT_ID: z.string().optional(),
  R2_ACCESS_KEY_ID: z.string().optional(),
  R2_SECRET_ACCESS_KEY: z.string().optional(),
  R2_BUCKET_NAME: z.string().optional(),
  R2_PUBLIC_BASE_URL: optionalUrl,
  SENTRY_DSN: optionalUrl,
  NEXT_PUBLIC_SENTRY_DSN: optionalUrl,
});

export function getServerEnv(source: NodeJS.ProcessEnv = process.env) {
  return schema.parse(source);
}
