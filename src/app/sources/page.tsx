import type { Metadata } from "next";
import { AUTHORITIES, AUTHORITY_BY_ID, citationFor, CORPUS_VERSION, INSTRUMENTS } from "@/lib/law/authorities";
import { RULES, RULESET_VERSION } from "@/lib/law/rules";
import { CATEGORY_TEXT } from "@/lib/types";
import coverage from "@/data/coverage.json";

export const metadata: Metadata = { title: "Rules & sources" };

export default function SourcesPage() {
  const active = RULES.filter((r) => r.status === "active");
  const leads = RULES.filter((r) => r.status === "research_lead");
  return (
    <div className="stack">
      <header>
        <h1>Rules &amp; sources</h1>
        <p className="lede">
          Every automated result comes from one of these {active.length} rules. Each rule cites sections checked against the official Alberta King&apos;s Printer
          consolidations.
        </p>
        <p className="small">
          Rule set <span className="mono">{RULESET_VERSION}</span> · corpus <span className="mono">{CORPUS_VERSION}</span> ·{" "}
          <span className="status-pending">Pending review by the project owner. Not reviewed by a lawyer.</span>
        </p>
      </header>

      <section className="card pad stack" aria-labelledby="r-h">
        <h2 id="r-h">Automated checks</h2>
        <div className="table-wrap">
          <table className="rule-table">
            <thead>
              <tr><th>ID</th><th>Rule and condition</th><th>Applies when</th><th>If facts are missing</th><th>Authority</th></tr>
            </thead>
            <tbody>
              {active.map((r) => (
                <tr key={r.id} id={r.id}>
                  <td className="mono">{r.id}</td>
                  <td><strong>{r.title}</strong><br /><span className="small">{r.condition}</span>{r.exceptions.length > 0 && <><br /><span className="small muted">Exceptions: {r.exceptions.join(" ")}</span></>}</td>
                  <td className="small">{r.appliesWhen} <span className="muted">({CATEGORY_TEXT[r.category]})</span></td>
                  <td className="small">{r.missingFactTreatment}</td>
                  <td className="small">{r.authorityIds.map((id) => citationFor(id)).join("; ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card pad stack" aria-labelledby="l-h">
        <h2 id="l-h">Topics without automated conclusions</h2>
        <p className="small muted">
          Matching clauses are never concluded. When relevant current law is retrieved they are shown as “Worth researching”; when no current law settles the
          topic they are shown as “No clear match”.
        </p>
        <ul>
          {leads.map((r) => (
            <li key={r.id}><strong>{r.title}</strong> <span className="mono small muted">{r.id}</span><br /><span className="small">{r.condition}</span></li>
          ))}
        </ul>
      </section>

      <section className="card pad stack" aria-labelledby="c-h" data-testid="coverage-matrix">
        <h2 id="c-h">Coverage of the law</h2>
        <p className="small">
          Every section of the Residential Tenancies Act and its regulations is in a verified, versioned index ({coverage.totals.sections} sections,{" "}
          {coverage.totals.provisions.toLocaleString()} provisions). Most are available only as context. This table shows what the tool actually does with each.{" "}
          <span className="status-pending">Annotations pending owner review; not reviewed by a lawyer.</span>
        </p>
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th scope="col">Instrument</th><th scope="col">Checked automatically</th><th scope="col">Research only</th><th scope="col">Pending</th><th scope="col">Context only</th><th scope="col">Excluded</th></tr>
            </thead>
            <tbody>
              {coverage.byInstrument.map((b) => (
                <tr key={b.id}>
                  <td><strong>{b.title}</strong> <span className="small muted">{b.citation} · current as of {b.currentAsOf}</span></td>
                  <td>{b.deterministic}</td><td>{b.research}</td><td>{b.pending}</td><td>{b.indexed}</td><td>{b.excluded}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <h3>Not covered, and why</h3>
        <ul className="small">
          {coverage.topicsWithoutAuthority.map((t) => <li key={t.item}><strong>{t.item}:</strong> {t.why}</li>)}
        </ul>
        <h3>Where a qualified person is needed</h3>
        <ul className="small">
          {coverage.needsQualifiedReview.map((x) => <li key={x}>{x}</li>)}
        </ul>
        <details>
          <summary>Pending topics ({coverage.totals.pending})</summary>
          <ul className="small">
            {coverage.rows.filter((r) => r.status === "pending").map((r) => <li key={r.id}><strong>{r.id.replace("-s", " s. ")} {r.heading}:</strong> {r.why}</li>)}
          </ul>
        </details>
      </section>

      <section className="card pad stack" aria-labelledby="s-h">
        <h2 id="s-h">Source corpus</h2>
        {Object.values(INSTRUMENTS).map((inst) => (
          <div key={inst.id}>
            <h3>{inst.title} <span className="small muted">{inst.citation}</span> <span className="pill">{inst.kind}</span></h3>
            <p className="small">
              <a href={inst.url} target="_blank" rel="noopener noreferrer">Official source</a>
              {inst.currentAsOf && <> · current as of {inst.currentAsOf}</>} · checked {inst.checked}
              {inst.attribution && <> · {inst.attribution}</>}
            </p>
            {inst.note && <p className="small muted">{inst.note}</p>}
            <ul className="small">
              {AUTHORITIES.filter((a) => a.instrumentId === inst.id).map((a) => (
                <li key={a.id}><strong>{AUTHORITY_BY_ID[a.id].section}</strong> {a.heading}</li>
              ))}
            </ul>
          </div>
        ))}
        <p className="small muted">
          Statutes and regulations are reproduced in short excerpts under the Alberta King&apos;s Printer copyright notice, which permits reproduction without permission
          or charge with due diligence for accuracy. The official Statutes and Regulations should be consulted for all purposes of interpreting and applying the
          law. Guidance from CPLEA is linked and summarized, not reproduced.
        </p>
      </section>
    </div>
  );
}
