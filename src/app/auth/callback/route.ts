import { NextResponse, type NextRequest } from "next/server";
import { LOCALE_COOKIE, defaultLocale, hasLocale } from "@/i18n/config";
import { createClient } from "@/lib/supabase/server";
import { safeNextPath } from "@/lib/validation";

// Links in emails (confirm account, reset password) and Google sign-in come back here
// with a one-time code. We swap the code for a login, then send the person on.
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const saved = request.cookies.get(LOCALE_COOKIE)?.value ?? "";
  const lang = hasLocale(saved) ? saved : defaultLocale;
  const next = safeNextPath(searchParams.get("next"), `/${lang}`);
  const code = searchParams.get("code");

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(next, origin));
  }
  const nextLang = next.split("/")[1];
  const loginLang = hasLocale(nextLang) ? nextLang : lang;
  return NextResponse.redirect(new URL(`/${loginLang}/login?error=linkExpired`, origin));
}
