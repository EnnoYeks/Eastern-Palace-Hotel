import { z } from "zod";

const decimalAmount = z
  .string()
  .regex(
    /^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/,
    "Use a non-negative decimal amount with at most two decimal places.",
  );

const currencyCode = z.string().regex(/^[A-Z]{3}$/);

const chargeSchema = z.discriminatedUnion("kind", [
  z.object({
    name: z.string().trim().min(1).max(80),
    kind: z.literal("fixed"),
    amount: decimalAmount,
    mode: z.literal("exclusive"),
  }),
  z.object({
    name: z.string().trim().min(1).max(80),
    kind: z.literal("percentage"),
    basisPoints: z.number().int().min(0).max(100_000),
    mode: z.literal("exclusive"),
    appliesTo: z.literal("base"),
  }),
]);

const pricingInputSchema = z.object({
  currency: currencyCode,
  nights: z.number().int().min(1).max(365),
  nightlyRate: decimalAmount,
  extraGuestCount: z.number().int().min(0).max(20).default(0),
  extraGuestNightlySupplement: decimalAmount.default("0"),
  inclusiveTaxBasisPoints: z.number().int().min(0).max(100_000).default(0),
  charges: z.array(chargeSchema).max(20).default([]),
});

export type PricingInput = z.input<typeof pricingInputSchema>;

export type QuoteLine = Readonly<{
  code: string;
  description: string;
  amount: string;
}>;

export type QuoteSnapshot = Readonly<{
  currency: string;
  nights: number;
  subtotal: string;
  inclusiveTax: string;
  exclusiveCharges: readonly QuoteLine[];
  total: string;
  calculationVersion: "1";
}>;

function minorUnitDigits(currency: string): number {
  // UGX is quoted in whole shillings. Other supported currencies use two
  // decimal places until an explicit currency policy says otherwise.
  return currency === "UGX" ? 0 : 2;
}

function parseMinorUnits(value: string, digits: number): bigint {
  const [whole, fraction = ""] = value.split(".");
  const scale = 10n ** BigInt(digits);
  const paddedFraction = (fraction + "0".repeat(digits)).slice(0, digits);

  if (fraction.length > digits && /[1-9]/.test(fraction.slice(digits))) {
    throw new Error(
      "Amount has more precision than the selected currency supports.",
    );
  }

  return BigInt(whole) * scale + BigInt(paddedFraction || "0");
}

function roundRatioHalfUp(numerator: bigint, denominator: bigint): bigint {
  if (denominator <= 0n) throw new Error("Denominator must be positive.");
  return (numerator + denominator / 2n) / denominator;
}

function formatMinorUnits(value: bigint, digits: number): string {
  const scale = 10n ** BigInt(digits);
  const whole = value / scale;
  if (digits === 0) return whole.toString();

  const fraction = (value % scale).toString().padStart(digits, "0");
  return `${whole}.${fraction}`;
}

/**
 * Pure quote calculation. It has no database, clock, locale or network
 * dependency, and never treats a quote as a confirmed reservation.
 */
export function calculateQuote(input: PricingInput): QuoteSnapshot {
  const parsed = pricingInputSchema.parse(input);
  const digits = minorUnitDigits(parsed.currency);
  const nightlyRate = parseMinorUnits(parsed.nightlyRate, digits);
  const supplement = parseMinorUnits(
    parsed.extraGuestNightlySupplement,
    digits,
  );
  const nights = BigInt(parsed.nights);

  const roomSubtotal = nightlyRate * nights;
  const supplementSubtotal =
    supplement * BigInt(parsed.extraGuestCount) * nights;
  const subtotal = roomSubtotal + supplementSubtotal;

  const inclusiveTax =
    parsed.inclusiveTaxBasisPoints === 0
      ? 0n
      : roundRatioHalfUp(
          subtotal * BigInt(parsed.inclusiveTaxBasisPoints),
          10_000n + BigInt(parsed.inclusiveTaxBasisPoints),
        );

  const exclusiveCharges = parsed.charges.map((charge, index) => {
    const amount =
      charge.kind === "fixed"
        ? parseMinorUnits(charge.amount, digits)
        : roundRatioHalfUp(
            subtotal * BigInt(charge.basisPoints),
            10_000n,
          );

    return {
      code: `charge_${index + 1}`,
      description: charge.name,
      amount: formatMinorUnits(amount, digits),
      minorAmount: amount,
    };
  });

  const chargesTotal = exclusiveCharges.reduce(
    (total, charge) => total + charge.minorAmount,
    0n,
  );

  return Object.freeze({
    currency: parsed.currency,
    nights: parsed.nights,
    subtotal: formatMinorUnits(subtotal, digits),
    inclusiveTax: formatMinorUnits(inclusiveTax, digits),
    exclusiveCharges: Object.freeze(
      exclusiveCharges.map(({ code, description, amount }) =>
        Object.freeze({ code, description, amount }),
      ),
    ),
    total: formatMinorUnits(subtotal + chargesTotal, digits),
    calculationVersion: "1" as const,
  });
}
