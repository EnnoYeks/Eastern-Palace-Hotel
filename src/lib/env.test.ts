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

  it("normalizes empty optional URLs", () => {
    expect(
      getServerEnv({ NODE_ENV: "test", NEXT_PUBLIC_SITE_URL: "" })
        .NEXT_PUBLIC_SITE_URL,
    ).toBeUndefined();
  });

  it("rejects malformed configured URLs", () => {
    expect(() =>
      getServerEnv({ NODE_ENV: "test", NEXT_PUBLIC_SITE_URL: "not-a-url" }),
    ).toThrow();
  });
});
