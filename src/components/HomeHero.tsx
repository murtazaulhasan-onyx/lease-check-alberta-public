"use client";

/** Ask the review workspace to open at a given input tab and move focus there. */
export function startReview(tab: "sample" | "paste" | "pdf" | "photo") {
  window.dispatchEvent(new CustomEvent("lc:start", { detail: tab }));
}

export function HomeHero({ customInput, checks }: { customInput: boolean; checks: number }) {
  return (
    <div className="hero-copy">
      <p className="eyebrow">For Alberta renters · legal information, not legal advice</p>
      <h1>Know what your lease says before you sign it.</h1>
      <p className="lede">
        Lease Check reads a residential lease, finds terms that may conflict with Alberta&apos;s Residential Tenancies Act, and shows each one beside the
        official law it was checked against.
      </p>
      <div className="hero-actions">
        {customInput ? (
          <>
            <button className="btn btn-primary btn-lg" onClick={() => startReview("paste")} data-testid="cta-review">
              Review your lease
            </button>
            <button className="btn btn-lg btn-quiet" onClick={() => startReview("sample")} data-testid="cta-sample">
              Try a sample
            </button>
          </>
        ) : (
          <>
            <button className="btn btn-primary btn-lg" onClick={() => startReview("sample")} data-testid="cta-sample">
              Review a sample lease
            </button>
            <a className="btn btn-lg btn-quiet" href="/about" data-testid="cta-how">
              How it works
            </a>
          </>
        )}
      </div>
      <ul className="hero-facts small">
        <li>{checks} checks from the Act and its regulations</li>
        <li>Official text beside every result</li>
        <li>Nothing is stored</li>
      </ul>
    </div>
  );
}
