import { describe, expect, it } from "vitest";
import { addDays, challengeWindow, fmtDate, fmtLeagueTime, todayInTz, zonedToUtc } from "./time";

const iso = (d: Date) => d.toISOString();
const norm = (s: string) => s.replace(/\s/g, " ");

describe("challengeWindow (SPEC §4.4: 12:00:00 AM – 11:59:59 PM ET)", () => {
  it("November date uses EST (UTC-5)", () => {
    const w = challengeWindow("2026-11-27");
    expect(iso(w.releaseAt)).toBe("2026-11-27T05:00:00.000Z");
    expect(iso(w.deadlineAt)).toBe("2026-11-28T04:59:59.000Z");
  });

  it("finale Dec 10 2026", () => {
    const w = challengeWindow("2026-12-10");
    expect(iso(w.releaseAt)).toBe("2026-12-10T05:00:00.000Z");
    expect(iso(w.deadlineAt)).toBe("2026-12-11T04:59:59.000Z");
  });

  it("July date uses EDT (UTC-4)", () => {
    const w = challengeWindow("2026-07-15");
    expect(iso(w.releaseAt)).toBe("2026-07-15T04:00:00.000Z");
    expect(iso(w.deadlineAt)).toBe("2026-07-16T03:59:59.000Z");
  });

  it("spring-forward day 2026-03-08: opens EST, closes EDT (23h window)", () => {
    const w = challengeWindow("2026-03-08");
    expect(iso(w.releaseAt)).toBe("2026-03-08T05:00:00.000Z");
    expect(iso(w.deadlineAt)).toBe("2026-03-09T03:59:59.000Z");
    expect(w.deadlineAt.getTime() - w.releaseAt.getTime()).toBe((23 * 3600 - 1) * 1000);
  });

  it("fall-back day 2026-11-01: opens EDT, closes EST (25h window)", () => {
    const w = challengeWindow("2026-11-01");
    expect(iso(w.releaseAt)).toBe("2026-11-01T04:00:00.000Z");
    expect(iso(w.deadlineAt)).toBe("2026-11-02T04:59:59.000Z");
    expect(w.deadlineAt.getTime() - w.releaseAt.getTime()).toBe((25 * 3600 - 1) * 1000);
  });

  it("days adjacent to DST changes", () => {
    expect(iso(challengeWindow("2026-03-07").deadlineAt)).toBe("2026-03-08T04:59:59.000Z");
    expect(iso(challengeWindow("2026-03-09").releaseAt)).toBe("2026-03-09T04:00:00.000Z");
    expect(iso(challengeWindow("2026-10-31").deadlineAt)).toBe("2026-11-01T03:59:59.000Z");
    expect(iso(challengeWindow("2026-11-02").releaseAt)).toBe("2026-11-02T05:00:00.000Z");
  });
});

describe("zonedToUtc", () => {
  it("converts wall-clock ET times", () => {
    expect(iso(zonedToUtc("2026-12-01", "12:30:00"))).toBe("2026-12-01T17:30:00.000Z");
    expect(iso(zonedToUtc("2026-06-01", "12:30"))).toBe("2026-06-01T16:30:00.000Z");
    expect(iso(zonedToUtc("2026-12-01", "09:00:00", "UTC"))).toBe("2026-12-01T09:00:00.000Z");
  });
});

describe("todayInTz", () => {
  it("rolls over at midnight ET, not UTC", () => {
    expect(todayInTz(new Date("2026-11-28T04:59:59Z"))).toBe("2026-11-27");
    expect(todayInTz(new Date("2026-11-28T05:00:00Z"))).toBe("2026-11-28");
    expect(todayInTz(new Date("2026-11-28T23:30:00Z"))).toBe("2026-11-28");
    // Summer: EDT → rollover at 04:00Z.
    expect(todayInTz(new Date("2026-07-04T03:59:59Z"))).toBe("2026-07-03");
    expect(todayInTz(new Date("2026-07-04T04:00:00Z"))).toBe("2026-07-04");
  });

  it("agrees with challengeWindow boundaries", () => {
    const w = challengeWindow("2026-12-01");
    expect(todayInTz(w.releaseAt)).toBe("2026-12-01");
    expect(todayInTz(w.deadlineAt)).toBe("2026-12-01");
    expect(todayInTz(new Date(w.deadlineAt.getTime() + 1000))).toBe("2026-12-02");
    expect(todayInTz(new Date(w.releaseAt.getTime() - 1000))).toBe("2026-11-30");
  });
});

describe("addDays", () => {
  it("crosses months and years", () => {
    expect(addDays("2026-11-27", 13)).toBe("2026-12-10");
    expect(addDays("2026-11-30", 1)).toBe("2026-12-01");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-01-01", -1)).toBe("2026-12-31");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2026-11-01", 0)).toBe("2026-11-01");
  });

  it("is unaffected by DST", () => {
    expect(addDays("2026-03-07", 1)).toBe("2026-03-08");
    expect(addDays("2026-03-08", 1)).toBe("2026-03-09");
    expect(addDays("2026-10-31", 2)).toBe("2026-11-02");
  });
});

describe("formatting", () => {
  it("fmtLeagueTime shows ET", () => {
    expect(norm(fmtLeagueTime(challengeWindow("2026-12-01").deadlineAt))).toBe("Dec 1, 11:59 PM ET");
    expect(norm(fmtLeagueTime(challengeWindow("2026-07-15").releaseAt))).toBe("Jul 15, 12:00 AM ET");
  });

  it("fmtDate", () => {
    expect(fmtDate("2026-11-27")).toBe("Fri, Nov 27");
    expect(fmtDate("2026-12-10")).toBe("Thu, Dec 10");
  });
});
