import { describe, expect, it } from "vitest";
import { checkBook, isOwnPhotoPath, parseMrp } from "./books";

const owner = "11111111-1111-4111-8111-111111111111";
const photo = `${owner}/22222222-2222-4222-8222-222222222222.jpg`;
const good = {
  title: "  Atomic   Habits ",
  author: "James Clear",
  category: "selfHelp",
  mrp: "₹499",
  condition: "good",
  photos: [photo],
};

describe("parseMrp", () => {
  it("reads common ways of writing a price", () => {
    expect(parseMrp("450")).toBe(450);
    expect(parseMrp("₹ 1,200")).toBe(1200);
    expect(parseMrp("Rs. 300")).toBe(300);
  });
  it("refuses decimals, negatives and words", () => {
    expect(parseMrp("99.5")).toBeNull();
    expect(parseMrp("-10")).toBeNull();
    expect(parseMrp("abc")).toBeNull();
  });
});

describe("isOwnPhotoPath", () => {
  it("accepts a photo in the owner's folder", () => {
    expect(isOwnPhotoPath(photo, owner)).toBe(true);
  });
  it("refuses someone else's folder or odd paths", () => {
    expect(isOwnPhotoPath(photo, "33333333-3333-4333-8333-333333333333")).toBe(false);
    expect(isOwnPhotoPath(`${owner}/../x.jpg`, owner)).toBe(false);
    expect(isOwnPhotoPath(`${owner}/22222222-2222-4222-8222-222222222222.exe`, owner)).toBe(false);
  });
});

describe("checkBook", () => {
  it("cleans a valid book", () => {
    const result = checkBook(good, owner);
    expect(result).toEqual({
      ok: true,
      book: { title: "Atomic Habits", author: "James Clear", category: "selfHelp", mrp: 499, condition: "good", photos: [photo] },
    });
  });

  it("names every problem", () => {
    const result = checkBook({ title: " ", author: "", category: "cooking", mrp: "", condition: "new", photos: [] }, owner);
    expect(result).toEqual({
      ok: false,
      fields: {
        title: "titleRequired",
        author: "authorRequired",
        category: "categoryRequired",
        mrp: "mrpRequired",
        condition: "conditionRequired",
        photos: "photosRequired",
      },
    });
  });

  it("keeps MRP between ₹50 and ₹20,000", () => {
    expect(checkBook({ ...good, mrp: "49" }, owner)).toMatchObject({ fields: { mrp: "mrpRange" } });
    expect(checkBook({ ...good, mrp: "20001" }, owner)).toMatchObject({ fields: { mrp: "mrpRange" } });
    expect(checkBook({ ...good, mrp: "50" }, owner).ok).toBe(true);
    expect(checkBook({ ...good, mrp: "12.5" }, owner)).toMatchObject({ fields: { mrp: "mrpInvalid" } });
  });

  it("allows 1 to 4 photos, all the owner's own", () => {
    expect(checkBook({ ...good, photos: Array(5).fill(photo) }, owner)).toMatchObject({ fields: { photos: "photosTooMany" } });
    expect(checkBook({ ...good, photos: ["someone/else.jpg"] }, owner)).toMatchObject({ fields: { photos: "photosInvalid" } });
  });

  it("limits title and author length", () => {
    expect(checkBook({ ...good, title: "x".repeat(151) }, owner)).toMatchObject({ fields: { title: "titleTooLong" } });
    expect(checkBook({ ...good, author: "x".repeat(101) }, owner)).toMatchObject({ fields: { author: "authorTooLong" } });
  });
});

import { fitWithin } from "./photo-resize";

describe("fitWithin", () => {
  it("shrinks big photos to 1600px on the longest side, keeping the shape", () => {
    expect(fitWithin(4000, 3000)).toEqual({ width: 1600, height: 1200 });
    expect(fitWithin(3000, 4000)).toEqual({ width: 1200, height: 1600 });
  });
  it("leaves small photos alone", () => {
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 });
  });
});
