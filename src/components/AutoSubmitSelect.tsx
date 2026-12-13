"use client";

import type { ComponentProps } from "react";

/** A drop-down that sends its form as soon as a choice is made. */
export default function AutoSubmitSelect(props: ComponentProps<"select">) {
  return <select {...props} onChange={(e) => e.currentTarget.form?.requestSubmit()} />;
}
