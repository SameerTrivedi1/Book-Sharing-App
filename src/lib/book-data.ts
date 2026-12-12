import "server-only";
import type { BookStatus, Condition } from "./books";
import type { Category } from "./categories";
import { createClient } from "@/lib/supabase/server";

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
  created_at: string;
};

export type BookWithOwner = Book & {
  owner: { full_name: string; area: string | null; phone: string | null } | null;
};

const BOOK_COLUMNS = "id, owner_id, title, author, category, mrp, condition, photos, status, reject_reason, created_at";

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
