import Link from "next/link";
import { HomeHero } from "@/components/HomeHero";
import { LeasePreview } from "@/components/LeasePreview";
import { ReviewApp } from "@/components/ReviewApp";
import { LEASES } from "@/fixtures/leases";
import { RULES } from "@/lib/law/rules";
import { previewData } from "@/lib/preview";
import { publicConfig, serverConfig } from "@/lib/server/config";

export const dynamic = "force-dynamic";

export default async function Home() {
  const cfg = publicConfig(serverConfig());
  const samples = LEASES.map(({ id, title, summary, tags, demo, pages, photos }) => ({ id, title, summary, tags, demo, pages, photos: photos ?? [] }));
  const preview = await previewData();
  return (
    <>
      <section className="hero" aria-label="Introduction">
        <HomeHero customInput={cfg.customInput} checks={RULES.filter((r) => r.status === "active").length} />
        <LeasePreview data={preview} />
      </section>
      <ReviewApp config={cfg} samples={samples} />
      <p className="home-more small muted">
        Curious how results are produced, or what isn&apos;t covered? Read <Link href="/about">how it works</Link>, the{" "}
        <Link href="/sources">law and coverage</Link>, and the <Link href="/evaluation">evidence</Link>.
      </p>
    </>
  );
}
