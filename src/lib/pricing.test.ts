import { describe, expect, it } from "vitest";
import { calculateQuote } from "./pricing";

describe("calculateQuote", () => {
  it("calculates a room-only quote using whole UGX shillings", () => {
    expect(
      calculateQuote({
        currency: "UGX",
        nights: 2,
        nightlyRate: "125000",
      }),
    ).toEqual({
      currency: "UGX",
      nights: 2,
      subtotal: "250000",
      inclusiveTax: "0",
      exclusiveCharges: [],
      total: "250000",
      calculationVersion: "1",
    });
  });

  it("adds extra guest supplements for each night", () => {
    const quote = calculateQuote({
      currency: "UGX",
      nights: 3,
      nightlyRate: "100000",
      extraGuestCount: 2,
      extraGuestNightlySupplement: "15000",
    });

    expect(quote.subtotal).toBe("390000");
    expect(quote.total).toBe("390000");
  });

  it("extracts an inclusive tax portion without adding it twice", () => {
    const quote = calculateQuote({
      currency: "UGX",
      nights: 1,
      nightlyRate: "11800",
      inclusiveTaxBasisPoints: 1800,
    });

    expect(quote.subtotal).toBe("11800");
    expect(quote.inclusiveTax).toBe("1800");
    expect(quote.total).toBe("11800");
  });

  it("adds fixed and percentage charges separately", () => {
    const quote = calculateQuote({
      currency: "USD",
      nights: 2,
      nightlyRate: "50.00",
      charges: [
        {
          name: "Service fee",
          kind: "fixed",
          amount: "5.00",
          mode: "exclusive",
        },
        {
          name: "Local levy",
          kind: "percentage",
          basisPoints: 500,
          mode: "exclusive",
          appliesTo: "base",
        },
      ],
    });

    expect(quote.subtotal).toBe("100.00");
    expect(quote.exclusiveCharges).toEqual([
      { code: "charge_1", description: "Service fee", amount: "5.00" },
      { code: "charge_2", description: "Local levy", amount: "5.00" },
    ]);
    expect(quote.total).toBe("110.00");
  });

  it("rounds fractional UGX results to the nearest whole shilling", () => {
    const quote = calculateQuote({
      currency: "UGX",
      nights: 1,
      nightlyRate: "100",
      charges: [
        {
          name: "Rounding check",
          kind: "percentage",
          basisPoints: 125,
          mode: "exclusive",
          appliesTo: "base",
        },
      ],
    });

    expect(quote.exclusiveCharges[0]?.amount).toBe("1");
    expect(quote.total).toBe("101");
  });

  it("rejects amounts with unsupported fractional UGX precision", () => {
    expect(() =>
      calculateQuote({
        currency: "UGX",
        nights: 1,
        nightlyRate: "100.50",
      }),
    ).toThrow("more precision");
  });

  it("rejects negative, malformed and excessive inputs", () => {
    expect(() =>
      calculateQuote({
        currency: "UGX",
        nights: 1,
        nightlyRate: "-100",
      }),
    ).toThrow();

    expect(() =>
      calculateQuote({
        currency: "UGX",
        nights: 0,
        nightlyRate: "100",
      }),
    ).toThrow();

    expect(() =>
      calculateQuote({
        currency: "ugx",
        nights: 1,
        nightlyRate: "100",
      }),
    ).toThrow();
  });

  it("does not mutate caller-provided charge inputs", () => {
    const charges = [
      {
        name: "Service fee",
        kind: "fixed" as const,
        amount: "5.00",
        mode: "exclusive" as const,
      },
    ];
    const original = structuredClone(charges);

    calculateQuote({
      currency: "USD",
      nights: 1,
      nightlyRate: "50.00",
      charges,
    });

    expect(charges).toEqual(original);
  });
});
