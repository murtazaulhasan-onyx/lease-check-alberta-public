import { LABEL_TEXT, type CoverageState, type ReviewResult } from "@/lib/types";

const GROUPS: { state: CoverageState; title: string; help: string }[] = [
  { state: "completed", title: "Checks that ran", help: "The check had the facts and the legal source it needs." },
  { state: "research", title: "Topics to research", help: "Relevant current law was found, but the answer needs interpretation or facts." },
  { state: "inconclusive", title: "Inconclusive checks", help: "A relevant clause exists, but facts, sources or a clear reading were missing." },
  { state: "not_addressed", title: "Not addressed in this lease", help: "No wording this check applies to was found. That doesn't mean the topic is fine." },
  { state: "not_automated", title: "Topics never concluded automatically", help: "Not found in this lease. When these topics appear, they are marked Worth researching (relevant current law exists) or No clear match (none does)." },
];

/** Rule coverage plus per-clause coverage: every clause stays visible, including ones with no supported result. */
export function Coverage({ result, onSelect }: { result: ReviewResult; onSelect: (findingId: string) => void }) {
  const rows = result.clauses.map((c) => {
    const fs = result.findings.filter((f) => f.clauseId === c.id);
    return { c, fs, retrieved: result.retrieved?.[c.id] ?? [] };
  });
  const unsupported = rows.filter((r) => r.fs.length === 0).length;
  return (
    <section className="card pad" aria-labelledby="cov-h" data-testid="coverage">
      <h3 id="cov-h">What was and wasn&apos;t checked</h3>
      <div className="coverage-grid">
        {GROUPS.map((g) => {
          const items = result.coverage.filter((c) => c.state === g.state);
          if (!items.length && g.state === "research") return null;
          return (
            <div key={g.state} className={`coverage-group cov-${g.state}`}>
              <h4>
                {g.title} <span className="count-inline">{items.length}</span>
              </h4>
              <p className="small muted">{g.help}</p>
              <ul className="small">
                {items.map((c) => (
                  <li key={c.ruleId}>
                    {c.findingIds.length ? (
                      <button className="linklike" onClick={() => onSelect(c.findingIds[0])}>{c.title}</button>
                    ) : (
                      c.title
                    )}
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
      <details className="clause-coverage" data-testid="clause-coverage">
        <summary>
          <strong>Clause by clause</strong> <span className="small muted">({rows.length} clauses; {unsupported} without a result)</span>
        </summary>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">Clause</th>
                <th scope="col">Result</th>
                <th scope="col">Law retrieved for this clause</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ c, fs, retrieved }) => (
                <tr key={c.id}>
                  <td className="nowrap">{c.ref.startsWith("¶") ? c.ref : c.ref} <span className="muted small">p. {c.page}</span></td>
                  <td>
                    {fs.length ? (
                      <ul className="plain-inline">
                        {fs.map((f) => (
                          <li key={f.id}>
                            <button className="linklike" onClick={() => onSelect(f.id)}>{LABEL_TEXT[f.label]}</button>: {f.ruleTitle}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <span className="muted">No supported result. Not covered by a verified check; read it yourself.</span>
                    )}
                  </td>
                  <td className="small">
                    {retrieved.length ? retrieved.map((r) => `${r.citation}${r.via === "cross_reference" ? " (cross-reference)" : r.via === "definition" ? " (definition)" : r.via === "section_context" ? " (same section)" : ""}`).join("; ") : <span className="muted">{result.meta.retrievalMode === "bm25" ? "none" : "all verified sources supplied"}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}
