// The book categories, in the order the site shows them. Names live in the
// dictionaries under "categories".
export const CATEGORIES = [
  ["fiction", "📖"],
  ["selfHelp", "🌱"],
  ["motivational", "🔥"],
  ["psychology", "🧠"],
  ["history", "🏛️"],
  ["biography", "👤"],
  ["business", "💼"],
  ["spiritual", "🪔"],
  ["examPrep", "📝"],
  ["science", "🔬"],
  ["children", "🧸"],
  ["hindiLiterature", "✍️"],
] as const;

export type Category = (typeof CATEGORIES)[number][0];

export const CATEGORY_KEYS: readonly Category[] = CATEGORIES.map(([key]) => key);

export function isCategory(value: string): value is Category {
  return (CATEGORY_KEYS as readonly string[]).includes(value);
}
