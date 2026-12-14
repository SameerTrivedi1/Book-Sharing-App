import { describe, expect, it } from "vitest";
import { lateFee, rentalFee, settleRental, splitFee } from "./pricing";

describe("rentalFee", () => {
  // These rows come straight from the pricing model doc's table.
  it.each([
    [200, 7, 30], [400, 7, 40], [700, 7, 70],
    [200, 14, 45], [400, 14, 60], [700, 14, 105],
    [200, 21, 60], [400, 21, 80], [700, 21, 140],
    [200, 30, 75], [400, 30, 100], [700, 30, 175],
  ] as const)("₹%i book for %i days costs ₹%i", (mrp, days, fee) => {
    expect(rentalFee(mrp, days)).toBe(fee);
  });

  it("never goes below the minimum fee", () => {
    expect(rentalFee(50, 7)).toBe(30);
    expect(rentalFee(50, 30)).toBe(75);
  });

  it("rounds to whole rupees", () => {
    expect(rentalFee(355, 7)).toBe(36); // 35.5 rounds up
  });

  it("rejects a zero or negative MRP", () => {
    expect(() => rentalFee(0, 7)).toThrow();
    expect(() => rentalFee(-100, 14)).toThrow();
  });
});

describe("splitFee", () => {
  it("gives the owner 70% and the platform 30%", () => {
    expect(splitFee(60)).toEqual({ owner: 42, platform: 18 });
  });

  it("always adds back up to the full fee", () => {
    for (const fee of [30, 45, 61, 105, 137]) {
      const { owner, platform } = splitFee(fee);
      expect(owner + platform).toBe(fee);
    }
  });
});

import { depositFor } from "./pricing";

describe("depositFor", () => {
  it("is the full MRP for new renters", () => {
    expect(depositFor(499, 0)).toBe(499);
    expect(depositFor(499, 2)).toBe(499);
  });
  it("halves after 3 clean returns", () => {
    expect(depositFor(499, 3)).toBe(250);
    expect(depositFor(600, 10)).toBe(300);
  });
});

describe("settling a rental", () => {
  // ₹400 book, 14 days: fee ₹60, owner's share ₹42, new reader's deposit ₹400.
  const base = { mrp: 400, deposit: 400, ownerShare: 42, lateDays: 0 };

  it("a clean, on-time return gives the whole deposit back", () => {
    expect(settleRental({ ...base, grade: "normal" })).toEqual({ lateFee: 0, damageCharge: 0, refund: 400, payout: 42 });
  });

  it("late fee is 2% of MRP a day, at least ₹5 a day", () => {
    expect(lateFee(400, 3)).toBe(24);
    expect(lateFee(100, 3)).toBe(15);
    expect(lateFee(400, 0)).toBe(0);
    expect(settleRental({ ...base, lateDays: 3, grade: "normal" })).toEqual({ lateFee: 24, damageCharge: 0, refund: 376, payout: 42 + 17 });
  });

  it("minor damage costs 15% of MRP and major 50%, paid to the owner", () => {
    expect(settleRental({ ...base, grade: "minor" })).toEqual({ lateFee: 0, damageCharge: 60, refund: 340, payout: 102 });
    expect(settleRental({ ...base, grade: "major" })).toEqual({ lateFee: 0, damageCharge: 200, refund: 200, payout: 242 });
  });

  it("a lost book keeps the whole deposit for the owner, with no late fee", () => {
    expect(settleRental({ ...base, lateDays: 20, grade: "lost" })).toEqual({ lateFee: 0, damageCharge: 400, refund: 0, payout: 442 });
  });

  it("never takes more than the deposit", () => {
    // Trusted reader: deposit is half the MRP.
    const r = settleRental({ ...base, deposit: 200, lateDays: 10, grade: "major" });
    expect(r).toEqual({ lateFee: 0, damageCharge: 200, refund: 0, payout: 242 });
    const late = settleRental({ ...base, deposit: 200, lateDays: 30, grade: "normal" });
    expect(late.lateFee).toBe(200);
    expect(late.refund).toBe(0);
  });
});
