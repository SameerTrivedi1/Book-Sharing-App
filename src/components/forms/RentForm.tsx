"use client";

import { useState } from "react";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { RENTAL_PERIODS, rentalFee, type RentalPeriod } from "@/lib/pricing";
import { fill } from "@/lib/format";
import { requestRental } from "@/app/actions/rentals";
import SubmitButton from "./SubmitButton";

/** Pick a rental length, see what it costs, and send the request. */
export default function RentForm({ lang, dict, bookId, mrp, deposit, halfDeposit }: {
  lang: Locale;
  dict: Dictionary;
  bookId: string;
  mrp: number;
  deposit: number;
  halfDeposit: boolean;
}) {
  const t = dict.rent;
  const [days, setDays] = useState<RentalPeriod>(14);
  const fee = rentalFee(mrp, days);

  return (
    <form action={requestRental} className="mt-1">
      <input type="hidden" name="lang" value={lang} />
      <input type="hidden" name="bookId" value={bookId} />
      <fieldset>
        <legend className="mb-2 text-sm font-medium">{t.choose}</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" data-testid="rent-prices">
          {RENTAL_PERIODS.map((d) => (
            <label key={d}
              className="cursor-pointer rounded-lg border border-line px-3 py-2 text-center has-[:checked]:border-brand has-[:checked]:bg-brand-soft has-[:checked]:ring-2 has-[:checked]:ring-brand/30">
              <input type="radio" name="days" value={d} checked={days === d} onChange={() => setDays(d)} className="sr-only" />
              <span className="block text-sm text-muted">{fill(dict.book.period, { days: d })}</span>
              <span className="block text-lg font-bold">₹{rentalFee(mrp, d)}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <p className="mt-3 text-sm font-medium" data-testid="rent-total">
        {fill(t.total, { total: fee + deposit, fee, deposit })}
      </p>
      {halfDeposit ? <p className="mt-1 text-xs font-medium text-leaf">{t.depositHalf}</p> : null}
      <p className="mt-1 text-xs text-muted">{dict.book.depositNote}</p>
      <div className="mt-4">
        <SubmitButton label={t.send} working={dict.auth.working} />
      </div>
      <p className="mt-1 text-center text-xs text-muted">{t.payLater}</p>
    </form>
  );
}
