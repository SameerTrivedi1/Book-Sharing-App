import "server-only";
import type { Locale } from "./config";
import en from "./dictionaries/en.json";

// Each language's words live in one JSON file: dictionaries/en.json and hi.json.
// To change any text on the site, edit those files.
const dictionaries = {
  en: () => import("./dictionaries/en.json").then((m) => m.default),
  hi: () => import("./dictionaries/hi.json").then((m) => m.default),
};

export type Dictionary = typeof en;

export async function getDictionary(locale: Locale): Promise<Dictionary> {
  return dictionaries[locale]();
}
