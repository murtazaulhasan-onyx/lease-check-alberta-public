import type { Metadata } from "next";
import Link from "next/link";
import { HelpLinks } from "@/components/results/SourcePanel";
import { RULES } from "@/lib/law/rules";
import { REPO_URL } from "@/lib/site";

export const metadata: Metadata = { title: "How it works" };

export default function AboutPage() {
  const checks = RULES.filter((r) => r.status === "active").length;
  return (
    <article className="prose stack" data-testid="methodology">
      <header>
        <p className="eyebrow">Methodology</p>
        <h1>How Lease Check works</h1>
        <p className="lede">
          A student project to help first-time renters, students and newcomers see which Alberta lease terms deserve a closer look before they sign. It gives
          legal information, not legal advice.
        </p>
      </header>

      <section aria-labelledby="steps-h">
        <h2 id="steps-h">From your lease to a result</h2>
        <ol className="how-steps">
          <li>
            <strong>You confirm the text.</strong> PDFs and photos are read in your browser. For photos you compare every page and every number with the image,
            then confirm. Any later change resets the confirmation.
          </li>
          <li>
            <strong>The scope is checked.</strong> Commercial leases, mobile home sites, other provinces and some exempt housing stop here. If the Act may not
            apply, no conclusions are drawn.
          </li>
          <li>
            <strong>Relevant law is retrieved.</strong> Each clause is matched to provisions of a verified, versioned index of the Residential Tenancies Act and
            its regulations, built from the official King&apos;s Printer text.
          </li>
          <li>
            <strong>Facts are extracted.</strong> An AI model (or, in fixture mode, fixed wording patterns) reads each clause and extracts facts. Every fact
            must quote your lease exactly; anything that doesn&apos;t is discarded.
          </li>
          <li>
            <strong>Rules decide.</strong> Only {checks} deterministic checks, written from the law and tested, can say a term may conflict or that no issue was
            found in a check. Each needs the exact provision it relies on to have been retrieved for that clause.
          </li>
          <li>
            <strong>You decide.</strong> Nothing is stored. You can edit a letter to your landlord and send it yourself.
          </li>
        </ol>
      </section>

      <section aria-labelledby="labels-h">
        <h2 id="labels-h">What each result means</h2>
        <dl className="defs">
          <dt>Potential conflict</dt>
          <dd>A rule check found a term that may conflict with the cited provision.</dd>
          <dt>Worth researching</dt>
          <dd>Current law is relevant, but applying it needs interpretation or facts the tool can&apos;t check. AI suggestions the rules couldn&apos;t confirm also appear here, marked as not validated.</dd>
          <dt>No clear match</dt>
          <dd>Facts, sources or a clear reading were missing, so nothing is concluded.</dd>
          <dt>No issue found in this check</dt>
          <dd>Only the condition shown was checked. It is never a sign that the lease is legal or safe to sign.</dd>
        </dl>
      </section>

      <section aria-labelledby="scope-h">
        <h2 id="scope-h">Where it applies</h2>
        <p>
          <strong>Alberta is the only supported province.</strong> Other provinces have different laws, and Lease Check has not verified them. A city doesn&apos;t
          change the result: Alberta residential tenancy law is provincial. See <Link href="/sources">law and coverage</Link> for what is checked automatically,
          what is research-only and what isn&apos;t covered.
        </p>
      </section>

      <section aria-labelledby="ai-h">
        <h2 id="ai-h">How the AI is used</h2>
        <p>
          When enabled, Claude (Anthropic) reads the lease and extracts facts with exact quotes. Code checks every quote and citation, and fixed rules decide every
          conclusion. The AI never decides a result on its own, never contacts anyone, and keeps nothing between reviews. See the{" "}
          <Link href="/evaluation">evidence</Link> for measured results.
        </p>
      </section>

      <section aria-labelledby="no-h">
        <h2 id="no-h">What it doesn&apos;t do</h2>
        <ul>
          <li>It doesn&apos;t decide whether a lease is legal or safe to sign, and it doesn&apos;t give legal advice.</li>
          <li>It doesn&apos;t cover commercial leases, mobile home sites, other provinces, handwritten documents or low-quality scans.</li>
          <li>It doesn&apos;t store your lease. Text and photos stay in your browser tab&apos;s memory for the session.</li>
        </ul>
      </section>

      <section aria-labelledby="help-h">
        <h2 id="help-h">Get help</h2>
        <HelpLinks />
      </section>

      <section aria-labelledby="proj-h">
        <h2 id="proj-h">Project</h2>
        <p>
          Built for ENTI 633 at the Haskayne School of Business, University of Calgary. Source code and evaluation evidence:{" "}
          {REPO_URL ? <a href={REPO_URL}>{REPO_URL.replace("https://", "")}</a> : "the source repository"}. The software was developed with Claude Code (see the repository&apos;s AI-use disclosure).
        </p>
      </section>
    </article>
  );
}
