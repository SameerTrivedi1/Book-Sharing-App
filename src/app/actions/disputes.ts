"use server";

import { redirect } from "next/navigation";
import { refresh, revalidatePath } from "next/cache";
import { hasLocale, type Locale } from "@/i18n/config";
import { createClient } from "@/lib/supabase/server";
import { RETURN_GRADES } from "@/lib/pricing";

function readLang(formData: FormData): Locale {
  const lang = String(formData.get("lang") ?? "");
  return hasLocale(lang) ? lang : "en";
}
const text = (formData: FormData, key: string) => String(formData.get(key) ?? "");

const KNOWN_ERRORS = ["rental_not_found", "wrong_step", "reason_short", "already_open", "not_admin",
  "dispute_not_found", "already_resolved", "decision_needed", "cannot_regrade"] as const;
const errorName = (message?: string) => KNOWN_ERRORS.find((name) => message?.includes(name)) ?? "generic";

function done() {
  revalidatePath("/", "layout");
  refresh();
}

/** The reader or owner reports a problem with a rental. */
export async function raiseDispute(formData: FormData): Promise<void> {
  const lang = readLang(formData);
  const id = text(formData, "id");
  const reason = text(formData, "reason").trim().slice(0, 500);
  const back = `/${lang}/rentals/${id}`;
  if (reason.length < 10) redirect(`${back}?error=reason_short#problem`);
  const supabase = await createClient();
  const { error } = await supabase.rpc("raise_dispute", { rental_id: id, reason });
  done();
  redirect(`${back}?${error ? `error=${errorName(error.message)}` : "reported=1"}`);
}

/** An admin answers a problem report, optionally grading the return again. */
export async function resolveDispute(formData: FormData): Promise<void> {
  const lang = readLang(formData);
  const rentalId = text(formData, "rentalId");
  const grade = text(formData, "grade");
  const back = `/${lang}/rentals/${rentalId}`;
  const supabase = await createClient();
  const { error } = await supabase.rpc("resolve_dispute", {
    dispute_id: text(formData, "id"),
    decision: text(formData, "decision").trim().slice(0, 500),
    new_grade: (RETURN_GRADES as readonly string[]).includes(grade) ? grade : null,
  });
  done();
  redirect(`${back}?${error ? `error=${errorName(error.message)}` : "resolved=1"}`);
}
