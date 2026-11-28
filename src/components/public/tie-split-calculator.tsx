"use client";
import { useId, useState } from "react";
import { fmtPts, placementPoints, tieSplit } from "@/lib/scoring/engine";
import type { LeagueSettings } from "@/lib/scoring/settings";
import { input } from "@/components/ui";

type Mode = "positions" | "range";

const ordinal = (n: number) => {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};

const clampInt = (v: string, min: number, max: number, fallback: number) => {
  const n = Math.floor(Number(v));
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
};

/** Interactive tie split calculator (SPEC §4.5). Uses the season's own settings. */
export function TieSplitCalculator({ settings }: { settings: LeagueSettings }) {
  const uid = useId();
  const [mode, setMode] = useState<Mode>("positions");
  const [finale, setFinale] = useState(false);
  const [picked, setPicked] = useState<number[]>([1, 2]);
  const [first, setFirst] = useState("1");
  const [count, setCount] = useState("2");

  const gridSize = Math.max(16, settings.placementTable.length + 1);
  const positions =
    mode === "positions"
      ? [...picked].sort((a, b) => a - b)
      : (() => {
          const f = clampInt(first, 1, 999, 1);
          const k = clampInt(count, 1, 100, 1);
          return Array.from({ length: k }, (_, i) => f + i);
        })();

  const each = tieSplit(settings, positions, finale);
  const parts = positions.map((p) => placementPoints(settings, p, finale));
  const total = parts.reduce((a, b) => a + b, 0);
  const contiguous = positions.every((p, i) => i === 0 || p === positions[i - 1] + 1);
  const nextPos = positions.length ? positions[positions.length - 1] + 1 : null;

  const toggle = (p: number) =>
    setPicked((cur) => (cur.includes(p) ? cur.filter((x) => x !== p) : [...cur, p]));

  const tabBtn = (m: Mode, label: string) => (
    <button
      type="button"
      role="tab"
      aria-selected={mode === m}
      onClick={() => setMode(m)}
      className={`px-3 py-1.5 text-sm rounded-md ${mode === m ? "bg-surface text-text font-medium shadow-sm" : "text-muted hover:text-text"}`}
    >
      {label}
    </button>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div role="tablist" aria-label="Calculator mode" className="inline-flex rounded-lg bg-surface-2 p-1">
          {tabBtn("positions", "Pick positions")}
          {tabBtn("range", "First place + players")}
        </div>
        <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
          <input
            type="checkbox"
            checked={finale}
            onChange={(e) => setFinale(e.target.checked)}
            className="h-4 w-4 accent-[var(--accent)]"
          />
          Finale (×{settings.finaleMultiplier})
        </label>
      </div>

      {mode === "positions" ? (
        <fieldset>
          <legend className="text-sm text-muted mb-2">Tied positions (select two or more)</legend>
          <div className="grid grid-cols-4 sm:grid-cols-8 gap-1.5">
            {Array.from({ length: gridSize }, (_, i) => i + 1).map((p) => {
              const on = picked.includes(p);
              return (
                <button
                  key={p}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggle(p)}
                  className={`rounded-md border px-2 py-1.5 text-sm tabular ${
                    on ? "border-accent bg-accent text-accent-fg font-semibold" : "border-line bg-surface hover:bg-surface-2"
                  }`}
                >
                  {ordinal(p)}
                </button>
              );
            })}
          </div>
          <div className="mt-2 flex gap-2">
            <button type="button" className="text-xs text-muted underline hover:text-text" onClick={() => setPicked([])}>
              Clear
            </button>
            <button type="button" className="text-xs text-muted underline hover:text-text" onClick={() => setPicked([1, 2])}>
              Reset example
            </button>
          </div>
        </fieldset>
      ) : (
        <div className="grid grid-cols-2 gap-3 max-w-sm">
          <div>
            <label htmlFor={`${uid}-first`} className="block text-sm text-muted mb-1">
              Tied for position
            </label>
            <input
              id={`${uid}-first`}
              type="number"
              inputMode="numeric"
              min={1}
              value={first}
              onChange={(e) => setFirst(e.target.value)}
              className={input}
            />
          </div>
          <div>
            <label htmlFor={`${uid}-count`} className="block text-sm text-muted mb-1">
              Number of players
            </label>
            <input
              id={`${uid}-count`}
              type="number"
              inputMode="numeric"
              min={1}
              max={100}
              value={count}
              onChange={(e) => setCount(e.target.value)}
              className={input}
            />
          </div>
        </div>
      )}

      <div className="rounded-lg border border-line bg-surface-2 p-4" aria-live="polite">
        {positions.length === 0 ? (
          <p className="text-muted text-sm">Select at least one position.</p>
        ) : (
          <>
            <div className="text-sm text-muted">
              {positions.length === 1 ? "Points for" : `Each of the ${positions.length} tied players gets`}
            </div>
            <div className="text-3xl font-bold tabular text-accent">{fmtPts(each)} pts</div>
            <div className="mt-2 text-sm tabular break-words">
              {positions.length > 1 ? (
                <>
                  ({parts.map((p) => fmtPts(p)).join(" + ")}) / {positions.length} = {fmtPts(total)} / {positions.length} ={" "}
                  <strong>{fmtPts(each)}</strong>
                </>
              ) : (
                <>
                  {ordinal(positions[0])} place = <strong>{fmtPts(each)}</strong>
                </>
              )}
            </div>
            <div className="mt-1 text-xs text-muted">
              Positions: {positions.map(ordinal).join(", ")}
              {finale ? ` · finale ×${settings.finaleMultiplier} applied` : ""}
              {positions.length > 1 && contiguous && nextPos ? ` · the next player is ${ordinal(nextPos)}` : ""}
            </div>
            {!contiguous && (
              <div className="mt-1 text-xs text-warn">
                Real ties always share consecutive positions. Non-consecutive picks are shown for reference.
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
