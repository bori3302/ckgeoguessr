/** League time helpers. All dates are calendar dates in the league timezone (America/New_York). */
export const LEAGUE_TZ = "America/New_York";

/** Offset (minutes) of `tz` from UTC at the given instant. EDT → -240, EST → -300. */
function tzOffsetMinutes(instant: Date, tz: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(instant);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return Math.round((asUtc - instant.getTime()) / 60000);
}

/** UTC instant for a wall-clock time in `tz`. */
export function zonedToUtc(date: string, time: string, tz: string = LEAGUE_TZ): Date {
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm, ss] = time.split(":").map(Number);
  const guess = Date.UTC(y, m - 1, d, hh, mm || 0, ss || 0);
  let off = tzOffsetMinutes(new Date(guess), tz);
  let utc = guess - off * 60000;
  // Re-check once in case the guess crossed a DST boundary.
  const off2 = tzOffsetMinutes(new Date(utc), tz);
  if (off2 !== off) {
    off = off2;
    utc = guess - off * 60000;
  }
  return new Date(utc);
}

/** A challenge on `date` opens 12:00:00 AM and closes 11:59:59 PM league time (SPEC §4.4). */
export function challengeWindow(date: string, tz: string = LEAGUE_TZ) {
  return {
    releaseAt: zonedToUtc(date, "00:00:00", tz),
    deadlineAt: zonedToUtc(date, "23:59:59", tz),
  };
}

/** Today's calendar date (YYYY-MM-DD) in the league timezone. */
export function todayInTz(now: Date = new Date(), tz: string = LEAGUE_TZ): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** YYYY-MM-DD plus n days. */
export function addDays(date: string, n: number): string {
  const [y, m, d] = date.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return t.toISOString().slice(0, 10);
}

/** "Dec 1, 11:59 PM ET" */
export function fmtLeagueTime(d: Date, tz: string = LEAGUE_TZ): string {
  return (
    new Intl.DateTimeFormat("en-US", { timeZone: tz, month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(d) +
    " ET"
  );
}

/** "Thu, Nov 27" for a YYYY-MM-DD calendar date. */
export function fmtDate(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric" }).format(
    new Date(Date.UTC(y, m - 1, d)),
  );
}
