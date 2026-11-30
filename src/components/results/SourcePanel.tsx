import { AUTHORITY_BY_ID, citationFor, INSTRUMENTS, RESOURCES } from "@/lib/law/authorities";
import { RULE_BY_ID } from "@/lib/law/rules";
import type { Finding } from "@/lib/types";

const fmtDate = (d?: string) => d ?? "not stated";

/** "From Alberta law": verified authority metadata resolved in code from IDs. Visibly distinct from lease evidence. */
export function LawPanel({ finding }: { finding: Finding }) {
  const rule = RULE_BY_ID[finding.ruleId];
  const legal = finding.authorityIds.map((id) => AUTHORITY_BY_ID[id]).filter(Boolean);
  const guidance = (rule?.authorityIds ?? []).map((id) => AUTHORITY_BY_ID[id]).filter((a) => a && INSTRUMENTS[a.instrumentId].kind === "guidance");
  return (
    <section className="law-panel" aria-label="From Alberta law">
      <h5 className="panel-kicker">
        From Alberta law
      </h5>
      {legal.length === 0 && <p className="small">No current legal source in the verified index settles this clause.</p>}
      {legal.map((a) => {
        const inst = INSTRUMENTS[a.instrumentId];
        return (
          <div key={a.id} className="authority">
            <p className="authority-cite">
              <strong>{citationFor(a.id)}</strong> · {a.heading}
              <span className="pill">{inst.kind === "regulation" ? "Regulation" : inst.kind === "legislation" ? "Statute" : inst.kind}</span>
            </p>
            {a.excerpt.length > 0 && (
              <blockquote className="official">
                <span className="small muted">Official text</span>
                {a.excerpt.map((e, i) => (
                  <p key={i}>{e}</p>
                ))}
              </blockquote>
            )}
            <p>
              <span className="small muted">In plain language (our summary): </span>
              {a.plain}
            </p>
            <p className="small">
              <a href={inst.url} target="_blank" rel="noopener noreferrer">
                {inst.title}, {inst.citation}
              </a>{" "}
              · current as of {fmtDate(inst.currentAsOf)} · checked {inst.checked}
            </p>
          </div>
        );
      })}
      {guidance.length > 0 && (
        <p className="small">
          Plain-language guidance:{" "}
          {guidance.map((g, i) => (
            <span key={g.id}>
              {i > 0 && ", "}
              <a href={INSTRUMENTS[g.instrumentId].url} target="_blank" rel="noopener noreferrer">
                {INSTRUMENTS[g.instrumentId].title}
              </a>
            </span>
          ))}
        </p>
      )}
    </section>
  );
}

export function HelpLinks({ compact = false }: { compact?: boolean }) {
  const list = compact ? RESOURCES.filter((r) => ["rtdrs", "cplea", "legal-help"].includes(r.id)) : RESOURCES;
  return (
    <ul className="help-links small">
      {list.map((r) => (
        <li key={r.id}>
          <a href={r.url} target="_blank" rel="noopener noreferrer">
            {r.title}
          </a>
        </li>
      ))}
    </ul>
  );
}
