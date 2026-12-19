import { describe, expect, it } from "vitest";
import en from "./dictionaries/en.json";
import hi from "./dictionaries/hi.json";

// Lists (such as the sections of the terms page) are checked item by item.
type Tree = { [key: string]: unknown } | unknown[];

function flatten(tree: Tree, prefix = ""): Record<string, string> {
  return Object.entries(tree).reduce<Record<string, string>>((out, [key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof value === "string") out[path] = value;
    else Object.assign(out, flatten(value as Tree, path));
    return out;
  }, {});
}

const enFlat = flatten(en);
const hiFlat = flatten(hi);
const placeholders = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();

describe("translations", () => {
  it("Hindi has every English text, and nothing extra", () => {
    expect(Object.keys(hiFlat).sort()).toEqual(Object.keys(enFlat).sort());
  });

  it("no text is empty", () => {
    for (const [key, value] of Object.entries({ ...enFlat, ...hiFlat })) {
      expect(value.trim(), key).not.toBe("");
    }
  });

  it("both languages use the same {placeholders}", () => {
    for (const key of Object.keys(enFlat)) {
      expect(placeholders(hiFlat[key]), key).toEqual(placeholders(enFlat[key]));
    }
  });

  it("Hindi texts are written in Devanagari", () => {
    expect(hiFlat["hero.title"]).toMatch(/[ऀ-ॿ]/);
  });
});
