import { describe, expect, it } from "vitest";
import { getServerEnv } from "./env";

describe("server environment", () => {
  it("allows local startup before optional integrations are configured", () => {
    expect(() =>
      getServerEnv({
        NODE_ENV: "test",
        NEXT_PUBLIC_SITE_URL: "http://localhost:3000",
      }),
    ).not.toThrow();
  });

  it("normalizes empty optional URLs and secrets", () => {
    const env = getServerEnv({
      NODE_ENV: "test",
      NEXT_PUBLIC_SITE_URL: "",
      GUEST_REQUEST_SECRET: "",
    });

    expect(env.NEXT_PUBLIC_SITE_URL).toBeUndefined();
    expect(env.GUEST_REQUEST_SECRET).toBeUndefined();
    expect(env.GUEST_PRIVACY_NOTICE_APPROVED).toBe("false");
    expect(env.NOTIFICATION_WORKER_ENABLED).toBe("false");
    expect(env.NOTIFICATION_WORKER_SECRET).toBeUndefined();
    expect(env.WHATSAPP_OUTBOUND_ENABLED).toBe("false");
  });

  it("keeps notification dispatch disabled unless explicitly enabled", () => {
    expect(getServerEnv({ NODE_ENV: "test" }).NOTIFICATION_WORKER_ENABLED).toBe(
      "false",
    );
    expect(
      getServerEnv({
        NODE_ENV: "test",
        NOTIFICATION_WORKER_ENABLED: "true",
      }).NOTIFICATION_WORKER_ENABLED,
    ).toBe("true");
    expect(() =>
      getServerEnv({
        NODE_ENV: "test",
        NOTIFICATION_WORKER_ENABLED: "yes",
      }),
    ).toThrow();
    expect(() =>
      getServerEnv({
        NODE_ENV: "test",
        NOTIFICATION_WORKER_SECRET: "short",
      }),
    ).toThrow();
    expect(
      getServerEnv({
        NODE_ENV: "test",
        NOTIFICATION_WORKER_SECRET: "s".repeat(32),
      }).NOTIFICATION_WORKER_SECRET,
    ).toBe("s".repeat(32));
  });

  it("keeps WhatsApp outbound messaging disabled until explicitly enabled", () => {
    expect(getServerEnv({ NODE_ENV: "test" }).WHATSAPP_OUTBOUND_ENABLED).toBe(
      "false",
    );
    expect(
      getServerEnv({ NODE_ENV: "test", WHATSAPP_OUTBOUND_ENABLED: "true" })
        .WHATSAPP_OUTBOUND_ENABLED,
    ).toBe("true");
    expect(() =>
      getServerEnv({ NODE_ENV: "test", WHATSAPP_OUTBOUND_ENABLED: "yes" }),
    ).toThrow();
  });

  it("keeps WhatsApp webhook processing disabled until explicitly enabled", () => {
    expect(getServerEnv({ NODE_ENV: "test" }).WHATSAPP_WEBHOOK_ENABLED).toBe(
      "false",
    );
    expect(() =>
      getServerEnv({ NODE_ENV: "test", WHATSAPP_WEBHOOK_ENABLED: "yes" }),
    ).toThrow();
    expect(() =>
      getServerEnv({ NODE_ENV: "test", WHATSAPP_APP_SECRET: "short" }),
    ).toThrow();
    expect(() =>
      getServerEnv({ NODE_ENV: "test", WHATSAPP_API_VERSION: "latest" }),
    ).toThrow();
    expect(
      getServerEnv({ NODE_ENV: "test", WHATSAPP_API_VERSION: "v27.0" })
        .WHATSAPP_API_VERSION,
    ).toBe("v27.0");
  });

  it("rejects malformed configured URLs", () => {
    expect(() =>
      getServerEnv({ NODE_ENV: "test", NEXT_PUBLIC_SITE_URL: "not-a-url" }),
    ).toThrow();
  });

  it("requires a sufficiently long guest request secret when configured", () => {
    expect(() =>
      getServerEnv({
        NODE_ENV: "test",
        GUEST_REQUEST_SECRET: "too-short",
      }),
    ).toThrow();

    expect(() =>
      getServerEnv({
        NODE_ENV: "test",
        GUEST_REQUEST_SECRET: "a".repeat(32),
      }),
    ).not.toThrow();
  });

  it("validates the configured property identifier as a UUID", () => {
    expect(() =>
      getServerEnv({
        NODE_ENV: "test",
        RESERVATION_PROPERTY_ID: "not-a-uuid",
      }),
    ).toThrow();
  });
  it("accepts only a 32-byte base64 integration encryption key", () => {
    const key = Buffer.alloc(32, 7).toString("base64");
    expect(
      getServerEnv({
        NODE_ENV: "test",
        INTEGRATION_ENCRYPTION_KEY: key,
      }).INTEGRATION_ENCRYPTION_KEY,
    ).toBe(key);
    expect(() =>
      getServerEnv({
        NODE_ENV: "test",
        INTEGRATION_ENCRYPTION_KEY: "too-short",
      }),
    ).toThrow();
  });
});

it("guest data collection requires explicit privacy notice approval", () => {
  expect(getServerEnv({ NODE_ENV: "test" }).GUEST_PRIVACY_NOTICE_APPROVED).toBe(
    "false",
  );
  expect(
    getServerEnv({
      NODE_ENV: "test",
      GUEST_PRIVACY_NOTICE_APPROVED: "true",
    }).GUEST_PRIVACY_NOTICE_APPROVED,
  ).toBe("true");
  expect(() =>
    getServerEnv({
      NODE_ENV: "test",
      GUEST_PRIVACY_NOTICE_APPROVED: "yes",
    }),
  ).toThrow();
});
