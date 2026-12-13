"use client";

import { useState } from "react";

/** Copies a value (like the UPI ID) so it can be pasted into a payment app. */
export default function CopyButton({ value, label, done }: { value: string; label: string; done: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button type="button"
      onClick={() => navigator.clipboard?.writeText(value).then(() => setCopied(true), () => {})}
      className="rounded-md border border-line px-2.5 py-1 text-xs font-medium hover:border-brand">
      {copied ? done : label}
    </button>
  );
}
