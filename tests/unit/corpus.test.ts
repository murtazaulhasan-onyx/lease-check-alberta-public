import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import corpus from "../../src/data/corpus.json";
import { AUTHORITIES, INSTRUMENTS } from "../../src/lib/law/authorities";
import { CORPUS_VERSION, PROVISION_TEXT } from "../../src/lib/law/excerpts.generated";

const ROOT = join(__dirname, "..", "..");

describe("verified legal index", () => {
  it("matches each official table of contents with no gaps", () => {
    for (const a of corpus.audit) {
      expect(a.missingFromBody, `${a.instrumentId} TOC entries not parsed`).toEqual([]);
      expect(a.missingFromToc, `${a.instrumentId} sections not in TOC`).toEqual([]);
    }
    const rta = corpus.audit.find((a) => a.instrumentId === "RTA")!;
    expect(rta.tocEntries).toBe(rta.parsedSections);
  });

  it("has unique, well-formed provision IDs that resolve to their section", () => {
    const ids = corpus.provisions.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    const sections = new Set(corpus.sections.map((s) => s.id));
    for (const p of corpus.provisions) {
      expect(p.id).toMatch(/^[A-Z0-9]+-s\d+(\.\d+)?(\([0-9a-zA-Z.]+\))*$/);
      expect(sections.has(`${p.instrumentId}-s${p.section}`)).toBe(true);
      expect(p.text.length).toBeGreaterThan(0);
    }
  });

  it("records provenance: hash of the committed source, URL and consolidation date", () => {
    for (const i of corpus.instruments) {
      const buf = readFileSync(join(ROOT, "corpus", "sources", i.file));
      expect(createHash("sha256").update(buf).digest("hex"), `${i.id} source changed; rerun npm run corpus:build`).toBe(i.sha256);
      expect(i.url).toMatch(/^https:\/\/kings-printer\.alberta\.ca\//);
      expect(i.currentAsOf).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it("indexes key provisions with their official wording", () => {
    const P = Object.fromEntries(corpus.provisions.map((p) => [p.id, p.text]));
    expect(P["RTA-s43(2)"]).toBe("A landlord shall not require a tenant to pay an increase in a security deposit.");
    expect(P["RTA-s23(4)(c)"]).toBe("the entry is between 8 a.m. and 8 p.m.");
    expect(P["RTA-s22(2)"]).toContain("unless there are reasonable grounds for the refusal");
    expect(P["RTA-s3(1)"]).toContain("is void");
  });

  it("authority-card quotations are derived verbatim from the index", () => {
    expect(CORPUS_VERSION).toBe(corpus.corpusVersion);
    const P = Object.fromEntries(corpus.provisions.map((p) => [p.id, p.text]));
    for (const [id, text] of Object.entries(PROVISION_TEXT)) expect(text, id).toBe(P[id]);
    for (const a of AUTHORITIES) {
      if (INSTRUMENTS[a.instrumentId].kind === "guidance") {
        expect(a.excerpt).toEqual([]);
        continue;
      }
      expect(a.provisions.length, a.id).toBeGreaterThan(0);
      a.provisions.forEach((pid, i) => {
        expect(pid.startsWith(`${a.instrumentId}-s`), `${a.id} cites ${pid} from another instrument`).toBe(true);
        expect(a.excerpt[i].replace(/ \[…\]$/, "").endsWith(P[pid])).toBe(true);
      });
    }
  });

  it("marks the 2020 late-fee regulation as historical", () => {
    expect(INSTRUMENTS.REG55.scopeRole).toBe("historical");
  });
});

describe("coverage matrix", async () => {
  const coverage = (await import("../../src/data/coverage.json")).default;
  const { RULES } = await import("../../src/lib/law/rules");
  it("lists every indexed section exactly once and is built from the current index", () => {
    expect(coverage.corpusVersion).toBe(corpus.corpusVersion);
    expect(coverage.rows.map((r) => r.id).sort()).toEqual(corpus.sections.map((s) => s.id).sort());
  });
  it("marks every section an active rule relies on as deterministic (run npm run coverage:build if this fails)", () => {
    for (const r of RULES.filter((x) => x.status === "active"))
      for (const cardId of r.authorityIds) {
        const card = AUTHORITIES.find((a) => a.id === cardId)!;
        if (INSTRUMENTS[card.instrumentId].kind === "guidance") continue;
        for (const p of card.provisions) {
          const row = coverage.rows.find((x) => x.id === p.replace(/\(.*$/, ""))!;
          expect(row.status, `${r.id} -> ${row.id}`).toBe("deterministic");
        }
      }
  });
  it("never marks historical or repealed provisions as usable", () => {
    for (const row of coverage.rows.filter((x) => x.instrumentId === "REG55")) expect(row.status).toBe("excluded");
  });
});
