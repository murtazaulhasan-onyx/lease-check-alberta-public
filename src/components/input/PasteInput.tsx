"use client";
import { useState } from "react";
import { LIMITS } from "@/lib/limits";
import type { Draft } from "../ReviewApp";
import { newPageId } from "./draft";

/** A line containing only "--- page break ---" (or a form feed) separates pages. */
const PAGE_BREAK = /\n?(?:\f|^[ \t]*-{3,}[ \t]*page break[ \t]*-{3,}[ \t]*$)\n?/gim;

export function PasteInput({ onReady }: { onReady: (d: Draft) => void }) {
  const [text, setText] = useState("");
  const tooLong = text.length > LIMITS.maxTotalChars;
  const pageCount = text.trim() ? text.split(PAGE_BREAK).map((t) => t.trim()).filter(Boolean).length : 0;
  const tooManyPages = pageCount > LIMITS.maxPages;
  return (
    <div className="stack">
      <label htmlFor="paste">Paste the lease text</label>
      <p id="paste-help" className="small muted">
        Paste the full text, including any schedules or addenda. To mark page boundaries, put <code>--- page break ---</code> on its own line. Up to{" "}
        {LIMITS.maxPages} pages and {LIMITS.maxTotalChars.toLocaleString()} characters; the text is treated as plain text, never as formatting or code.
      </p>
      <textarea id="paste" aria-describedby="paste-help paste-count" rows={14} value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} />
      <div className="row spread">
        <span id="paste-count" className={`small ${tooLong ? "error-text" : "muted"}`}>
          {text.length.toLocaleString()} / {LIMITS.maxTotalChars.toLocaleString()} characters · {pageCount} / {LIMITS.maxPages} pages
          {tooManyPages && <span className="error-text" role="alert"> Too many pages: split the document or remove page breaks you don&apos;t need.</span>}
        </span>
        <button
          className="btn btn-primary"
          disabled={!text.trim() || tooLong || tooManyPages}
          onClick={() => {
            const pages = text.split(PAGE_BREAK).map((t) => t.trim()).filter(Boolean);
            onReady({ source: "paste", title: "Pasted lease", pages: pages.map((t) => ({ id: newPageId(), text: t, rotation: 0 })) });
          }}
        >
          Continue
        </button>
      </div>
    </div>
  );
}
