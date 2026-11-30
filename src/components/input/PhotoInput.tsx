"use client";
import { useState } from "react";
import { LIMITS } from "@/lib/limits";
import type { Draft } from "../ReviewApp";
import { newPageId, type DraftPage } from "./draft";

export function validatePhoto(f: File): string | null {
  if (!(LIMITS.photoTypes as readonly string[]).includes(f.type)) return `${f.name}: use a JPEG, PNG or WebP photo.`;
  if (f.size > LIMITS.maxPhotoBytes) return `${f.name}: photos are limited to ${LIMITS.maxPhotoBytes / 1024 / 1024} MB.`;
  return null;
}

export function photoPage(f: Blob, name: string): DraftPage {
  return { id: newPageId(), text: "", rotation: 0, file: f, fileName: name, imageUrl: URL.createObjectURL(f), ocr: { status: "idle", progress: 0, uncertain: [] }, reviewed: false };
}

export function PhotoInput({ onReady }: { onReady: (d: Draft) => void }) {
  const [errors, setErrors] = useState<string[]>([]);
  const handle = (list: FileList | null) => {
    if (!list?.length) return;
    const files = Array.from(list);
    const errs = files.map(validatePhoto).filter(Boolean) as string[];
    if (files.length > LIMITS.maxPhotos) errs.push(`Add up to ${LIMITS.maxPhotos} photos at a time.`);
    setErrors(errs);
    if (errs.length) return;
    onReady({ source: "photo", title: "Photographed lease", pages: files.map((f) => photoPage(f, f.name)) });
  };
  return (
    <div className="stack">
      <p className="small muted">
        Use clear, flat, well-lit photos of a printed English lease, one page per photo. Text is read on your device. Photos are never uploaded. Handwritten and
        low-quality scans aren&apos;t supported.
      </p>
      <ul className="small muted limits-line" data-testid="photo-limits">
        <li>JPEG, PNG or WebP</li>
        <li>up to {LIMITS.maxPhotos} photos, {LIMITS.maxPhotoBytes / 1024 / 1024} MB each</li>
        <li>up to {LIMITS.maxTotalChars.toLocaleString()} characters of text per review</li>
      </ul>
      <label className="dropzone" htmlFor="photo-files">
        <span className="btn">Choose photos</span>
        <span className="small muted">You can reorder, rotate or replace pages next.</span>
        <input id="photo-files" data-testid="photo-input" className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" multiple capture="environment" onChange={(e) => handle(e.target.files)} />
      </label>
      {errors.length > 0 && (
        <div className="banner banner-danger" role="alert">
          <strong>Some photos can&apos;t be used.</strong>
          <ul>{errors.map((e) => <li key={e}>{e}</li>)}</ul>
        </div>
      )}
    </div>
  );
}
