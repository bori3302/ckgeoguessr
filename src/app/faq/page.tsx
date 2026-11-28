import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader, EmptyState } from "@/components/ui";
import { DEFAULT_FAQ_MD } from "@/lib/content/defaults";
import { DEFAULT_DISCORD_URL } from "@/lib/constants";
import { getSeasonContext, SeasonPicker, type SeasonSearchParams } from "@/components/public/season-context";
import { SectionMarkdown } from "@/components/public/section-markdown";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "FAQ" };

export default async function FaqPage({ searchParams }: { searchParams: SeasonSearchParams }) {
  const { season, seasons } = await getSeasonContext(searchParams);
  if (!season) {
    return (
      <>
        <PageHeader title="FAQ" />
        <EmptyState>No season has been set up yet.</EmptyState>
      </>
    );
  }
  const md = season.faqMarkdown.trim() ? season.faqMarkdown : DEFAULT_FAQ_MD;
  return (
    <>
      <PageHeader
        title="Frequently asked questions"
        subtitle={season.name}
        actions={<SeasonPicker seasons={seasons} season={season} />}
      />
      <article className="max-w-3xl rounded-xl border border-line bg-surface p-4 sm:p-6">
        <SectionMarkdown>{md}</SectionMarkdown>
      </article>
      <p className="mt-6 max-w-3xl text-sm text-muted">
        Still stuck? Read the{" "}
        <Link href={`/rules?season=${season.number}`} className="text-accent underline">
          full rules
        </Link>{" "}
        or ask in the{" "}
        <a href={season.discordUrl ?? DEFAULT_DISCORD_URL} target="_blank" rel="noopener noreferrer" className="text-accent underline">
          Discord server
        </a>
        .
      </p>
    </>
  );
}
