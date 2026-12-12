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
