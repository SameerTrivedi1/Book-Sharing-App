// UPI payments: readers pay the platform's UPI ID from their own UPI app.

/** The platform's UPI ID and name, from the hosting settings. Null until set up. */
export function upiConfig(): { id: string; name: string } | null {
  const id = (process.env.UPI_ID ?? "").trim();
  if (!/^[\w.-]{2,256}@[a-zA-Z][\w.-]{1,63}$/.test(id)) return null;
  return { id, name: (process.env.UPI_NAME ?? "").trim() || "BookShare" };
}

/** A link that opens the reader's UPI app with everything filled in. */
export function upiPayLink(to: { id: string; name: string }, amount: number, note: string): string {
  const params = new URLSearchParams({ pa: to.id, pn: to.name, am: amount.toFixed(2), cu: "INR", tn: note.slice(0, 80) });
  return `upi://pay?${params.toString().replace(/\+/g, "%20")}`;
}

/** The 12-digit UPI reference (UTR) typed by the reader, spaces removed, or null if it isn't one. */
export function normalizeReference(value: string): string | null {
  const digits = value.replace(/\s/g, "");
  return /^\d{12}$/.test(digits) ? digits : null;
}

/** A short code for a rental, shown in the payment note so the admin can match payments. */
export function rentalCode(rentalId: string): string {
  return rentalId.replace(/-/g, "").slice(0, 8).toUpperCase();
}
