import type { ReactNode } from "react";

/** A labelled form box with an optional hint and error message under it. */
export default function Field({
  id,
  label,
  hint,
  error,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium">
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} role="alert" className="mt-1 text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="mt-1 text-sm text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export const inputClass =
  "block w-full rounded-lg border border-line bg-surface px-3 py-2.5 text-base text-ink " +
  "placeholder:text-muted focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/30 " +
  "aria-[invalid=true]:border-red-500";
