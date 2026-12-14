// Pricing rules from "Book rental pricing model v1 (Kanpur)".
// All amounts are in Indian rupees (₹).

export const RENTAL_PERIODS = [7, 14, 21, 30] as const;
export type RentalPeriod = (typeof RENTAL_PERIODS)[number];

/** Share of the book's MRP charged for each rental length, plus a minimum fee. */
export const RENTAL_RATES: Record<RentalPeriod, { percent: number; minimumFee: number }> = {
  7: { percent: 10, minimumFee: 30 },
  14: { percent: 15, minimumFee: 45 },
  21: { percent: 20, minimumFee: 60 },
  30: { percent: 25, minimumFee: 75 },
};

/** The owner keeps 70% of the rental fee; the platform keeps 30%. */
export const OWNER_SHARE_PERCENT = 70;

/** Rental fee for a book, rounded to the nearest rupee, never below the minimum. */
export function rentalFee(mrp: number, days: RentalPeriod): number {
  if (!Number.isFinite(mrp) || mrp <= 0) {
    throw new Error("MRP must be a positive number");
  }
  const { percent, minimumFee } = RENTAL_RATES[days];
  return Math.max(Math.round((mrp * percent) / 100), minimumFee);
}

/** How a rental fee is split between the book owner and the platform. */
export function splitFee(fee: number): { owner: number; platform: number } {
  const owner = Math.round((fee * OWNER_SHARE_PERCENT) / 100);
  return { owner, platform: fee - owner };
}

/** After this many clean returns, a renter pays only half the MRP as deposit. */
export const CLEAN_RETURNS_FOR_HALF_DEPOSIT = 3;

/** Refundable deposit: the full MRP for new renters, half after 3 clean returns. */
export function depositFor(mrp: number, cleanReturns: number): number {
  return cleanReturns >= CLEAN_RETURNS_FOR_HALF_DEPOSIT ? Math.round(mrp * 0.5) : mrp;
}

/** Late returns cost 2% of MRP for each day late, at least ₹5 a day. */
export function lateFee(mrp: number, lateDays: number): number {
  return Math.max(lateDays, 0) * Math.max(Math.round(mrp * 0.02), 5);
}

/** How a returned book is graded, from the damage grades in the pricing model. */
export const RETURN_GRADES = ["normal", "minor", "major", "lost"] as const;
export type ReturnGrade = (typeof RETURN_GRADES)[number];

/** Damage charge: nothing for normal wear, 15% or 50% of MRP, or the whole deposit if lost. */
export function damageCharge(mrp: number, deposit: number, grade: ReturnGrade): number {
  switch (grade) {
    case "minor": return Math.round(mrp * 0.15);
    case "major": return Math.round(mrp * 0.5);
    case "lost": return deposit;
    default: return 0;
  }
}

/** After this many days late, a book is treated as lost (the deposit goes to the owner). */
export const LATE_DAYS_COUNTED_AS_LOST = 14;

/**
 * Who gets what when a rental ends. Damage and late fees come out of the deposit (never
 * more than the deposit); the reader gets the rest back. The owner gets their share of
 * the fee, the damage charge, and 70% of the late fee. Matches settle_rental() in the database.
 */
export function settleRental(r: { mrp: number; deposit: number; ownerShare: number; lateDays: number; grade: ReturnGrade }) {
  const late = r.grade === "lost" ? 0 : lateFee(r.mrp, r.lateDays);
  const damage = Math.min(r.deposit, damageCharge(r.mrp, r.deposit, r.grade));
  const lateTaken = Math.min(r.deposit - damage, late);
  return {
    lateFee: lateTaken,
    damageCharge: damage,
    refund: r.deposit - damage - lateTaken,
    payout: r.ownerShare + damage + Math.round(lateTaken * 0.7),
  };
}
