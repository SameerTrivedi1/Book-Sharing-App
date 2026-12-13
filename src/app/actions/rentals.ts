"use server";

import { redirect } from "next/navigation";
import { refresh, revalidatePath } from "next/cache";
import { hasLocale, type Locale } from "@/i18n/config";
import { createClient } from "@/lib/supabase/server";
import { RENTAL_PERIODS } from "@/lib/pricing";

function readLang(formData: FormData): Locale {
  const lang = String(formData.get("lang") ?? "");
  return hasLocale(lang) ? lang : "en";
}
const text = (formData: FormData, key: string) => String(formData.get(key) ?? "");

// Error names raised by the database functions, which the pages translate.
const KNOWN_ERRORS = ["not_logged_in", "bad_period", "book_not_found", "own_book", "not_available", "profile_incomplete",
  "already_requested", "rental_not_found", "already_decided", "too_late", "payment_waiting"] as const;
function errorName(message: string | undefined): string {
  return KNOWN_ERRORS.find((name) => message?.includes(name)) ?? "generic";
}

function done() {
  revalidatePath("/", "layout");
  refresh();
}

/** A renter asks to rent a book. The database works out the fee and deposit. */
export async function requestRental(formData: FormData): Promise<void> {
  const lang = readLang(formData);
  const bookId = text(formData, "bookId");
  const days = Number(text(formData, "days"));
  const back = `/${lang}/books/${bookId}`;
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect(`/${lang}/login?next=${back}`);
  if (!(RENTAL_PERIODS as readonly number[]).includes(days)) redirect(`${back}?error=bad_period`);

  const { error } = await supabase.rpc("request_rental", { book_id: bookId, days });
  done();
  if (error) redirect(`${back}?error=${errorName(error.message)}`);
  redirect(`/${lang}/rentals?requested=1`);
}

/** The owner accepts or declines a request. */
export async function respondRental(formData: FormData): Promise<void> {
  const lang = readLang(formData);
  const accept = text(formData, "decision") === "accept";
  const supabase = await createClient();
  const { error } = await supabase.rpc("respond_rental", {
    rental_id: text(formData, "id"),
    accept,
    reason: text(formData, "reason").trim().slice(0, 300) || null,
  });
  done();
  redirect(`/${lang}/requests?${error ? `error=${errorName(error.message)}` : accept ? "accepted=1" : "declined=1"}`);
}

/** The renter cancels before paying. */
export async function cancelRental(formData: FormData): Promise<void> {
  const lang = readLang(formData);
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_rental", { rental_id: text(formData, "id") });
  done();
  redirect(`/${lang}/rentals?${error ? `error=${errorName(error.message)}` : "cancelled=1"}`);
}
