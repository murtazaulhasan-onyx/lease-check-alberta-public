"use client";
import { useEffect, useRef, useState } from "react";
import type { Draft } from "../ReviewApp";
import { newPageId } from "./draft";
import { SamplePreview } from "./SamplePreview";

export interface SampleInfo {
  id: string;
  title: string;
  summary: string;
  tags: string[];
  demo: boolean;
  pages: string[];
  photos: string[];
}

export function SamplePicker({ samples, customInput, onPick }: { samples: SampleInfo[]; customInput: boolean; onPick: (d: Draft) => void }) {
  const ordered = [...samples].sort((a, b) => Number(b.demo) - Number(a.demo));
  const [previewId, setPreviewId] = useState<string | null>(null);
  const returnTo = useRef<string | null>(null);
  const preview = ordered.find((s) => s.id === previewId) ?? null;

  // Return focus to the "Preview" button the user came from.
  useEffect(() => {
    if (previewId === null && returnTo.current) {
      document.querySelector<HTMLElement>(`[data-testid='preview-${returnTo.current}']`)?.focus();
      returnTo.current = null;
    }
  }, [previewId]);

  const pickText = (s: SampleInfo) => onPick({ source: "sample", sampleId: s.id, title: s.title, pages: s.pages.map((text) => ({ id: newPageId(), text, rotation: 0 })) });
  const pickPhotos = async (s: SampleInfo) => {
    const pages = await Promise.all(
      s.photos.map(async (src, i) => {
        const blob = await (await fetch(src)).blob();
        return { id: newPageId(), text: "", rotation: 0, file: blob, imageUrl: URL.createObjectURL(blob), fileName: `${s.id}-page-${i + 1}.png`, ocr: { status: "idle" as const, progress: 0, uncertain: [] } };
      }),
    );
    // In the public demo the photos are a practice run: only the sample ID is sent for analysis.
    onPick({ source: "photo", sampleId: s.id, practice: !customInput, title: `${s.title} (photos)`, pages });
  };

  if (preview)
    return (
      <SamplePreview
        sample={preview}
        customInput={customInput}
        onUse={() => pickText(preview)}
        onUsePhotos={preview.photos.length ? () => pickPhotos(preview) : undefined}
        onBack={() => {
          returnTo.current = preview.id;
          setPreviewId(null);
        }}
      />
    );

  return (
    <ul className="sample-list" role="list">
      {ordered.map((s) => (
        <li key={s.id} className="sample">
          <div className="sample-text">
            <p className="sample-meta small">
              <span className="mono">{s.id}</span> · {s.pages.length} page{s.pages.length === 1 ? "" : "s"} · {s.tags.filter((t) => t !== "demo").join(" · ")}
            </p>
            <h3>{s.title}</h3>
            <p className="small muted">{s.summary}</p>
          </div>
          <div className="sample-actions">
            <button className="btn btn-sm" data-testid={`preview-${s.id}`} onClick={() => setPreviewId(s.id)}>
              Preview lease
            </button>
            <button className="btn btn-primary btn-sm" data-testid={`sample-${s.id}`} onClick={() => pickText(s)}>
              Use this sample
            </button>
            {s.photos.length > 0 && (
              <button className="btn btn-sm" data-testid={customInput ? `sample-photos-${s.id}` : `practice-photos-${s.id}`} onClick={() => pickPhotos(s)}>
                {customInput ? "Use its photos" : "Practise photo proofing"}
              </button>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
