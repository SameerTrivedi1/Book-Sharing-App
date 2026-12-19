import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { hasLocale, type Locale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { getCurrentUser } from "@/lib/auth";
import { fill, formatDate } from "@/lib/format";
import { getNotifications, notificationHref } from "@/lib/notification-data";
import MarkRead from "@/components/MarkRead";
import PageShell from "@/components/PageShell";

export default async function NotificationsPage({ params }: PageProps<"/[lang]/notifications">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <PageShell title={dict.notify.title} subtitle={dict.notify.subtitle}>
      <Suspense fallback={<p className="text-muted">{dict.auth.working}</p>}>
        <Content lang={lang} dict={dict} />
      </Suspense>
    </PageShell>
  );
}

async function Content({ lang, dict }: { lang: Locale; dict: Dictionary }) {
  const user = await getCurrentUser();
  if (!user) redirect(`/${lang}/login?next=/${lang}/notifications`);
  const list = await getNotifications(user.id);
  const t = dict.notify;
  const unread = list.filter((n) => !n.read_at).length;
  if (list.length === 0) {
    return <p className="rounded-xl border border-dashed border-line px-4 py-10 text-center text-muted">{t.empty}</p>;
  }
  return (
    <>
      <MarkRead unread={unread} />
      <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
        {list.map((n) => (
          <li key={n.id} data-testid="notification">
            <Link href={notificationHref(lang, n)} className="flex gap-3 px-4 py-3 hover:bg-paper">
              <span aria-hidden className={"mt-1.5 h-2 w-2 shrink-0 rounded-full " + (n.read_at ? "bg-transparent" : "bg-brand")} />
              <span className="min-w-0 flex-1">
                <span className={"block " + (n.read_at ? "" : "font-semibold")}>
                  {fill((t.kinds as Record<string, string>)[n.kind] ?? t.kinds.generic, { title: n.rental?.book?.title ?? "" })}
                </span>
                <span className="block text-xs text-muted">{formatDate(n.created_at, lang, true)}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
