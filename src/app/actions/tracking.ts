"use server";

import { redirect } from "next/navigation";
import { refresh, revalidatePath } from "next/cache";
import { hasLocale, type Locale } from "@/i18n/config";
import { createClient } from "@/lib/supabase/server";
import { RETURN_GRADES } from "@/lib/pricing";
import { normalizeReference } from "@/lib/upi";

function readLang(formData: FormData): Locale {
  const lang = String(formData.get("lang") ?? "");
  return hasLocale(lang) ? lang : "en";
}
const text = (formData: FormData, key: string) => String(formData.get(key) ?? "");

// Error names raised by the database functions, which the pages translate.
const KNOWN_ERRORS = ["rental_not_found", "wrong_step", "photos_needed", "bad_photo", "not_admin", "bad_grade",
  "already_settled", "bad_kind", "bad_reference", "nothing_to_pay", "already_submitted", "reference_used"] as const;
const errorName = (message?: string) => KNOWN_ERRORS.find((name) => message?.includes(name)) ?? "generic";

function done() {
  revalidatePath("/", "layout");
  refresh();
}

export type ConditionFormState = { error?: string };

/**
 * The owner hands the book over, or marks it returned. The browser has already
 * uploaded the condition photos; we get their paths.
 */
export async function saveCondition(_prev: ConditionFormState, formData: FormData): Promise<ConditionFormState> {
  const lang = readLang(formData);
  const id = text(formData, "id");
  const stage = text(formData, "stage");
  const photos = formData.getAll("photos").map(String).filter(Boolean);
  const supabase = await createClient();
  const { error } = stage === "handover"
    ? await supabase.rpc("hand_over", { rental_id: id, photos })
    : await supabase.rpc("mark_returned", {
        rental_id: id,
        photos,
        damaged: text(formData, "damaged") === "yes",
        note: text(formData, "note").trim().slice(0, 300) || null,
      });
  if (error) return { error: errorName(error.message) };
  done();
  redirect(`/${lang}/rentals/${id}?${stage === "handover" ? "handedOver=1" : "returned=1"}`);
}

/** An admin decides how the book came back; the database works out the refund and payout. */
export async function settleRental(formData: FormData): Promise<void> {
  const lang = readLang(formData);
  const id = text(formData, "id");
  const grade = text(formData, "grade");
  const back = `/${lang}/rentals/${id}`;
  if (!(RETURN_GRADES as readonly string[]).includes(grade)) redirect(`${back}?error=bad_grade`);
  const supabase = await createClient();
  const { error } = await supabase.rpc("settle_rental", { rental_id: id, grade });
  done();
  redirect(`${back}?${error ? `error=${errorName(error.message)}` : "settled=1"}`);
}

/** An admin records a deposit refund or owner payout they sent by UPI. */
export async function recordSettlementPayment(formData: FormData): Promise<void> {
  const lang = readLang(formData);
  const id = text(formData, "id");
  const back = `/${lang}/rentals/${id}`;
  const reference = normalizeReference(text(formData, "reference"));
  if (!reference) redirect(`${back}?error=bad_reference`);
  const supabase = await createClient();
  const { error } = await supabase.rpc("record_settlement_payment", { rental_id: id, kind: text(formData, "kind"), reference });
  done();
  redirect(`${back}?${error ? `error=${errorName(error.message)}` : "recorded=1"}`);
}
