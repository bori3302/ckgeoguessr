import Link from "next/link";
import { Suspense } from "react";
import { NavLinks, NavLinksWithSeason } from "./nav-links";
import { ThemeToggle } from "./theme-toggle";
import { DEFAULT_DISCORD_URL } from "@/lib/constants";

export const NAV = [
  { href: "/", label: "Home" },
  { href: "/leaderboard", label: "Leaderboard" },
  { href: "/schedule", label: "Schedule" },
  { href: "/rules", label: "Rules" },
  { href: "/scoring", label: "Scoring" },
  { href: "/faq", label: "FAQ" },
  { href: "/join", label: "Join" },
  { href: "/seasons", label: "Seasons" },
];

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-surface/90 backdrop-blur">
      <div className="relative max-w-6xl mx-auto px-4 h-14 flex items-center gap-4">
        <Link href="/" className="flex items-center gap-2 font-bold tracking-tight shrink-0">
          <span aria-hidden className="inline-grid place-items-center w-7 h-7 rounded-full bg-accent text-accent-fg text-xs">
            CK
          </span>
          <span className="hidden sm:inline">GeoGuessr League</span>
        </Link>
        <Suspense fallback={<NavLinks items={NAV} />}>
          <NavLinksWithSeason items={NAV} />
        </Suspense>
        <div className="ml-auto flex items-center gap-2">
          <a
            href={DEFAULT_DISCORD_URL}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Discord"
            className="inline-flex items-center gap-1.5 rounded-md bg-[#5865F2] text-white text-sm font-medium px-2.5 sm:px-3 py-1.5 hover:opacity-90"
          >
            <svg aria-hidden viewBox="0 0 24 24" width="16" height="16" fill="currentColor">
              <path d="M20.3 4.4A19.8 19.8 0 0 0 15.4 3l-.6 1.3a18.3 18.3 0 0 0-5.6 0L8.6 3a19.7 19.7 0 0 0-4.9 1.5C.6 9.1-.3 13.6.1 18.1a19.9 19.9 0 0 0 6 3l1.3-2.1a12.9 12.9 0 0 1-2-1l.5-.4a14.2 14.2 0 0 0 12.2 0l.5.4c-.6.4-1.3.7-2 1l1.3 2.1a19.8 19.8 0 0 0 6-3c.5-5.2-.8-9.7-3.6-13.7ZM8 15.3c-1.2 0-2.2-1.1-2.2-2.4s1-2.4 2.2-2.4 2.2 1.1 2.2 2.4-1 2.4-2.2 2.4Zm8 0c-1.2 0-2.2-1.1-2.2-2.4s1-2.4 2.2-2.4 2.2 1.1 2.2 2.4-1 2.4-2.2 2.4Z" />
            </svg>
            <span className="hidden sm:inline">Discord</span>
          </a>
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
