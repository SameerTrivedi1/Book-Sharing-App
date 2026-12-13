import { isArea, type Area } from "./areas";
import { isCategory, type Category } from "./categories";

export type BookFilters = { q: string; category?: Category; area?: Area; page: number };

type Params = Record<string, string | string[] | undefined>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

/** Reads the browse page's address (?q=&category=&area=&page=), ignoring anything invalid. */
export function readFilters(params: Params): BookFilters {
  const q = first(params.q).trim().slice(0, 80);
  const category = first(params.category);
  const area = first(params.area);
  const page = Number.parseInt(first(params.page), 10);
  return {
    q,
    category: isCategory(category) ? category : undefined,
    area: isArea(area) ? area : undefined,
    page: Number.isFinite(page) && page >= 1 && page <= 500 ? page : 1,
  };
}

/** The search words, made safe for the database filter: letters, numbers, spaces and a few marks. */
export function searchTerm(q: string): string {
  return q
    .replace(/[^\p{L}\p{M}\p{N}\s'.&:-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** The browse page's address for these filters (empty ones left out). */
export function filtersToQuery(filters: Partial<BookFilters>): string {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.category) params.set("category", filters.category);
  if (filters.area) params.set("area", filters.area);
  if (filters.page && filters.page > 1) params.set("page", String(filters.page));
  const s = params.toString();
  return s ? `?${s}` : "";
}
