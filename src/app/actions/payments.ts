"use server";

import { redirect } from "next/navigation";
import { refresh, revalidatePath } from "next/cache";
import { hasLocale, type Locale } from "@/i18n/config";
import { createClient } from "@/lib/supabase/server";
import { normalizeReference } from "@/lib/upi";

function readLang(formData: FormData): Locale {
  const lang = String(formData.get("lang") ?? "");
  return hasLocale(lang) ? lang : "en";
}
const text = (formData: FormData, key: string) => String(formData.get(key) ?? "");

const KNOWN_ERRORS = ["bad_reference", "rental_not_found", "not_payable", "already_submitted", "reference_used",
  "not_admin", "payment_not_found", "already_checked"] as const;
const errorName = (message?: string) => KNOWN_ERRORS.find((name) => message?.includes(name)) ?? "generic";

function done() {
  revalidatePath("/", "layout");
  refresh();
}

/** The reader sends in the UPI reference of their payment. */
export async function submitPayment(formData: FormData): Promise<void> {
  const lang = readLang(formData);
  const rentalId = text(formData, "rentalId");
  const back = `/${lang}/rentals/${rentalId}/pay`;
  const reference = normalizeReference(text(formData, "reference"));
  if (!reference) redirect(`${back}?error=bad_reference`);
  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_payment", { rental_id: rentalId, reference });
  done();
  if (error) redirect(`${back}?error=${errorName(error.message)}`);
  redirect(`/${lang}/rentals?paid=1`);
}

/** An admin confirms a payment arrived, or says it didn't. */
export async function checkPayment(formData: FormData): Promise<void> {
  const lang = readLang(formData);
  const received = text(formData, "decision") === "received";
  const supabase = await createClient();
  const { error } = await supabase.rpc("check_payment", {
    payment_id: text(formData, "id"),
    received,
    note: text(formData, "note").trim().slice(0, 300) || null,
  });
  done();
  redirect(`/${lang}/admin/payments?${error ? `error=${errorName(error.message)}` : received ? "confirmed=1" : "rejected=1"}`);
}
