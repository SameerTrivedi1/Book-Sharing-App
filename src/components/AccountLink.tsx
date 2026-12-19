import Link from "next/link";
import { fill } from "@/lib/format";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { getCurrentProfile } from "@/lib/auth";
import { countUnread } from "@/lib/notification-data";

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
  const unread = await countUnread(profile.id);
  return (
    <>
    <Link href={`/${lang}/notifications`} className="relative grid h-9 w-9 place-items-center rounded-full border border-line bg-surface"
      aria-label={unread ? fill(dict.notify.unreadLabel, { count: unread }) : dict.notify.title} data-testid="bell">
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
        <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
      </svg>
      {unread ? (
        <span className="absolute -top-1 -right-1 grid h-5 min-w-5 place-items-center rounded-full bg-brand px-1 text-[11px] font-bold text-white" data-testid="unread">
          {unread > 9 ? "9+" : unread}
        </span>
      ) : null}
    </Link>
    <Link href={`/${lang}/profile`} className={base} aria-label={dict.nav.profile} title={dict.nav.profile}>
      <span aria-hidden className="grid h-6 w-6 place-items-center rounded-full bg-leaf text-xs font-bold text-white">
        {firstName.charAt(0).toUpperCase()}
      </span>
      <span className="hidden max-w-24 truncate sm:inline">{firstName}</span>
    </Link>
    </>
  );
}

export function AccountLinkPlaceholder() {
  return <span aria-hidden className="block h-9 w-9 rounded-full border border-line sm:w-20" />;
}
