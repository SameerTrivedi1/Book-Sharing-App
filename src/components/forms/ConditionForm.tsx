"use client";

import { useActionState, useEffect, useId, useRef, useState } from "react";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { resizePhoto } from "@/lib/photo-resize";
import { createClient } from "@/lib/supabase/client";
import { saveCondition, type ConditionFormState } from "@/app/actions/tracking";
import { inputClass } from "./Field";
import FormMessage from "./FormMessage";
import SubmitButton from "./SubmitButton";

const MAX = 4;
type Picked = { id: string; blob: Blob; preview: string };

/**
 * The owner's hand-over or return step: photos of the book's condition (uploaded
 * privately from the browser), and on return, whether it came back damaged.
 */
export default function ConditionForm({ lang, dict, rentalId, stage }: {
  lang: Locale;
  dict: Dictionary;
  rentalId: string;
  stage: "handover" | "return";
}) {
  const t = dict.track;
  const uid = useId();
  const [photos, setPhotos] = useState<Picked[]>([]);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const photosRef = useRef(photos);
  useEffect(() => {
    photosRef.current = photos;
  }, [photos]);
  useEffect(() => () => photosRef.current.forEach((p) => URL.revokeObjectURL(p.preview)), []);

  const [state, action] = useActionState<ConditionFormState, FormData>(async (prev, formData) => {
    if (photos.length === 0) return { error: "photos_needed" };
    const storage = createClient().storage.from("condition-photos");
    const uploaded: string[] = [];
    for (const photo of photos) {
      const path = `${rentalId}/${stage}-${crypto.randomUUID()}.jpg`;
      const { error } = await storage.upload(path, photo.blob, { contentType: "image/jpeg" });
      if (error) {
        if (uploaded.length) await storage.remove(uploaded);
        return { error: "uploadFailed" };
      }
      uploaded.push(path);
    }
    uploaded.forEach((path) => formData.append("photos", path));
    const result = await saveCondition(prev, formData);
    // Saving failed (success moves on), so tidy up the uploaded photos.
    if (result?.error) await storage.remove(uploaded);
    return result ?? prev;
  }, {});

  async function addPhotos(files: FileList | null) {
    if (!files) return;
    setPhotoError(null);
    const room = MAX - photos.length;
    if (files.length > room) setPhotoError(t.errors.tooManyPhotos);
    const added: Picked[] = [];
    for (const file of Array.from(files).slice(0, room)) {
      try {
        const blob = await resizePhoto(file);
        added.push({ id: crypto.randomUUID(), blob, preview: URL.createObjectURL(blob) });
      } catch {
        setPhotoError(dict.books.errors.photoUnreadable);
      }
    }
    setPhotos((current) => [...current, ...added].slice(0, MAX));
    if (fileInput.current) fileInput.current.value = "";
  }

  function removePhoto(id: string) {
    setPhotos((current) => {
      const gone = current.find((p) => p.id === id);
      if (gone) URL.revokeObjectURL(gone.preview);
      return current.filter((p) => p.id !== id);
    });
  }

  const errors = t.errors as Record<string, string>;
  return (
    <form action={action} className="space-y-4" noValidate>
      <input type="hidden" name="lang" value={lang} />
      <input type="hidden" name="id" value={rentalId} />
      <input type="hidden" name="stage" value={stage} />
      {state.error ? <FormMessage kind="error">{errors[state.error] ?? errors.generic}</FormMessage> : null}

      <fieldset>
        <legend className="mb-1 block text-sm font-medium">{stage === "handover" ? t.handoverPhotos : t.returnPhotos}</legend>
        <p className="mb-2 text-sm text-muted">{t.photosHint}</p>
        <ul className="grid grid-cols-4 gap-2">
          {photos.map((photo) => (
            <li key={photo.id} className="relative aspect-[3/4] overflow-hidden rounded-lg border border-line">
              {/* eslint-disable-next-line @next/next/no-img-element -- a local preview, not a web image */}
              <img src={photo.preview} alt="" className="h-full w-full object-cover" />
              <button type="button" onClick={() => removePhoto(photo.id)} aria-label={dict.books.removePhoto}
                className="absolute top-1 right-1 grid h-7 w-7 place-items-center rounded-full bg-ink/80 text-paper">
                ×
              </button>
            </li>
          ))}
          {photos.length < MAX ? (
            <li>
              <label className="flex aspect-[3/4] cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-line text-center text-xs text-muted hover:border-brand hover:text-ink">
                <span aria-hidden className="text-2xl leading-none">+</span>
                {dict.books.addPhoto}
                <input ref={fileInput} type="file" accept="image/*" multiple className="sr-only"
                  data-testid="condition-photo-input" onChange={(e) => addPhotos(e.target.files)} />
              </label>
            </li>
          ) : null}
        </ul>
        {photoError ? <p role="alert" className="mt-1 text-sm text-red-600 dark:text-red-400">{photoError}</p> : null}
      </fieldset>

      {stage === "return" ? (
        <>
          <fieldset>
            <legend className="mb-1 block text-sm font-medium">{t.cameBack}</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {(["no", "yes"] as const).map((value) => (
                <label key={value}
                  className="flex cursor-pointer items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2.5 has-[:checked]:border-brand has-[:checked]:ring-2 has-[:checked]:ring-brand/30">
                  <input type="radio" name="damaged" value={value} defaultChecked={value === "no"} className="accent-brand" />
                  {value === "no" ? t.cameBackFine : t.cameBackDamaged}
                </label>
              ))}
            </div>
          </fieldset>
          <label className="block text-sm font-medium" htmlFor={uid + "note"}>
            {t.returnNote}
            <input id={uid + "note"} name="note" maxLength={300} placeholder={t.returnNoteHint} className={inputClass + " mt-1"} />
          </label>
        </>
      ) : null}

      <SubmitButton label={stage === "handover" ? t.handoverSubmit : t.returnSubmit} working={dict.books.working} />
    </form>
  );
}
