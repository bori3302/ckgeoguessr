"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

/** Dropdown that sets ?season=<number> on the current page. Wrap in <Suspense> when used. */
export function SeasonSelect({ seasons, current }: { seasons: { number: number; name: string }[]; current: number }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  if (seasons.length <= 1) return null;
  return (
    <label className="inline-flex items-center gap-2 text-sm">
      <span className="text-muted">Season</span>
      <select
        className="rounded-md border border-line bg-surface px-2 py-1.5"
        value={current}
        onChange={(e) => {
          const p = new URLSearchParams(params.toString());
          p.set("season", e.target.value);
          router.push(`${pathname}?${p.toString()}`);
        }}
      >
        {seasons.map((s) => (
          <option key={s.number} value={s.number}>
            {s.name}
          </option>
        ))}
      </select>
    </label>
  );
}
