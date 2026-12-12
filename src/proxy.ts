import { NextResponse, type NextRequest } from "next/server";
import { LOCALE_COOKIE, hasLocale, pickLocale } from "@/i18n/config";
import { refreshSession } from "@/lib/supabase/proxy";

// Runs before every page:
// 1. Every page lives under /en/... or /hi/... A link without a language
//    (for example "/") is sent to the visitor's saved or preferred language.
// 2. Keeps a logged-in visitor's login fresh.
// (The language choice itself is saved by <RememberLanguage> in the browser.)
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const first = pathname.split("/")[1] ?? "";

  // Login links from emails and Google land on /auth/... with no language.
  if (first === "auth") return refreshSession(request);

  if (!hasLocale(first)) {
    const locale = pickLocale(
      request.cookies.get(LOCALE_COOKIE)?.value,
      request.headers.get("accept-language"),
    );
    const url = request.nextUrl.clone();
    url.pathname = `/${locale}${pathname === "/" ? "" : pathname}`;
    return NextResponse.redirect(url);
  }

  return refreshSession(request);
}

export const config = {
  // Skip Next.js internals and files such as favicon.ico or images.
  matcher: ["/((?!_next|api|.*\\..*).*)"],
};
