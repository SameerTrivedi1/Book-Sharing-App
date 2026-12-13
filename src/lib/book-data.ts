import "server-only";
import type { BookStatus, Condition } from "./books";
import type { Category } from "./categories";
import { createClient } from "@/lib/supabase/server";
import { searchTerm, type BookFilters } from "./search";

export type Book = {
  id: string;
  owner_id: string;
  title: string;
  author: string;
  category: Category;
  mrp: number;
  condition: Condition;
  photos: string[];
  status: BookStatus;
  reject_reason: string | null;
  area: string | null;
  is_available: boolean;
  created_at: string;
};

export type BookWithOwner = Book & {
  owner: { full_name: string; area: string | null; phone: string | null } | null;
};

const BOOK_COLUMNS = "id, owner_id, title, author, category, mrp, condition, photos, status, reject_reason, area, is_available, created_at";

/** The web address of a photo in the public "book-photos" storage bucket. */
export function photoUrl(path: string): string {
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/book-photos/${path}`;
}

/** Books the logged-in person has listed, newest first. */
export async function getMyBooks(ownerId: string): Promise<Book[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("books")
    .select(BOOK_COLUMNS)
    .eq("owner_id", ownerId)
    .order("created_at", { ascending: false });
  return (data ?? []) as Book[];
}

/** Books waiting for an admin, oldest first so nobody waits too long. Admins only (RLS). */
export async function getPendingBooks(): Promise<BookWithOwner[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("books")
    .select(`${BOOK_COLUMNS}, owner:profiles!books_owner_id_fkey(full_name, area, phone)`)
    .eq("status", "pending")
    .order("created_at", { ascending: true });
  return (data ?? []) as unknown as BookWithOwner[];
}

export const PAGE_SIZE = 24;

/** Live books matching the filters, newest first, with the total number of matches. */
export async function searchBooks(filters: BookFilters): Promise<{ books: Book[]; total: number }> {
  const supabase = await createClient();
  let query = supabase.from("books").select(BOOK_COLUMNS, { count: "exact" }).eq("status", "approved");
  const term = searchTerm(filters.q);
  if (term) query = query.or(`title.ilike.*${term}*,author.ilike.*${term}*`);
  if (filters.category) query = query.eq("category", filters.category);
  if (filters.area) query = query.eq("area", filters.area);
  const from = (filters.page - 1) * PAGE_SIZE;
  const { data, count } = await query.order("created_at", { ascending: false }).range(from, from + PAGE_SIZE - 1);
  return { books: (data ?? []) as Book[], total: count ?? 0 };
}

/** One book: live books for everyone; owners and admins also see theirs while pending. */
export async function getBook(id: string): Promise<Book | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = await createClient();
  const { data } = await supabase.from("books").select(BOOK_COLUMNS).eq("id", id).maybeSingle();
  return (data as Book | null) ?? null;
}

/** How many books are waiting for an admin. Admins only (others get 0, because of RLS). */
export async function countPendingBooks(): Promise<number> {
  const supabase = await createClient();
  const { count } = await supabase.from("books").select("id", { count: "exact", head: true }).eq("status", "pending");
  return count ?? 0;
}
