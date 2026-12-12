"use client";

import { useActionState, useEffect, useId, useRef, useState } from "react";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { CATEGORIES } from "@/lib/categories";
import { CONDITIONS, MAX_PHOTOS, MAX_MRP, MIN_MRP, checkBook, parseMrp, type BookInput } from "@/lib/books";
import { rentalFee, splitFee } from "@/lib/pricing";
import { resizePhoto } from "@/lib/photo-resize";
import { fill } from "@/lib/format";
import { createClient } from "@/lib/supabase/client";
import { createBook, type BookFormState } from "@/app/actions/books";
import Field, { inputClass } from "./Field";
import FormMessage from "./FormMessage";
import SubmitButton from "./SubmitButton";

type Picked = { id: string; blob: Blob; preview: string };

/** The "List a book" form. Photos are shrunk and uploaded from the browser, then the details are saved. */
export default function BookForm({ lang, dict, userId }: { lang: Locale; dict: Dictionary; userId: string }) {
  const t = dict.books;
  const uid = useId();
  const [photos, setPhotos] = useState<Picked[]>([]);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [mrp, setMrp] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);

  // Free the photo previews when they're no longer shown.
  const photosRef = useRef(photos);
  useEffect(() => {
    photosRef.current = photos;
  }, [photos]);
  useEffect(() => () => photosRef.current.forEach((p) => URL.revokeObjectURL(p.preview)), []);

  const [state, action] = useActionState<BookFormState, FormData>(async (prev, formData) => {
    const values = Object.fromEntries(["title", "author", "category", "mrp", "condition"].map((k) => [k, String(formData.get(k) ?? "")]));
    // Check the details first, so we don't upload photos for a form that will be refused.
    const placeholder = `${userId}/00000000-0000-4000-8000-000000000000.jpg`;
    const check = checkBook({ ...values, photos: photos.map(() => placeholder) } as BookInput, userId);
    if (!check.ok) return { fields: check.fields, values };

    const storage = createClient().storage.from("book-photos");
    const uploaded: string[] = [];
    for (const photo of photos) {
      const path = `${userId}/${crypto.randomUUID()}.jpg`;
      const { error } = await storage.upload(path, photo.blob, { contentType: "image/jpeg" });
      if (error) {
        if (uploaded.length) await storage.remove(uploaded);
        return { error: "uploadFailed", values };
      }
      uploaded.push(path);
    }
    uploaded.forEach((path) => formData.append("photos", path));
    const result = await createBook(prev, formData);
    // Saving failed (success moves on to "My books"), so tidy up the uploaded photos.
    if (result?.error || result?.fields) await storage.remove(uploaded);
    return result ?? prev;
  }, {});

  async function addPhotos(files: FileList | null) {
    if (!files) return;
    setPhotoError(null);
    const room = MAX_PHOTOS - photos.length;
    if (files.length > room) setPhotoError(t.errors.photosTooMany);
    const added: Picked[] = [];
    for (const file of Array.from(files).slice(0, room)) {
      try {
        const blob = await resizePhoto(file);
        added.push({ id: crypto.randomUUID(), blob, preview: URL.createObjectURL(blob) });
      } catch {
        setPhotoError(t.errors.photoUnreadable);
      }
    }
    setPhotos((current) => [...current, ...added].slice(0, MAX_PHOTOS));
    if (fileInput.current) fileInput.current.value = "";
  }

  function removePhoto(id: string) {
    setPhotos((current) => {
      const gone = current.find((p) => p.id === id);
      if (gone) URL.revokeObjectURL(gone.preview);
      return current.filter((p) => p.id !== id);
    });
  }

  const err = (key?: string) => (key ? ((t.errors as Record<string, string>)[key] ?? t.errors.generic) : undefined);
  const f = state.fields ?? {};
  const v = state.values ?? {};
  const price = parseMrp(mrp || v.mrp || "");
  const earn = price && price >= MIN_MRP && price <= MAX_MRP ? splitFee(rentalFee(price, 14)).owner : null;

  return (
    <form action={action} className="space-y-4" noValidate>
      <input type="hidden" name="lang" value={lang} />
      {state.error ? <FormMessage kind="error">{err(state.error)!}</FormMessage> : null}

      <Field id={uid + "title"} label={t.titleLabel} error={err(f.title)}>
        <input id={uid + "title"} name="title" required maxLength={150} defaultValue={v.title}
          aria-invalid={!!f.title} className={inputClass} />
      </Field>
      <Field id={uid + "author"} label={t.authorLabel} error={err(f.author)}>
        <input id={uid + "author"} name="author" required maxLength={100} defaultValue={v.author}
          aria-invalid={!!f.author} className={inputClass} />
      </Field>
      <Field id={uid + "category"} label={t.categoryLabel} error={err(f.category)}>
        <select key={v.category} id={uid + "category"} name="category" defaultValue={v.category ?? ""}
          aria-invalid={!!f.category} className={inputClass}>
          <option value="">{t.categoryPlaceholder}</option>
          {CATEGORIES.map(([key, icon]) => (
            <option key={key} value={key}>
              {icon} {dict.categories[key]}
            </option>
          ))}
        </select>
      </Field>
      <Field id={uid + "mrp"} label={t.mrpLabel} hint={t.mrpHint} error={err(f.mrp)}>
        <div className="relative">
          <span aria-hidden className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-muted">₹</span>
          <input id={uid + "mrp"} name="mrp" inputMode="numeric" placeholder="350" defaultValue={v.mrp}
            onChange={(e) => setMrp(e.target.value)} aria-invalid={!!f.mrp} className={inputClass + " pl-7"} />
        </div>
      </Field>
      {earn ? (
        <p className="rounded-lg bg-leaf/10 px-4 py-3 text-sm font-medium text-ink" role="status">
          {fill(t.earnPreview, { amount: earn })}
        </p>
      ) : null}

      <fieldset>
        <legend className="mb-1 block text-sm font-medium">{t.conditionLabel}</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {CONDITIONS.map((c) => (
            <label key={c}
              className="flex cursor-pointer gap-2 rounded-lg border border-line bg-surface px-3 py-2.5 has-[:checked]:border-brand has-[:checked]:ring-2 has-[:checked]:ring-brand/30">
              <input type="radio" name="condition" value={c} defaultChecked={v.condition === c} className="mt-1 accent-brand" />
              <span>
                <span className="block font-medium">{t.conditions[c]}</span>
                <span className="block text-xs text-muted">{t.conditionHints[c]}</span>
              </span>
            </label>
          ))}
        </div>
        {f.condition ? <p role="alert" className="mt-1 text-sm text-red-600 dark:text-red-400">{err(f.condition)}</p> : null}
      </fieldset>

      <fieldset>
        <legend className="mb-1 block text-sm font-medium">{t.photosLabel}</legend>
        <p className="mb-2 text-sm text-muted">{t.photosHint}</p>
        <ul className="grid grid-cols-4 gap-2">
          {photos.map((photo, i) => (
            <li key={photo.id} className="relative aspect-[3/4] overflow-hidden rounded-lg border border-line">
              {/* eslint-disable-next-line @next/next/no-img-element -- a local preview, not a web image */}
              <img src={photo.preview} alt="" className="h-full w-full object-cover" />
              {i === 0 ? (
                <span className="absolute bottom-1 left-1 rounded bg-ink/80 px-1.5 py-0.5 text-[10px] font-semibold text-paper">{t.cover}</span>
              ) : null}
              <button type="button" onClick={() => removePhoto(photo.id)} aria-label={t.removePhoto}
                className="absolute top-1 right-1 grid h-7 w-7 place-items-center rounded-full bg-ink/80 text-paper">
                ×
              </button>
            </li>
          ))}
          {photos.length < MAX_PHOTOS ? (
            <li>
              <label className="flex aspect-[3/4] cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-line text-center text-xs text-muted hover:border-brand hover:text-ink">
                <span aria-hidden className="text-2xl leading-none">+</span>
                {t.addPhoto}
                <input ref={fileInput} type="file" accept="image/*" multiple className="sr-only"
                  data-testid="photo-input" onChange={(e) => addPhotos(e.target.files)} />
              </label>
            </li>
          ) : null}
        </ul>
        {photoError || f.photos ? (
          <p role="alert" className="mt-1 text-sm text-red-600 dark:text-red-400">{photoError ?? err(f.photos)}</p>
        ) : null}
      </fieldset>

      <SubmitButton label={t.submit} working={t.working} />
    </form>
  );
}
