import { describe, expect, it } from "vitest";
import { daysLate } from "./format";

describe("daysLate", () => {
  it("is 0 on or before the due date", () => {
    expect(daysLate("2026-12-20T10:00:00+05:30", new Date("2026-12-20T23:00:00+05:30"))).toBe(0);
    expect(daysLate("2026-12-20T10:00:00+05:30", new Date("2026-12-18T10:00:00+05:30"))).toBe(0);
  });
  it("counts calendar days in India", () => {
    expect(daysLate("2026-12-20T10:00:00+05:30", new Date("2026-12-21T00:30:00+05:30"))).toBe(1);
    // 20:00 UTC on the 20th is already the 21st in India.
    expect(daysLate("2026-12-20T10:00:00+05:30", new Date("2026-12-20T20:00:00Z"))).toBe(1);
    expect(daysLate("2026-12-20T10:00:00+05:30", new Date("2026-12-25T09:00:00+05:30"))).toBe(5);
  });
});
