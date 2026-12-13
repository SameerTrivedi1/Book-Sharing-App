import { describe, expect, it } from "vitest";
import { rentalFee, splitFee } from "./pricing";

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
