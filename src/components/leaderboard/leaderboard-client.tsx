"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { btn, input } from "@/components/ui";
import {
  ALL_SORT_KEYS,
  PRESETS,
  SORT_LABELS,
  STAT_COLUMNS,
  defaultDir,
  sortRows,
  type SortDir,
  type SortKey,
} from "./columns";
import { MatrixTable } from "./matrix-table";
import { StandingsTable } from "./standings-table";
import type { LbData } from "./types";

const STORAGE_KEY = "lb:detailed";
type View = "standings" | "matrix";

function readStoredDetailed(): boolean | null {
  try {
    const v = window.localStorage.getItem(STORAGE_KEY);
    return v === "1" ? true : v === "0" ? false : null;
  } catch {
    return null;
  }
}
function storeDetailed(v: boolean) {
  try {
    window.localStorage.setItem(STORAGE_KEY, v ? "1" : "0");
  } catch {
    /* storage unavailable */
  }
}

const isSortKey = (s: string | null): s is SortKey => !!s && (ALL_SORT_KEYS as string[]).includes(s);

export function LeaderboardClient({ data }: { data: LbData }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const ids = useId();

  const initialSort = isSortKey(params.get("sort")) ? (params.get("sort") as SortKey) : "rank";
  const dirParam = params.get("dir");
  const [sort, setSort] = useState<SortKey>(initialSort);
  const [dir, setDir] = useState<SortDir>(dirParam === "asc" || dirParam === "desc" ? dirParam : defaultDir(initialSort));
  const detailedParam = params.get("detailed");
  const [detailed, setDetailed] = useState<boolean>(detailedParam === "1");
  const [q, setQ] = useState(params.get("q") ?? "");
  const [minPlayed, setMinPlayed] = useState<number>(() => {
    const n = Number(params.get("min"));
    return Number.isInteger(n) && n > 0 ? n : 0;
  });
  const [view, setView] = useState<View>(params.get("view") === "matrix" ? "matrix" : "standings");

  // Push state into the URL (without scrolling). Reads the live URL so rapid updates don't clobber each other.
  const updateUrl = useCallback(
    (changes: Record<string, string | null>) => {
      const p = new URLSearchParams(typeof window !== "undefined" ? window.location.search : params.toString());
      for (const [k, v] of Object.entries(changes)) {
        if (v === null || v === "") p.delete(k);
        else p.set(k, v);
      }
      if (!p.get("season")) p.set("season", String(data.seasonNumber));
      const qs = p.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [params, pathname, router, data.seasonNumber],
  );

  // No ?detailed in URL: fall back to the remembered preference.
  useEffect(() => {
    if (detailedParam !== null) {
      storeDetailed(detailedParam === "1");
      return;
    }
    const stored = readStoredDetailed();
    if (stored) {
      setDetailed(true);
      updateUrl({ detailed: "1" });
    }
    // Only on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Debounce the search box into the URL.
  const qTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (qTimer.current) clearTimeout(qTimer.current);
  }, []);
  const onSearch = (v: string) => {
    setQ(v);
    if (qTimer.current) clearTimeout(qTimer.current);
    qTimer.current = setTimeout(() => updateUrl({ q: v.trim() || null }), 350);
  };

  const applySort = (k: SortKey, d: SortDir) => {
    setSort(k);
    setDir(d);
    updateUrl({ sort: k === "rank" && d === "asc" ? null : k, dir: k === "rank" && d === "asc" ? null : d });
  };
  const onHeaderSort = (k: SortKey) => {
    if (k === sort) applySort(k, dir === "asc" ? "desc" : "asc");
    else applySort(k, defaultDir(k));
  };
  const toggleDetailed = () => {
    const next = !detailed;
    setDetailed(next);
    storeDetailed(next);
    updateUrl({ detailed: next ? "1" : null });
  };
  const changeView = (v: View) => {
    setView(v);
    updateUrl({ view: v === "matrix" ? "matrix" : null });
  };
  const onTabKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const next: View = view === "standings" ? "matrix" : "standings";
    changeView(next);
    document.getElementById(`${ids}-tab-${next}`)?.focus();
  };

  const columns = useMemo(
    () =>
      STAT_COLUMNS.filter(
        (c) => (!c.finaleOnly || data.hasFinale) && (!c.detailed || detailed || c.key === sort),
      ),
    [detailed, sort, data.hasFinale],
  );

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return data.rows.filter(
      (r) => (!needle || r.name.toLowerCase().includes(needle)) && r.played >= minPlayed,
    );
  }, [data.rows, q, minPlayed]);
  const sorted = useMemo(() => sortRows(filtered, sort, dir), [filtered, sort, dir]);

  const activePreset = PRESETS.find((p) => p.sort === sort && p.dir === dir)?.id ?? null;
  const official = sort === "rank" && dir === "asc";
  const closedCount = data.challenges.length;
  const filtersActive = q.trim() !== "" || minPlayed > 0;

  return (
    <div className="space-y-4">
      {/* Tabs */}
      <div role="tablist" aria-label="Leaderboard view" className="inline-flex rounded-lg border border-line bg-surface p-1">
        {(["standings", "matrix"] as const).map((v) => (
          <button
            key={v}
            id={`${ids}-tab-${v}`}
            type="button"
            role="tab"
            aria-selected={view === v}
            aria-controls={`${ids}-panel`}
            tabIndex={view === v ? 0 : -1}
            onClick={() => changeView(v)}
            onKeyDown={onTabKey}
            className={`rounded-md px-4 py-1.5 text-sm font-medium ${
              view === v ? "bg-accent text-accent-fg" : "text-muted hover:text-text"
            }`}
          >
            {v === "standings" ? "Standings" : "Matrix"}
          </button>
        ))}
      </div>

      {/* Toolbar */}
      <div className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-3 sm:flex-row sm:flex-wrap sm:items-end">
        <label className="flex min-w-0 flex-col gap-1 text-xs text-muted sm:w-56">
          Search players
          <input
            type="search"
            value={q}
            onChange={(e) => onSearch(e.target.value)}
            placeholder="Name…"
            className={input}
            autoComplete="off"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs text-muted sm:w-40">
          Played at least
          <select
            className={input}
            value={minPlayed}
            onChange={(e) => {
              const n = Number(e.target.value);
              setMinPlayed(n);
              updateUrl({ min: n > 0 ? String(n) : null });
            }}
          >
            <option value={0}>Any</option>
            {Array.from({ length: closedCount }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>
                {n} challenge{n === 1 ? "" : "s"}
              </option>
            ))}
          </select>
        </label>
        {view === "standings" && (
          <button
            type="button"
            role="switch"
            aria-checked={detailed}
            onClick={toggleDetailed}
            className="flex items-center gap-2 self-start text-sm sm:ml-auto sm:self-end sm:pb-2"
          >
            <span
              aria-hidden
              className={`relative inline-block h-5 w-9 rounded-full transition-colors ${detailed ? "bg-accent" : "bg-surface-2 border border-line"}`}
            >
              <span
                className={`absolute top-0.5 h-4 w-4 rounded-full bg-surface shadow transition-all ${detailed ? "left-[18px]" : "left-0.5"}`}
              />
            </span>
            Show detailed stats
          </button>
        )}
      </div>

      {/* Quick-sort presets */}
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Quick sort">
        <span className="text-xs text-muted">Sort:</span>
        {PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            aria-pressed={activePreset === p.id}
            onClick={() => applySort(p.sort, p.dir)}
            className={`rounded-full border px-3 py-1 text-xs font-medium ${
              activePreset === p.id
                ? "border-accent bg-accent/15 text-accent"
                : "border-line bg-surface text-muted hover:text-text"
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted" aria-live="polite">
        {!official && (
          <span className="rounded-md bg-info/10 px-2 py-1 text-info">
            Sorted by {SORT_LABELS[sort]} ({dir === "asc" ? "ascending" : "descending"}) — official rank shown
            <button type="button" onClick={() => applySort("rank", "asc")} className="ml-2 underline hover:no-underline">
              Reset
            </button>
          </span>
        )}
        {filtersActive && (
          <span>
            Showing {sorted.length} of {data.rows.length} players
          </span>
        )}
        {data.dropCount > 0 && !data.dropsFinal && (
          <span>Drops are projected until the season is complete.</span>
        )}
      </div>

      <div id={`${ids}-panel`} role="tabpanel" aria-labelledby={`${ids}-tab-${view}`}>
        {sorted.length === 0 ? (
          <div className="rounded-xl border border-dashed border-line p-8 text-center text-muted">
            No players match these filters.
            <div className="mt-3">
              <button
                type="button"
                className={btn.secondary}
                onClick={() => {
                  setQ("");
                  setMinPlayed(0);
                  updateUrl({ q: null, min: null });
                }}
              >
                Clear filters
              </button>
            </div>
          </div>
        ) : view === "standings" ? (
          <StandingsTable rows={sorted} columns={columns} sort={sort} dir={dir} onSort={onHeaderSort} dropCount={data.dropCount} seasonNumber={data.seasonNumber} />
        ) : (
          <MatrixTable rows={sorted} challenges={data.challenges} seasonNumber={data.seasonNumber} />
        )}
      </div>
    </div>
  );
}
