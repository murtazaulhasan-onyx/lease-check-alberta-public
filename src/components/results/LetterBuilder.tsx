"use client";
import { useState } from "react";
import { buildLetter } from "@/lib/letter";
import type { Finding } from "@/lib/types";

export function LetterBuilder({ findings, selectedIds, onToggle, pages }: { findings: Finding[]; selectedIds: string[]; onToggle: (id: string, yes: boolean) => void; pages?: { reviewed: number[]; total: number } }) {
  const conflicts = findings.filter((f) => f.label === "potential_conflict");
  const chosen = conflicts.filter((f) => selectedIds.includes(f.id));
  const generated = buildLetter(chosen, pages);
  // Until the user edits, the letter tracks the selection; after editing, their text is kept.
  const [custom, setCustom] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const text = custom ?? generated;
  const edited = custom !== null;

  if (!conflicts.length) return null;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setStatus("Letter copied to the clipboard.");
    } catch {
      setStatus("Couldn't copy automatically. Select the text and copy it.");
    }
  };
  const download = () => {
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "letter-to-landlord.txt";
    a.click();
    URL.revokeObjectURL(url);
    setStatus("Letter downloaded as a text file.");
  };

  return (
    <section className="card pad letter" aria-labelledby="letter-h" data-testid="letter">
      <h3 id="letter-h">Ask the landlord to explain or revise</h3>
      <p className="small muted">
        Choose potential conflicts to include. The draft quotes your lease and the verified sections, and uses placeholders such as [Your name] for personal details.
        Edit it before sending. You send it yourself.
      </p>
      <fieldset className="letter-pick">
        <legend className="sr-only">Potential conflicts to include</legend>
        {conflicts.map((f) => (
          <label key={f.id} className="check small">
            <input type="checkbox" checked={selectedIds.includes(f.id)} onChange={(e) => onToggle(f.id, e.target.checked)} data-testid="letter-pick" />
            <span>
              Clause {f.clauseRef}: {f.ruleTitle}
            </span>
          </label>
        ))}
      </fieldset>
      {chosen.length > 0 ? (
        <>
          <label htmlFor="letter-text" className="sr-only">Letter text</label>
          <textarea
            id="letter-text"
            data-testid="letter-text"
            rows={18}
            value={text}
            onChange={(e) => setCustom(e.target.value)}
          />
          <div className="row">
            <button className="btn btn-primary btn-sm" onClick={copy} data-testid="letter-copy">Copy</button>
            <button className="btn btn-sm" onClick={download} data-testid="letter-download">Download .txt</button>
            {edited && (
              <button className="btn btn-sm btn-ghost" onClick={() => setCustom(null)}>
                Rebuild from selection
              </button>
            )}
            <span role="status" className="small muted">{status}</span>
          </div>
        </>
      ) : (
        <p className="small muted">Select at least one potential conflict to draft a letter.</p>
      )}
    </section>
  );
}
