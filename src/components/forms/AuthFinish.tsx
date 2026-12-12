"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { readEmailLinkHash } from "@/lib/auth-link";
import { createClient } from "@/lib/supabase/client";
import FormMessage from "./FormMessage";

/**
 * Finishes logging in after someone taps the link in a confirmation or
 * password-reset email, then sends them to their profile or the new-password page.
 */
export default function AuthFinish({ lang, t }: { lang: Locale; t: Dictionary["auth"] }) {
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const result = readEmailLinkHash(window.location.hash);
    // Remove the tokens from the address bar straight away.
    window.history.replaceState(null, "", window.location.pathname);
    let cancelled = false;
    (async () => {
      if (!result.ok) {
        if (!cancelled) setError(t.errors[result.reason]);
        return;
      }
      const { error: sessionError } = await createClient().auth.setSession({
        access_token: result.accessToken,
        refresh_token: result.refreshToken,
      });
      if (sessionError) {
        if (!cancelled) setError(t.errors.linkExpired);
        return;
      }
      // A full page load, so the header and every page see the new login.
      window.location.replace(
        result.type === "recovery" ? `/${lang}/reset-password` : `/${lang}/profile?welcome=1`,
      );
    })();
    return () => {
      cancelled = true;
    };
  }, [lang, t]);

  if (!error) return <p className="text-muted">{t.working}</p>;
  return (
    <div className="space-y-4">
      <FormMessage kind="error">{error}</FormMessage>
      <p className="text-center text-sm">
        <Link href={`/${lang}/login`} className="font-medium text-brand-text underline-offset-2 hover:underline">
          {t.toLogin}
        </Link>
      </p>
    </div>
  );
}
