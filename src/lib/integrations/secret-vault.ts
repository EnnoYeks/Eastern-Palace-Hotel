import "server-only";

import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
} from "node:crypto";

export type IntegrationProvider =
  | "email"
  | "whatsapp"
  | "google_calendar";

export type EncryptedIntegrationSecrets = {
  ciphertextBase64: string;
  ivBase64: string;
  authTagBase64: string;
  keyVersion: 1;
};

const KEY_VERSION = 1 as const;
const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SECRET_NAME = /^[a-z][a-z0-9_]{1,63}$/;
const PROVIDERS = new Set<IntegrationProvider>([
  "email",
  "whatsapp",
  "google_calendar",
]);

function encryptionKey(): Buffer {
  const encoded = process.env.INTEGRATION_ENCRYPTION_KEY;
  if (
    !encoded ||
    !/^[A-Za-z0-9+/]{43}=$/.test(encoded)
  ) {
    throw new Error("Integration secret vault is not configured.");
  }

  const key = Buffer.from(encoded, "base64");
  if (key.length !== 32 || key.toString("base64") !== encoded) {
    throw new Error("Integration secret vault is not configured.");
  }
  return key;
}

function associatedData(
  propertyId: string,
  provider: IntegrationProvider,
): Buffer {
  if (!UUID.test(propertyId) || !PROVIDERS.has(provider)) {
    throw new Error("Integration secret context is invalid.");
  }
  return Buffer.from(
    JSON.stringify([propertyId.toLowerCase(), provider, KEY_VERSION]),
    "utf8",
  );
}

function serializeSecrets(secrets: Record<string, string>): Buffer {
  if (
    !secrets ||
    typeof secrets !== "object" ||
    Array.isArray(secrets) ||
    Object.keys(secrets).length < 1 ||
    Object.keys(secrets).length > 20
  ) {
    throw new Error("Integration secret bundle is invalid.");
  }

  for (const [name, value] of Object.entries(secrets)) {
    if (
      !SECRET_NAME.test(name) ||
      typeof value !== "string" ||
      value.length < 1 ||
      value.length > 16_384
    ) {
      throw new Error("Integration secret bundle is invalid.");
    }
  }

  const payload = Buffer.from(JSON.stringify(secrets), "utf8");
  if (payload.length > 32_768) {
    throw new Error("Integration secret bundle is too large.");
  }
  return payload;
}

export function encryptIntegrationSecrets(
  propertyId: string,
  provider: IntegrationProvider,
  secrets: Record<string, string>,
): EncryptedIntegrationSecrets {
  const key = encryptionKey();
  const aad = associatedData(propertyId, provider);
  const plaintext = serializeSecrets(secrets);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(aad);

  const ciphertext = Buffer.concat([
    cipher.update(plaintext),
    cipher.final(),
  ]);
  return {
    ciphertextBase64: ciphertext.toString("base64"),
    ivBase64: iv.toString("base64"),
    authTagBase64: cipher.getAuthTag().toString("base64"),
    keyVersion: KEY_VERSION,
  };
}

export function decryptIntegrationSecrets(
  propertyId: string,
  provider: IntegrationProvider,
  envelope: EncryptedIntegrationSecrets,
): Record<string, string> {
  try {
    if (
      envelope.keyVersion !== KEY_VERSION ||
      !/^[A-Za-z0-9+/]+={0,2}$/.test(envelope.ciphertextBase64) ||
      !/^[A-Za-z0-9+/]{16}$/.test(envelope.ivBase64) ||
      !/^[A-Za-z0-9+/]{22}==$/.test(envelope.authTagBase64)
    ) {
      throw new Error("invalid envelope");
    }

    const key = encryptionKey();
    const decipher = createDecipheriv(
      "aes-256-gcm",
      key,
      Buffer.from(envelope.ivBase64, "base64"),
    );
    decipher.setAAD(associatedData(propertyId, provider));
    decipher.setAuthTag(Buffer.from(envelope.authTagBase64, "base64"));

    const plaintext = Buffer.concat([
      decipher.update(Buffer.from(envelope.ciphertextBase64, "base64")),
      decipher.final(),
    ]);
    const parsed: unknown = JSON.parse(plaintext.toString("utf8"));
    if (
      typeof parsed !== "object" ||
      parsed === null ||
      Array.isArray(parsed)
    ) {
      throw new Error("invalid secret bundle");
    }
    const entries = Object.entries(parsed);
    if (
      entries.length < 1 ||
      entries.length > 20 ||
      entries.some(
        ([name, value]) =>
          !SECRET_NAME.test(name) ||
          typeof value !== "string" ||
          value.length < 1 ||
          value.length > 16_384,
      )
    ) {
      throw new Error("invalid secret bundle");
    }
    return Object.fromEntries(entries) as Record<string, string>;
  } catch {
    throw new Error("Integration secret bundle could not be decrypted.");
  }
}
