/** Fills "{name}" placeholders in a translated sentence. */
export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key) =>
    key in values ? String(values[key]) : match,
  );
}

const IST = "Asia/Kolkata";

/** A date (and optionally time) as people in India read it, in English or Hindi. */
export function formatDate(iso: string, lang: "en" | "hi", withTime = false): string {
  return new Date(iso).toLocaleString(lang === "hi" ? "hi-IN" : "en-IN", {
    dateStyle: "medium",
    ...(withTime ? { timeStyle: "short" } : {}),
    timeZone: IST,
  });
}

/** The calendar date in India, as YYYY-MM-DD. */
function indiaDay(date: Date): string {
  return date.toLocaleDateString("en-CA", { timeZone: IST });
}

/** Whole days after the due date, by the calendar in India (0 if not late). Matches days_late() in the database. */
export function daysLate(dueIso: string, now: Date = new Date()): number {
  const diff = (Date.parse(indiaDay(now)) - Date.parse(indiaDay(new Date(dueIso)))) / 86_400_000;
  return Math.max(0, Math.round(diff));
}
