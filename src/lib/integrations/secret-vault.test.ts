import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  decryptIntegrationSecrets,
  encryptIntegrationSecrets,
} from "./secret-vault";

const PROPERTY_ID = "a6b7e4e8-9a6f-4b14-ae18-6c9a9d7f10b2";
const OTHER_PROPERTY_ID = "b6b7e4e8-9a6f-4b14-ae18-6c9a9d7f10b2";
const KEY = Buffer.alloc(32, 42).toString("base64");

describe("integration secret vault", () => {
  beforeEach(() => {
    vi.stubEnv("INTEGRATION_ENCRYPTION_KEY", KEY);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("encrypts and decrypts a provider bundle with authenticated context", () => {
    const secrets = {
      access_token: "synthetic-access-token",
      refresh_token: "synthetic-refresh-token",
    };
    const envelope = encryptIntegrationSecrets(
      PROPERTY_ID,
      "google_calendar",
      secrets,
    );

    expect(envelope.keyVersion).toBe(1);
    expect(JSON.stringify(envelope)).not.toContain("synthetic-access-token");
    expect(
      decryptIntegrationSecrets(PROPERTY_ID, "google_calendar", envelope),
    ).toEqual(secrets);
  });

  it("rejects decryption under a different property context", () => {
    const envelope = encryptIntegrationSecrets(PROPERTY_ID, "email", {
      api_key: "synthetic-email-key",
    });

    expect(() =>
      decryptIntegrationSecrets(OTHER_PROPERTY_ID, "email", envelope),
    ).toThrow("Integration secret bundle could not be decrypted.");
  });

  it("rejects decryption under a different provider context", () => {
    const envelope = encryptIntegrationSecrets(PROPERTY_ID, "email", {
      api_key: "synthetic-email-key",
    });

    expect(() =>
      decryptIntegrationSecrets(PROPERTY_ID, "whatsapp", envelope),
    ).toThrow("Integration secret bundle could not be decrypted.");
  });

  it("rejects tampered ciphertext", () => {
    const envelope = encryptIntegrationSecrets(PROPERTY_ID, "whatsapp", {
      access_token: "synthetic-whatsapp-token",
    });
    const first = envelope.ciphertextBase64[0] === "A" ? "B" : "A";
    const tampered = {
      ...envelope,
      ciphertextBase64: first + envelope.ciphertextBase64.slice(1),
    };

    expect(() =>
      decryptIntegrationSecrets(PROPERTY_ID, "whatsapp", tampered),
    ).toThrow("Integration secret bundle could not be decrypted.");
  });

  it("requires a configured 32-byte base64 encryption key", () => {
    vi.stubEnv("INTEGRATION_ENCRYPTION_KEY", "");

    expect(() =>
      encryptIntegrationSecrets(PROPERTY_ID, "email", {
        api_key: "synthetic-email-key",
      }),
    ).toThrow("Integration secret vault is not configured.");
  });

  it("rejects malformed encryption keys", () => {
    vi.stubEnv("INTEGRATION_ENCRYPTION_KEY", "not-a-valid-key");

    expect(() =>
      encryptIntegrationSecrets(PROPERTY_ID, "email", {
        api_key: "synthetic-email-key",
      }),
    ).toThrow("Integration secret vault is not configured.");
  });

  it("rejects empty or malformed secret bundles", () => {
    expect(() =>
      encryptIntegrationSecrets(PROPERTY_ID, "email", {}),
    ).toThrow("Integration secret bundle is invalid.");
    expect(() =>
      encryptIntegrationSecrets(PROPERTY_ID, "email", {
        "API Key": "invalid-name",
      }),
    ).toThrow("Integration secret bundle is invalid.");
  });

  it("rejects unsupported providers", () => {
    expect(() =>
      encryptIntegrationSecrets(
        PROPERTY_ID,
        "other" as "email",
        { api_key: "synthetic-key" },
      ),
    ).toThrow("Integration secret context is invalid.");
  });
});
