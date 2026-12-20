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
});
