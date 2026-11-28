import Link from "next/link";
import { DEFAULT_DISCORD_URL } from "@/lib/constants";

export function SiteFooter() {
  return (
    <footer className="border-t border-line mt-12">
      <div className="max-w-6xl mx-auto px-4 py-6 text-sm text-muted flex flex-wrap gap-x-6 gap-y-2 items-center">
        <span>CK GeoGuessr League · All times Eastern (ET)</span>
        <a href={DEFAULT_DISCORD_URL} target="_blank" rel="noopener noreferrer" className="hover:text-text">
          Discord
        </a>
        <Link href="/hall-of-fame" className="hover:text-text">
          Hall of Fame
        </Link>
        <Link href="/admin" className="ml-auto hover:text-text">
          Admin
        </Link>
      </div>
    </footer>
  );
}
