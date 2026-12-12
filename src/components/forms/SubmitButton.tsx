"use client";

import { useFormStatus } from "react-dom";

/** The main button of a form. Shows "Please wait…" while the form is being sent. */
export default function SubmitButton({ label, working }: { label: string; working: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="w-full rounded-lg bg-brand px-5 py-3 font-semibold text-white transition-opacity disabled:opacity-60"
    >
      {pending ? working : label}
    </button>
  );
}
