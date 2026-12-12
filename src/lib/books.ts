import { isCategory, type Category } from "./categories";

// Rules for listing a book. Each check returns the name of a translated error
// message (keys in the dictionaries under "books.errors"), or nothing if fine.

export const CONDITIONS = ["likeNew", "good", "fair"] as const;
export type Condition = (typeof CONDITIONS)[number];

export const BOOK_STATUSES = ["pending", "approved", "rejected"] as const;
export type BookStatus = (typeof BOOK_STATUSES)[number];

export const MIN_MRP = 50;
export const MAX_MRP = 20000;
export const MAX_PHOTOS = 4;
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
export const TITLE_MAX = 150;
export const AUTHOR_MAX = 100;
export const REASON_MAX = 300;

export type BookInput = {
  title: string;
  author: string;
  category: string;
  mrp: string;
  condition: string;
  photos: string[];
};

export type CleanBook = {
  title: string;
  author: string;
  category: Category;
  mrp: number;
  condition: Condition;
  photos: string[];
};

/** Reads an MRP typed as "450", "₹450" or "1,200"; whole rupees only. */
export function parseMrp(value: string): number | null {
  const cleaned = value.replace(/[₹,\s]/g, "").replace(/^rs\.?/i, "");
  if (!/^\d+$/.test(cleaned)) return null;
  return Number(cleaned);
}

/** A photo path must be "<owner id>/<random id>.jpg" inside the owner's own folder. */
const PHOTO_PATH = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|jpeg|png|webp)$/;

export function isOwnPhotoPath(path: string, ownerId: string): boolean {
  return PHOTO_PATH.test(path) && path.startsWith(`${ownerId}/`);
}

export function checkBook(
  input: BookInput,
  ownerId: string,
): { ok: true; book: CleanBook } | { ok: false; fields: Partial<Record<keyof BookInput, string>> } {
  const fields: Partial<Record<keyof BookInput, string>> = {};
  const title = input.title.trim().replace(/\s+/g, " ");
  const author = input.author.trim().replace(/\s+/g, " ");

  if (!title) fields.title = "titleRequired";
  else if (title.length > TITLE_MAX) fields.title = "titleTooLong";

  if (!author) fields.author = "authorRequired";
  else if (author.length > AUTHOR_MAX) fields.author = "authorTooLong";

  if (!isCategory(input.category)) fields.category = "categoryRequired";

  const mrp = parseMrp(input.mrp);
  if (!input.mrp.trim()) fields.mrp = "mrpRequired";
  else if (mrp === null) fields.mrp = "mrpInvalid";
  else if (mrp < MIN_MRP || mrp > MAX_MRP) fields.mrp = "mrpRange";

  if (!(CONDITIONS as readonly string[]).includes(input.condition)) fields.condition = "conditionRequired";

  if (input.photos.length === 0) fields.photos = "photosRequired";
  else if (input.photos.length > MAX_PHOTOS) fields.photos = "photosTooMany";
  else if (!input.photos.every((p) => isOwnPhotoPath(p, ownerId))) fields.photos = "photosInvalid";

  if (Object.keys(fields).length) return { ok: false, fields };
  return {
    ok: true,
    book: {
      title,
      author,
      category: input.category as Category,
      mrp: mrp!,
      condition: input.condition as Condition,
      photos: input.photos,
    },
  };
}
