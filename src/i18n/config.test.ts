import { describe, expect, it } from "vitest";
import { pickLocale } from "./config";

describe("pickLocale", () => {
  it("uses the saved choice first", () => {
    expect(pickLocale("hi", "en-US,en")).toBe("hi");
  });
  it("ignores a saved value it does not know", () => {
    expect(pickLocale("fr", "hi-IN,hi;q=0.9")).toBe("hi");
  });
  it("follows the browser's preferred language", () => {
    expect(pickLocale(undefined, "hi-IN,hi;q=0.9,en;q=0.8")).toBe("hi");
    expect(pickLocale(undefined, "en-IN,en;q=0.9,hi;q=0.8")).toBe("en");
  });
  it("respects quality weights", () => {
    expect(pickLocale(undefined, "en;q=0.5,hi;q=0.9")).toBe("hi");
  });
  it("falls back to English", () => {
    expect(pickLocale(undefined, null)).toBe("en");
    expect(pickLocale(undefined, "fr-FR,de")).toBe("en");
  });
});
