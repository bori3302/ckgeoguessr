import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader, EmptyState } from "@/components/ui";
import { DEFAULT_RULES_MD } from "@/lib/content/defaults";
import { getSeasonContext, SeasonPicker, type SeasonSearchParams } from "@/components/public/season-context";
import { SectionMarkdown, SectionNav, extractSections } from "@/components/public/section-markdown";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Rules" };

export default async function RulesPage({ searchParams }: { searchParams: SeasonSearchParams }) {
  const { season, seasons } = await getSeasonContext(searchParams);
  if (!season) {
    return (
      <>
        <PageHeader title="Rules" />
        <EmptyState>No season has been set up yet.</EmptyState>
      </>
    );
  }
  const md = season.rulesMarkdown.trim() ? season.rulesMarkdown : DEFAULT_RULES_MD;
  const sections = extractSections(md);
  return (
    <>
      <PageHeader
        title="Rules"
        subtitle={
          <>
            {season.name}. Point values are on the{" "}
            <Link href={`/scoring?season=${season.number}`} className="text-accent underline">
              Scoring
            </Link>{" "}
            page.
          </>
        }
        actions={<SeasonPicker seasons={seasons} season={season} />}
      />
      <div className="grid gap-6 lg:grid-cols-[1fr_15rem] lg:items-start">
        <div className="lg:order-2 lg:sticky lg:top-20">
          <SectionNav sections={sections} />
        </div>
        <article className="min-w-0 rounded-xl border border-line bg-surface p-4 sm:p-6 lg:order-1">
          <SectionMarkdown>{md}</SectionMarkdown>
        </article>
      </div>
    </>
  );
}
