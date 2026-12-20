import { createHash, createHmac, randomBytes } from "node:crypto";
import { z } from "zod";

const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    const parsed = new Date(`${value}T00:00:00.000Z`);
    return (
      Number.isFinite(parsed.getTime()) &&
      parsed.toISOString().slice(0, 10) === value
    );
  }, "Enter a valid calendar date.");

export const guestReservationRequestSchema = z
  .object({
    roomTypeId: z.string().uuid(),
    fullName: z.string().trim().min(2).max(120),
    email: z
      .union([z.string().trim().email().max(254), z.literal("")])
      .optional(),
    phoneE164: z
      .union([
        z
          .string()
          .trim()
          .regex(/^\+[1-9]\d{7,14}$/),
        z.literal(""),
      ])
      .optional(),
    checkIn: dateSchema,
    checkOut: dateSchema,
    adults: z.number().int().min(1).max(30),
    children: z.number().int().min(0).max(30),
    message: z.string().trim().max(1000).optional().default(""),
    turnstileToken: z.string().min(1).max(2048),
  })
  .superRefine((value, context) => {
    if (!value.email && !value.phoneE164) {
      context.addIssue({
        code: "custom",
        message: "Provide an email address or phone number.",
        path: ["email"],
      });
    }

    const nights =
      (Date.parse(`${value.checkOut}T00:00:00.000Z`) -
        Date.parse(`${value.checkIn}T00:00:00.000Z`)) /
      86_400_000;

    if (nights < 1 || nights > 365) {
      context.addIssue({
        code: "custom",
        message: "Choose a stay between 1 and 365 nights.",
        path: ["checkOut"],
      });
    }
  });

export type GuestReservationRequest = z.infer<
  typeof guestReservationRequestSchema
>;

const CROCKFORD_BASE32 = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

export function createPublicReference(): string {
  const bytes = randomBytes(10);
  let bits = 0;
  let value = 0;
  let encoded = "";

  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;

    while (bits >= 5) {
      encoded += CROCKFORD_BASE32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }

  if (bits > 0) {
    encoded += CROCKFORD_BASE32[(value << (5 - bits)) & 31];
  }

  return `EPH-${encoded.slice(0, 16)}`;
}

export function createGuestStatusToken(
  propertyId: string,
  idempotencyKey: string,
  secret: string,
): string {
  return createHmac("sha256", secret)
    .update(`guest-status:v1:${propertyId}:${idempotencyKey}`)
    .digest("base64url");
}

export function hashGuestStatusToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function createRequestFingerprint(
  ipAddress: string,
  secret: string,
): string {
  return createHmac("sha256", secret)
    .update(`guest-request-ip:v1:${ipAddress}`)
    .digest("hex");
}
