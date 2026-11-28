"use client";
import Link from "next/link";
import { DEFAULT_DISCORD_URL } from "@/lib/constants";
import { usePathname, useSearchParams } from "next/navigation";
import { useState } from "react";

type NavItem = { href: string; label: string };

/** Nav links that keep the selected season (?season=) apply site-wide. */
const SEASON_SCOPED = new Set(["/leaderboard", "/schedule", "/rules", "/scoring", "/faq", "/join"]);

/** Reads ?season= from the URL. Must be rendered inside <Suspense> (fallback: <NavLinks />). */
export function NavLinksWithSeason({ items }: { items: NavItem[] }) {
  const season = useSearchParams().get("season");
  return <NavLinks items={items} season={season && /^\d+$/.test(season) ? season : null} />;
}

export function NavLinks({ items, season = null }: { items: NavItem[]; season?: string | null }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));
  const hrefFor = (href: string) => (season && SEASON_SCOPED.has(href) ? `${href}?season=${season}` : href);
  const discordUrl = DEFAULT_DISCORD_URL;
  return (
    <>
      <nav className="hidden md:flex items-center gap-1 text-sm" aria-label="Main">
        {items.map((i) => (
          <Link
            key={i.href}
            href={hrefFor(i.href)}
            className={`px-2.5 py-1.5 rounded-md ${isActive(i.href) ? "bg-surface-2 text-text font-medium" : "text-muted hover:text-text"}`}
          >
            {i.label}
          </Link>
        ))}
      </nav>
      <button
        className="md:hidden rounded-md border border-line px-2.5 py-1.5 text-sm"
        aria-expanded={open}
        aria-controls="mobile-nav"
        onClick={() => setOpen((o) => !o)}
      >
        Menu
      </button>
      {open && (
        <nav
          id="mobile-nav"
          className="md:hidden absolute left-0 right-0 top-14 border-b border-line bg-surface px-4 py-2 grid grid-cols-2 gap-1"
          aria-label="Main"
        >
          {items.map((i) => (
            <Link
              key={i.href}
              href={hrefFor(i.href)}
              onClick={() => setOpen(false)}
              className={`px-3 py-2 rounded-md text-sm ${isActive(i.href) ? "bg-surface-2 font-medium" : "text-muted"}`}
            >
              {i.label}
            </Link>
          ))}
          <a
            href={discordUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setOpen(false)}
            className="px-3 py-2 rounded-md text-sm text-muted"
          >
            Discord
          </a>
        </nav>
      )}
    </>
  );
}
