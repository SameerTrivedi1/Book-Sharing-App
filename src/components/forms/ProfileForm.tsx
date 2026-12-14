"use client";

import { useActionState, useId } from "react";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { AREAS } from "@/lib/areas";
import type { Profile } from "@/lib/auth";
import { saveProfile, type FormState } from "@/app/actions/auth";
import Field, { inputClass } from "./Field";
import FormMessage from "./FormMessage";
import SubmitButton from "./SubmitButton";

export default function ProfileForm({
  lang,
  dict,
  profile,
  notice,
}: {
  lang: Locale;
  dict: Dictionary;
  profile: Profile;
  notice?: string;
}) {
  const [state, action] = useActionState<FormState, FormData>(saveProfile, {});
  // Unique ids, because Next.js keeps recently visited pages (hidden) on the page.
  const uid = useId();
  const t = dict.profile;
  const err = (key?: string) =>
    key
      ? (t.errors as Record<string, string>)[key] ??
        (dict.auth.errors as Record<string, string>)[key] ??
        dict.auth.errors.generic
      : undefined;
  const v = state.values ?? {
    fullName: profile.full_name,
    area: profile.area ?? "",
    phone: profile.phone ?? "",
    language: profile.language,
    upiId: profile.upi_id ?? "",
  };
  const f = state.fields ?? {};
  const message = state.error
    ? { kind: "error" as const, text: err(state.error)! }
    : state.done === "saved"
      ? { kind: "success" as const, text: t.saved }
      : !state.fields && notice
        ? { kind: "success" as const, text: notice }
        : null;

  return (
    <form action={action} className="space-y-4" noValidate>
      <input type="hidden" name="lang" value={lang} />
      {message ? <FormMessage kind={message.kind}>{message.text}</FormMessage> : null}

      <Field id={uid + "email"} label={t.emailLabel}>
        <input id={uid + "email"} value={profile.email} readOnly disabled className={inputClass + " opacity-70"} />
      </Field>
      <Field id={uid + "fullName"} label={t.name} error={err(f.fullName)}>
        <input id={uid + "fullName"} name="fullName" autoComplete="name" required maxLength={80}
          defaultValue={v.fullName} aria-invalid={!!f.fullName} className={inputClass} />
      </Field>
      <Field id={uid + "area"} label={t.area} error={err(f.area)}>
        <select key={v.area} id={uid + "area"} name="area" defaultValue={v.area} aria-invalid={!!f.area} className={inputClass}>
          <option value="">{t.areaPlaceholder}</option>
          {AREAS.map((area) => (
            <option key={area} value={area}>
              {dict.areas[area]}
            </option>
          ))}
        </select>
      </Field>
      <Field id={uid + "phone"} label={t.phone} hint={t.phoneHint} error={err(f.phone)}>
        <input id={uid + "phone"} name="phone" type="tel" inputMode="tel" autoComplete="tel-national"
          placeholder={t.phonePlaceholder} defaultValue={v.phone} aria-invalid={!!f.phone} className={inputClass} />
      </Field>
      <Field id={uid + "upiId"} label={t.upiId} hint={t.upiIdHint} error={err(f.upiId)}>
        <input id={uid + "upiId"} name="upiId" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={320}
          placeholder={t.upiIdPlaceholder} defaultValue={v.upiId} aria-invalid={!!f.upiId} className={inputClass} />
      </Field>
      <fieldset>
        <legend className="mb-1 block text-sm font-medium">{t.language}</legend>
        <div className="flex gap-3">
          {(["en", "hi"] as const).map((code) => (
            <label key={code}
              className="flex flex-1 cursor-pointer items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2.5 has-[:checked]:border-brand has-[:checked]:ring-2 has-[:checked]:ring-brand/30">
              <input type="radio" name="language" value={code} defaultChecked={v.language === code} className="accent-[var(--brand)]" />
              {code === "en" ? "English" : "हिंदी"}
            </label>
          ))}
        </div>
      </fieldset>
      <SubmitButton label={t.save} working={dict.auth.working} />
    </form>
  );
}
