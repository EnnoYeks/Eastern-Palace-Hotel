import { describe, expect, it } from "vitest";
import {
  createGuestStatusToken,
  createPublicReference,
  createRequestFingerprint,
  guestReservationRequestSchema,
  hashGuestStatusToken,
} from "./request";

const validRequest = {
  roomTypeId: "b54a2f64-7aaf-4b9c-8d2e-2a92ac4e4f10",
  fullName: "Guest Example",
  email: "guest@example.com",
  checkIn: "2027-01-10",
  checkOut: "2027-01-13",
  adults: 2,
  children: 1,
  turnstileToken: "turnstile-test-token",
};

describe("guest reservation request validation", () => {
  it("accepts a valid manual request without requiring a price", () => {
    expect(guestReservationRequestSchema.parse(validRequest)).toMatchObject({
      roomTypeId: validRequest.roomTypeId,
      checkIn: validRequest.checkIn,
      checkOut: validRequest.checkOut,
    });
  });

  it("requires at least one guest contact channel", () => {
    expect(
      guestReservationRequestSchema.safeParse({
        ...validRequest,
        email: "",
      }).success,
    ).toBe(false);
  });

  it("rejects invalid calendar dates and reversed stays", () => {
    expect(
      guestReservationRequestSchema.safeParse({
        ...validRequest,
        checkIn: "2027-02-30",
      }).success,
    ).toBe(false);

    expect(
      guestReservationRequestSchema.safeParse({
        ...validRequest,
        checkOut: "2027-01-09",
      }).success,
    ).toBe(false);
  });

  it("rejects phone numbers that are not E.164", () => {
    expect(
      guestReservationRequestSchema.safeParse({
        ...validRequest,
        email: "",
        phoneE164: "0772643655",
      }).success,
    ).toBe(false);
  });

  it("limits the stay length and guest counts", () => {
    expect(
      guestReservationRequestSchema.safeParse({
        ...validRequest,
        checkOut: "2028-01-11",
      }).success,
    ).toBe(false);

    expect(
      guestReservationRequestSchema.safeParse({
        ...validRequest,
        adults: 0,
      }).success,
    ).toBe(false);
  });
});

describe("guest request security helpers", () => {
  it("creates non-sequential Crockford Base32 public references", () => {
    const reference = createPublicReference();
    expect(reference).toMatch(/^EPH-[0-9A-HJKMNP-TV-Z]{16}$/);
  });

  it("derives a stable guest status token for safe idempotent retries", () => {
    const first = createGuestStatusToken(
      "property",
      "same-key",
      "secret-value",
    );
    const retry = createGuestStatusToken(
      "property",
      "same-key",
      "secret-value",
    );
    const other = createGuestStatusToken(
      "property",
      "other-key",
      "secret-value",
    );

    expect(first).toBe(retry);
    expect(first).not.toBe(other);
    expect(first).not.toContain("same-key");
    expect(hashGuestStatusToken(first)).toMatch(/^[a-f0-9]{64}$/);
  });

  it("creates keyed IP fingerprints without retaining raw addresses", () => {
    const fingerprint = createRequestFingerprint(
      "203.0.113.10",
      "secret-value",
    );
    expect(fingerprint).toMatch(/^[a-f0-9]{64}$/);
    expect(fingerprint).not.toContain("203.0.113.10");
  });
});
