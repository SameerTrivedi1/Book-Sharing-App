"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { hasLocale, type Locale } from "@/i18n/config";
import { createClient } from "@/lib/supabase/server";
import { checkBook, REASON_MAX } from "@/lib/books";

export type BookFormState = {
  error?: string;
  fields?: Partial<Record<string, string>>;
  values?: Record<string, string>;
};

function readLang(formData: FormData): Locale {
  const lang = String(formData.get("lang") ?? "");
  return hasLocale(lang) ? lang : "en";
}

const text = (formData: FormData, key: string) => String(formData.get(key) ?? "");

/** Saves a new listing. Photos are already uploaded by the browser; we get their paths. */
export async function createBook(_prev: BookFormState, formData: FormData): Promise<BookFormState> {
  const lang = readLang(formData);
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect(`/${lang}/login?next=/${lang}/books/new`);

  const input = {
    title: text(formData, "title"),
    author: text(formData, "author"),
    category: text(formData, "category"),
    mrp: text(formData, "mrp"),
    condition: text(formData, "condition"),
    photos: formData.getAll("photos").map(String).filter(Boolean),
  };
  const values = { title: input.title, author: input.author, category: input.category, mrp: input.mrp, condition: input.condition };

  const { data: profile } = await supabase.from("profiles").select("area, phone").eq("id", auth.user.id).single();
  if (!profile?.area || !profile?.phone) return { error: "profileIncomplete", values };

  const result = checkBook(input, auth.user.id);
  if (!result.ok) return { fields: result.fields, values };

  const { error } = await supabase.from("books").insert(result.book);
  if (error) return { error: "generic", values };

  revalidatePath("/", "layout");
  redirect(`/${lang}/my-books?added=1`);
}

/** Takes the owner's own listing down, with its photos. */
export async function deleteBook(formData: FormData): Promise<void> {
  const lang = readLang(formData);
  const id = text(formData, "id");
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect(`/${lang}/login?next=/${lang}/my-books`);

  const { data: book } = await supabase.from("books").select("photos").eq("id", id).eq("owner_id", auth.user.id).single();
  if (book) {
    await supabase.from("books").delete().eq("id", id).eq("owner_id", auth.user.id);
    await supabase.storage.from("book-photos").remove(book.photos);
    revalidatePath("/", "layout");
  }
  redirect(`/${lang}/my-books?removed=1`);
}

/** An admin approves or rejects a listing. The database checks that the person is an admin. */
export async function reviewBook(formData: FormData): Promise<void> {
  const lang = readLang(formData);
  const id = text(formData, "id");
  const approve = text(formData, "decision") === "approve";
  const reason = text(formData, "reason").trim().slice(0, REASON_MAX);
  const supabase = await createClient();
  const { error } = await supabase.rpc("review_book", { book_id: id, approve, reason: reason || null });
  if (!error) revalidatePath("/", "layout");
  redirect(`/${lang}/admin/books?${error ? "failed=1" : approve ? "approved=1" : "rejected=1"}`);
}
