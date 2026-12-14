import { isArea } from "./areas";
import { hasLocale } from "@/i18n/config";

// Each check returns the name of a translated error message, or nothing if the value is fine.
// Error names match keys in the dictionaries ("auth.errors" and "profile.errors").

export type FieldErrors = Partial<Record<string, string>>;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function checkName(name: string): string | undefined {
  const trimmed = name.trim();
  if (!trimmed) return "nameRequired";
  if (trimmed.length > 80) return "nameTooLong";
}

export function checkEmail(email: string): string | undefined {
  if (!EMAIL.test(email.trim())) return "emailInvalid";
}

export function checkPassword(password: string): string | undefined {
  if (password.length < 8) return "passwordShort";
}

/** Accepts "98765 43210", "+91 9876543210", "09876543210"; returns the 10 digits. */
export function normalizePhone(phone: string): string | null {
  let digits = phone.replace(/[\s-]/g, "");
  if (digits.startsWith("+91")) digits = digits.slice(3);
  else if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  return /^[6-9]\d{9}$/.test(digits) ? digits : null;
}

/** A UPI ID such as "name@okaxis": null when left empty, undefined when it isn't one. */
export function normalizeUpiId(value: string): string | null | undefined {
  const id = value.trim().toLowerCase();
  if (!id) return null;
  return /^[a-z0-9._-]{2,255}@[a-z][a-z0-9._-]{1,63}$/.test(id) ? id : undefined;
}

export type ProfileInput = {
  fullName: string;
  area: string;
  phone: string;
  language: string;
  upiId?: string;
};

export type CleanProfile = {
  full_name: string;
  area: string | null;
  phone: string | null;
  language: "en" | "hi";
  upi_id: string | null;
};

export function checkProfile(input: ProfileInput):
  | { ok: true; value: CleanProfile }
  | { ok: false; errors: FieldErrors } {
  const errors: FieldErrors = {};
  const nameError = checkName(input.fullName);
  if (nameError) errors.fullName = nameError;
  if (input.area && !isArea(input.area)) errors.area = "areaInvalid";
  let phone: string | null = null;
  if (input.phone.trim()) {
    phone = normalizePhone(input.phone);
    if (!phone) errors.phone = "phoneInvalid";
  }
  const upiId = normalizeUpiId(input.upiId ?? "");
  if (upiId === undefined) errors.upiId = "upiInvalid";
  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    value: {
      full_name: input.fullName.trim(),
      area: input.area || null,
      phone,
      upi_id: upiId ?? null,
      language: hasLocale(input.language) ? input.language : "en",
    },
  };
}

/** Turns a Supabase sign-in error into one of our translated messages. */
export function authErrorKey(error: { code?: string; status?: number; message?: string }): string {
  switch (error.code) {
    case "invalid_credentials":
      return "badLogin";
    case "email_exists":
    case "user_already_exists":
      return "emailTaken";
    case "email_not_confirmed":
      return "emailNotConfirmed";
    case "weak_password":
      return "passwordShort";
    case "email_address_invalid":
      return "emailInvalid";
    case "over_request_rate_limit":
    case "over_email_send_rate_limit":
      return "tooMany";
    case "otp_expired":
    case "flow_state_expired":
    case "flow_state_not_found":
    case "bad_code_verifier":
      return "linkExpired";
  }
  if (error.status === 429) return "tooMany";
  return "generic";
}

/** Only allow redirects to our own pages, never to another website. */
export function safeNextPath(next: string | null | undefined, fallback: string): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) {
    return fallback;
  }
  return next;
}
