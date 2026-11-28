import Link from "next/link";
import type { LbRow } from "./types";

export function Avatar({ name, url }: { name: string; url: string | null }) {
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element -- arbitrary remote avatar hosts
    return <img src={url} alt="" width={24} height={24} loading="lazy" className="h-6 w-6 shrink-0 rounded-full object-cover bg-surface-2" />;
  }
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
  return (
    <span aria-hidden className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-surface-2 text-[10px] font-semibold text-muted">
      {initials || "?"}
    </span>
  );
}

export function PlayerLink({ row, seasonNumber }: { row: LbRow; seasonNumber: number }) {
  return (
    <Link
      href={`/players/${row.slug}?season=${seasonNumber}`}
      className="flex min-w-0 items-center gap-2 font-medium hover:text-accent focus-visible:text-accent"
    >
      <Avatar name={row.name} url={row.avatarUrl} />
      <span className="truncate">{row.name}</span>
    </Link>
  );
}

/** ▲▼ movement since the previous closed challenge. */
export function Movement({ rank, prev }: { rank: number; prev: number | null }) {
  if (prev === null) return null;
  const d = prev - rank;
  if (d === 0) {
    return (
      <span className="text-[10px] text-muted" title="No change since the previous challenge">
        <span aria-hidden>–</span>
        <span className="sr-only">no change</span>
      </span>
    );
  }
  const up = d > 0;
  return (
    <span
      className={`text-[10px] font-semibold tabular ${up ? "text-accent" : "text-danger"}`}
      title={`${up ? "Up" : "Down"} ${Math.abs(d)} since the previous challenge (was ${prev})`}
    >
      <span aria-hidden>
        {up ? "▲" : "▼"}
        {Math.abs(d)}
      </span>
      <span className="sr-only">
        {up ? "up" : "down"} {Math.abs(d)}
      </span>
    </span>
  );
}
