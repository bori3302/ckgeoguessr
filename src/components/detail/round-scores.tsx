/** A strip of round scores with perfect / sniper / below-threshold markers. Server-safe. */

export interface RoundScoresProps {
  scores: (number | null)[];
  maxPerRound: number;
  threshold: number;
  /** 1-based sniper round, if known. */
  sniperRound: number | null;
  /** Did this player win the sniper bonus? */
  sniperWinner?: boolean;
}

export function RoundScores({ scores, maxPerRound, threshold, sniperRound, sniperWinner }: RoundScoresProps) {
  return (
    <div>
      <ol className="grid grid-cols-5 sm:grid-cols-10 gap-1.5" aria-label="Round scores">
        {scores.map((v, i) => {
          const round = i + 1;
          const perfect = v !== null && v >= maxPerRound;
          const low = v === null || v < threshold;
          const sniper = sniperRound === round;
          const tone = perfect
            ? "border-gold bg-gold/15 text-gold font-semibold"
            : low
              ? "border-danger/40 text-danger"
              : "border-line";
          return (
            <li
              key={round}
              className={`relative rounded-md border px-1.5 py-1 text-center ${tone} ${sniper ? "ring-2 ring-info" : ""}`}
            >
              <div className="text-[10px] uppercase text-muted">
                R{round}
                {sniper && <span className="text-info font-semibold"> · S</span>}
              </div>
              <div className="tabular text-sm">{v === null ? "–" : v.toLocaleString("en-US")}</div>
              <span className="sr-only">
                {perfect ? " perfect round" : ""}
                {sniper ? " sniper round" : ""}
                {low ? ` below ${threshold}` : ""}
              </span>
            </li>
          );
        })}
      </ol>
      <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        <span>
          <span className="inline-block h-2.5 w-2.5 rounded-sm bg-gold/40 border border-gold align-middle mr-1" />
          {maxPerRound.toLocaleString("en-US")} (5K)
        </span>
        <span>
          <span className="inline-block h-2.5 w-2.5 rounded-sm ring-2 ring-info align-middle mr-1" />
          Sniper round{sniperWinner ? " (won)" : ""}
        </span>
        <span>
          <span className="inline-block h-2.5 w-2.5 rounded-sm border border-danger/60 align-middle mr-1" />
          Below {threshold.toLocaleString("en-US")}
        </span>
      </p>
    </div>
  );
}
