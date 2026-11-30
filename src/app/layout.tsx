import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./review.css";
import Link from "next/link";
import { Nav } from "@/components/Nav";

export const metadata: Metadata = {
  title: { default: "Lease Check for Alberta Renters", template: "%s · Lease Check" },
  description: "Legal-information tool that points Alberta renters to lease terms worth a closer look, with exact clause evidence and official sources.",
  robots: { index: false },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#2c3a8c" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-CA">
      <head>
        <link rel="preload" href="/vendor/fonts/fraunces-latin-wght-normal.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
      </head>
      <body>
        <a className="skip-link" href="#main">
          Skip to content
        </a>
        <header className="site-header">
          <div className="wrap">
            <Link className="brand" href="/">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/icon.svg" alt="" width={28} height={28} />
              <span>
                Lease Check
                <small>for Alberta renters</small>
              </span>
            </Link>
            <Nav />
          </div>
        </header>
        <main id="main" tabIndex={-1}>
          <div className="wrap">{children}</div>
        </main>
        <footer className="site-footer">
          <div className="wrap stack">
            <p>
              <strong>Legal information, not legal advice.</strong> Lease Check runs a limited set of checks against the Alberta Residential Tenancies Act and
              its regulations. It doesn&apos;t determine whether a lease is legal or safe to sign. For advice about your situation, contact the{" "}
              <a href="https://www.alberta.ca/residential-tenancy-dispute-resolution-service">Residential Tenancy Dispute Resolution Service</a>,{" "}
              <a href="https://www.cplea.ca/housing/">CPLEA</a>, or a lawyer.
            </p>
            <p>
              Built for ENTI 633 at the Haskayne School of Business, University of Calgary. Statutory excerpts © Alberta King&apos;s Printer; consult the official
              consolidations for all purposes of interpreting and applying the law.
            </p>
          </div>
        </footer>
      </body>
    </html>
  );
}
