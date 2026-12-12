import type { ReactNode } from "react";

/** A wider page with a heading, for lists such as "My books". */
export default function PageShell({ title, subtitle, action, children }: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">{title}</h1>
          {subtitle ? <p className="mt-1 text-muted">{subtitle}</p> : null}
        </div>
        {action}
      </div>
      <div className="mt-6">{children}</div>
    </div>
  );
}

export const buttonClass = "inline-flex items-center justify-center rounded-lg bg-brand px-5 py-2.5 font-semibold text-white";
export const quietButtonClass =
  "inline-flex items-center justify-center rounded-lg border border-line bg-surface px-4 py-2.5 font-medium";
