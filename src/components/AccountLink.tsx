import Link from "next/link";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { getCurrentProfile } from "@/lib/auth";

function PersonIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21a8 8 0 0 1 16 0" />
    </svg>
  );
}

const base =
  "flex h-9 items-center gap-2 rounded-full border border-line bg-surface px-2.5 text-sm font-medium sm:px-3";

/** "Log in" for visitors; the person's first name (linking to their profile) once logged in. */
export default async function AccountLink({ lang, dict }: { lang: Locale; dict: Dictionary }) {
  const profile = await getCurrentProfile();
  if (!profile) {
    return (
      <Link href={`/${lang}/login`} className={base} aria-label={dict.nav.login}>
        <PersonIcon />
        <span className="hidden sm:inline">{dict.nav.login}</span>
      </Link>
    );
  }
  const firstName = profile.full_name.split(" ")[0] || dict.nav.profile;
  return (
    <Link href={`/${lang}/profile`} className={base} aria-label={dict.nav.profile} title={dict.nav.profile}>
      <span aria-hidden className="grid h-6 w-6 place-items-center rounded-full bg-leaf text-xs font-bold text-white">
        {firstName.charAt(0).toUpperCase()}
      </span>
      <span className="hidden max-w-24 truncate sm:inline">{firstName}</span>
    </Link>
  );
}

export function AccountLinkPlaceholder() {
  return <span aria-hidden className="block h-9 w-9 rounded-full border border-line sm:w-20" />;
}
