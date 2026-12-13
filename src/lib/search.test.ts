import { describe, expect, it } from "vitest";
import { filtersToQuery, readFilters, searchTerm } from "./search";

describe("readFilters", () => {
  it("reads valid filters", () => {
    expect(readFilters({ q: " gita ", category: "spiritual", area: "kakadeo", page: "2" })).toEqual({
      q: "gita",
      category: "spiritual",
      area: "kakadeo",
      page: 2,
    });
  });
  it("drops anything made up", () => {
    expect(readFilters({ category: "cooking", area: "mars", page: "-3" })).toEqual({
      q: "",
      category: undefined,
      area: undefined,
      page: 1,
    });
    expect(readFilters({ page: "abc" }).page).toBe(1);
  });
});

describe("searchTerm", () => {
  it("keeps words in English and Hindi", () => {
    expect(searchTerm("Rich Dad, Poor Dad")).toBe("Rich Dad Poor Dad");
    expect(searchTerm("गोदान")).toBe("गोदान");
  });
  it("removes characters that would change the database filter", () => {
    expect(searchTerm("a*b%c_(d),e")).toBe("a b c d e");
  });
});

describe("filtersToQuery", () => {
  it("builds the address, leaving out empty filters and page 1", () => {
    expect(filtersToQuery({ q: "habits", category: "selfHelp", page: 1 })).toBe("?q=habits&category=selfHelp");
    expect(filtersToQuery({})).toBe("");
    expect(filtersToQuery({ area: "kakadeo", page: 3 })).toBe("?area=kakadeo&page=3");
  });
});
