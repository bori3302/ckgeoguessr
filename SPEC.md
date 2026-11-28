# CK GeoGuessr League — Website Specification

> Status: v1.1 · Last updated 2026-11-28 (deadlines, sniper and timezone decided)
> Scope: A public website for an asynchronous GeoGuessr challenge-link league, with an admin area for entering scores, built to run many seasons.

---

## 1. Goals

1. **Public info hub.** Rules, scoring, FAQ, schedule and how to join, all in one place (this replaces the Google Sheet tabs).
2. **Live leaderboard.** Season standings computed automatically from round scores. The table can be sorted by many criteria and has a toggle for detailed stats.
3. **Player pages.** Click any player to see their season breakdown, round-level scores and career history.
4. **Admin tools.** Authorized admins can create seasons and challenges and add, edit or import scores. Standings recompute on every change.
5. **Multi-season.** Seasons are first-class objects. Each season keeps its own rules config, schedule, roster and results. Past seasons stay browsable, and players have career stats across seasons.

### Non-goals (v1)
- Hosting the GeoGuessr game itself. Players still play on geoguessr.com via challenge links.
- Payments or prize handling.
- Real-time chat. Discord is the community channel.

---

## 2. Tech Stack (recommended)

| Layer | Choice | Why |
|---|---|---|
| Framework | **Next.js (App Router) + TypeScript** | Server-rendered public pages, API routes for admin, one deployable unit |
| Database | **SQLite** in development, **PostgreSQL** (Supabase or Neon) in production | Zero-setup locally. Switching is a one-line Prisma `provider` change |
| ORM | **Prisma** | Typed schema and migrations |
| Auth | **Discord OAuth** plus an **owner password** bootstrap login, with a signed JWT session cookie (`jose`) | The league lives on Discord. The password login lets the owner get in before Discord is configured |
| UI | Tailwind CSS + shadcn/ui, TanStack Table for sortable tables, Recharts for charts | Fast to build, accessible |
| Hosting | Vercel (app) + managed Postgres | Zero-ops |
| Tests | Vitest for the scoring engine, Playwright for key flows | The scoring engine must be fully unit-tested |

Any equivalent stack is fine as long as the **scoring engine is a pure, isolated, tested module** (see §6).

---

## 3. Site Map

| Route | Page | Access |
|---|---|---|
| `/` | Home: current season banner, today's challenge link, countdown to deadline, top 5 standings, Discord/Join CTA | Public |
| `/rules` | Rules: League Overview, Placement Scoring, Modifiers & Bonuses, Standings/Tiebreakers/Edge Cases, Fair Play (one tab, sectioned) | Public |
| `/scoring` | Scoring: League Settings table, Placement Points table, Bonus table, **interactive Tie Split Calculator**, tiebreaker order | Public |
| `/faq` | FAQ | Public |
| `/join` | How to join: Google Form link (or native signup, see §8.4), Discord invite, current signups list | Public |
| `/schedule` | Season schedule: every challenge with date, map, link (revealed on its release date), deadline and status | Public |
| `/leaderboard` | Season standings (default: current season) with season selector | Public |
| `/challenges/[id]` | Challenge results: placements, per-round averages, sniper round, bonuses | Public (after release) |
| `/players/[slug]` | Player detail: season view and career view | Public |
| `/seasons` | Season archive: list of all seasons with champion and podium | Public |
| `/hall-of-fame` | All-time records and champions | Public |
| `/admin/**` | Admin dashboard (see §8) | Admin only |

Rules, Scoring and FAQ text is **per season** (see §5), so `/rules?season=2` shows the rules that applied in Season 2.

Global nav: Home · Leaderboard · Schedule · Rules · Scoring · FAQ · Join · Seasons. Season selector in the header. Discord button always visible.

---

## 4. League Rules (source of truth, Season 1)

This section is the canonical content for the Rules and Scoring pages and the exact logic the scoring engine implements. All numbers here are **season settings** (§5.2), not hard-coded constants.

### 4.1 League Overview
| Item | Value |
|---|---|
| Format | Challenge links, 10 rounds per seed, 50,000 max points, asynchronous |
| Players | Sign up through the Google Form. See current signups |
| Season schedule | 14 challenges over 2 weeks. Starts Nov 27, ends Dec 10 |
| How to play | Each day a new challenge link is posted on the Schedule page and in Discord. Play its 10 rounds |
| Challenge window | **24 hours.** Each challenge opens at 12:00 AM Eastern and closes at 11:59:59 PM Eastern the same day |
| League timezone | **America/New_York (Eastern Time)** for all dates and deadlines |
| Prizes | TBD |
| How to join | Fill out the Google Form and join the Discord server |
| Discord | https://discord.gg/8DVyPy87BT |

### 4.2 League Settings (defaults)
| Setting | Value | Notes |
|---|---|---|
| Rounds per challenge | 10 | |
| Max points per round | 5,000 | GeoGuessr perfect score |
| Max points per challenge | 50,000 | rounds × max per round (derived) |
| Lowest challenges dropped per player | 2 | |
| Finale placement multiplier | 2 | Placement points only. Bonuses are not doubled |
| Consistency threshold | 3,500 | Minimum score on every round |

### 4.3 Placement Points (F1 system)
| Finish | Challenge | Finale (×2) |
|---|---|---|
| 1st | 30 | 60 |
| 2nd | 23 | 46 |
| 3rd | 18 | 36 |
| 4th | 14 | 28 |
| 5th | 11 | 22 |
| 6th | 9 | 18 |
| 7th | 7 | 14 |
| 8th | 5 | 10 |
| 9th | 4 | 8 |
| 10th | 3 | 6 |
| 11th–15th | 2 | 4 |
| 16th and below (participation) | 1 | 2 |
| DNF | 0 | 0 |

### 4.4 Per-challenge placement
- Each challenge is open for **24 hours**: from 12:00:00 AM ET to 11:59:59 PM ET on its scheduled date (DST-aware, so stored UTC times differ between EDT and EST).
- After a challenge's **deadline**, every player who played **at least one round** is ranked by raw total (sum of their 10 round scores, unplayed rounds = 0), highest first.
- **DNF** = zero rounds played → 0 league points, not ranked, gets no bonuses.
- **Partial play** = missing rounds count as 0. The player is ranked on that total.

### 4.5 Placement ties
Players with equal raw totals share the positions they occupy, and each gets the **average of those positions' points**. This generalizes the 2-way rule to N-way ties.
- 2-way tie for 1st: (30 + 23) / 2 = **26.5** each (matches the sheet's calculator).
- 3-way tie for 2nd: (23 + 18 + 14) / 3 = **18.333…** each. The next player is 5th.
- The finale multiplier applies to the table values before averaging. The result is the same either way.

### 4.6 Bonuses (per challenge, never multiplied)
| Bonus | Points | Max | Rule |
|---|---|---|---|
| 5K | +1 per round scored exactly 5,000 | +2 | Counted per round |
| Sniper | +1 (split on ties) | +1 | Find the **hardest round**: the round with the lowest average score across players who played it. If two rounds tie on average, the **earlier round wins**. The player(s) with the **highest score on that round** get the point (score only, never distance). N-way tie → 1/N each |
| Consistency | +1 | +1 | Played all rounds and scored ≥ 3,500 on **every** round |

**Challenge league points** = placement points (× finale multiplier if finale) + bonus points.

### 4.7 Drop challenges
- Each player's **2 lowest challenge league-point totals** (bonuses included) are dropped. DNFs (0) count and are usually the first dropped.
- Season challenges count as DNF for a player who never played them, including challenges before the player joined.
- **Drop tie-break (deterministic):** among equal league-point totals, drop the one with the lower raw score first, then the earlier challenge.
- **Early season:** drops only apply once more challenges have closed than would be dropped (with 2 drops, from the 3rd closed challenge on). Otherwise day-1 standings would all be zero.
- Drops are recalculated live as the season progresses. Show them as "projected drops" until the season is complete.
- The finale **can** be dropped unless the season setting `finale_droppable = false` (see §13 open questions).

### 4.8 Season standings
1. **Primary:** total league points after drops.
2. **Tiebreaker 1:** cumulative raw GeoGuessr points across **counted** (non-dropped) challenges.
3. **Tiebreaker 2:** most 1st-place finishes across all challenges in the season. A shared 1st counts as a win.
4. If still tied: shared rank (displayed as "T-3").

### 4.9 Fair Play
- **No spoilers:** play each seed once only. No alt accounts, no searching for locations.
- **No external assistance:** no scripts, no internet lookups, nothing outside the game.
- Admins can **disqualify** a player from a challenge or a season (§8.3). A DQ'd result counts as a DNF and is excluded from that challenge's averages.

---

## 5. Data Model

All rule numbers live in the database per season, so changing rules for Season 3 never rewrites Season 1 history.

### 5.1 Entities

```
Season
  id, number (1,2,3…), name ("Season 1 — Winter 2026"), slug
  status: draft | signups_open | active | completed | archived
  start_date, end_date, timezone (IANA, e.g. "America/New_York")
  signup_form_url, discord_url, prizes_text
  rules_markdown, faq_markdown         -- per-season page content
  settings_json                        -- see 5.2
  champion_player_id (set on completion)

Player                                 -- global, persists across seasons
  id, display_name, slug, geoguessr_username, geoguessr_user_id (nullable)
  discord_user_id (nullable), country_code (nullable), avatar_url
  created_at

SeasonEntry                            -- player registered in a season
  season_id, player_id, joined_at, status: active | withdrawn | disqualified
  UNIQUE(season_id, player_id)

Challenge
  id, season_id, index (1..N), title, map_name
  geoguessr_challenge_url, geoguessr_challenge_token
  release_at, deadline_at
  is_finale (bool)
  status: scheduled | open | closed | finalized
  rounds_count (copied from settings at creation)

RoundScore
  id, challenge_id, player_id, round_number (1..rounds_count)
  score (0..5000), distance_m (nullable), time_s (nullable)
  UNIQUE(challenge_id, player_id, round_number)

ChallengeParticipation                 -- per-player per-challenge flags
  challenge_id, player_id, dq (bool), dq_reason, notes

ComputedChallengeResult                -- cache, rebuilt by the engine
  challenge_id, player_id, raw_total, rounds_played, rank, tied (bool)
  placement_points, bonus_5k, bonus_sniper, bonus_consistency, league_points

ComputedStanding                       -- cache, rebuilt by the engine
  season_id, player_id, rank, tied, total_points, raw_counted, wins,
  dropped_challenge_ids[], + stat columns (§7.2)

AdminUser
  discord_user_id, role: owner | admin, added_by, added_at

AuditLog
  id, actor_id, action, entity, entity_id, before_json, after_json, at
```

Store fractional points (tie splits) as `NUMERIC(8,4)`, or compute them on the fly from exact rationals. Display with 2 decimals, trimming trailing zeros (26.5, 18.33).

### 5.2 `settings_json` (per season)
```json
{
  "roundsPerChallenge": 10,
  "maxPointsPerRound": 5000,
  "dropLowest": 2,
  "finaleMultiplier": 2,
  "finaleDroppable": true,
  "consistencyThreshold": 3500,
  "placementTable": [30, 23, 18, 14, 11, 9, 7, 5, 4, 3, 2, 2, 2, 2, 2],
  "participationPoints": 1,
  "bonuses": {
    "fiveK":       { "enabled": true, "pointsEach": 1, "maxPerChallenge": 2 },
    "sniper":      { "enabled": true, "points": 1 },
    "consistency": { "enabled": true, "points": 1 }
  },
  "tiebreakers": ["totalPoints", "rawCounted", "wins"]
}
```
`placementTable[i]` = points for position i+1. Positions beyond the table get `participationPoints`.

---

## 6. Scoring Engine

A pure module (`lib/scoring/`) with no DB or IO. Input: season settings + challenges + round scores + DQ flags. Output: challenge results + standings. It is called after every admin write and the results are written to the `Computed*` cache tables in one transaction.

### 6.1 Functions
```ts
computeChallenge(settings, challenge, scoresByPlayer, dqSet): ChallengeResult[]
computeStandings(settings, challenges, challengeResults, roster): Standing[]
placementPoints(settings, position, isFinale): number
tieSplit(settings, positions: number[], isFinale): number   // powers the calculator
```

### 6.2 Algorithm: `computeChallenge`
1. For each player: `roundsPlayed` = rows present, `rawTotal` = Σ scores (missing = 0). Exclude DQ'd players and players with 0 rounds (DNF).
2. Sort by `rawTotal` desc. Group equal totals. A group starting at position p with size k occupies positions p…p+k-1. Each member gets mean(placementPoints(p..p+k-1)) × (finale ? multiplier : 1).
3. **5K:** min(count(score == maxPointsPerRound), max).
4. **Sniper:** for each round r, avg_r = mean score among non-DQ players who have a row for r. Hardest = argmin avg_r, lowest round number on ties. Winners = players with max score on that round → points / count.
5. **Consistency:** roundsPlayed == roundsPerChallenge AND every score ≥ threshold.
6. `leaguePoints` = placement + bonuses. Ranked only when challenge status ≥ `closed`. Before the deadline, the challenge shows as "in progress" and isn't counted in standings (configurable: show "live provisional" to admins only).

### 6.3 Algorithm: `computeStandings`
1. For each roster player, build the list of league points over all **closed/finalized** challenges (missing = 0).
2. Drop the `dropLowest` lowest using the tie-break in §4.7. If the finale isn't droppable, exclude it from drop candidates.
3. Total = Σ counted. rawCounted = Σ raw of counted challenges. wins = count(rank == 1).
4. Sort by the configured tiebreakers. Assign shared ranks for full ties.

### 6.4 Required unit tests (minimum)
- Placement table lookup including 11–15 → 2 and 16+ → 1. Finale doubling.
- 2-way tie at 1st → 26.5 each. 3-way tie at 2nd → 18.333 each, next player is 5th.
- Partial play ranks on its total. 0 rounds → DNF, 0 points, not ranked.
- 5K cap at 2 (three 5Ks → +2).
- Sniper: lowest-average round chosen. Equal averages → earlier round. Tied top score → split (0.5, 0.333).
- Consistency fails on a missed round or a single 3,499.
- Finale bonuses not doubled.
- Drops: 2 DNFs dropped first. Equal-point drop tie-break. With 2 or fewer challenges closed, nothing is dropped.
- Standings tiebreakers TB1 then TB2 then shared rank.
- Changing season settings recomputes correctly. Other seasons are untouched.

---

## 7. Leaderboard

### 7.1 Default view
Columns: **Rank** (with ▲▼ movement since the previous closed challenge) · **Player** (avatar, name, link) · **League Points** · **Raw Points (counted)** · **Wins** · **Challenges Played** (e.g. 9/14).

### 7.2 Detailed stats toggle
A "Show detailed stats" switch reveals extra columns. The choice is remembered in localStorage.
| Stat | Definition |
|---|---|
| Points before drops | Total league points including dropped |
| Dropped | Points dropped (hover: which challenges) |
| Podiums | Top-3 finishes |
| Top 10s | |
| Avg placement | Mean rank over played challenges |
| Best finish | Best rank (and which challenge) |
| Avg raw score | Mean challenge raw total over played challenges |
| Best raw score | Highest single challenge raw total |
| Avg round score | Mean of all played rounds |
| 5K rounds | Total perfect rounds (uncapped count) |
| 5K bonus pts | Bonus points actually awarded |
| Sniper pts | |
| Consistency bonuses | |
| Total bonus pts | |
| DNFs | |
| Finale result | Rank and points in the finale |

### 7.3 Sorting and filtering
- Every column is sortable asc/desc. Default sort = official rank.
- Quick-sort presets: *Official*, *Raw points*, *Wins*, *Avg placement*, *Bonus points*, *5Ks*, *Most consistent*.
- Search by player name. Filter: "played ≥ N challenges".
- When sorted by anything other than official rank, the **official rank column is still shown** so it's clear this isn't the standings.

### 7.4 Matrix view (tab on the leaderboard)
A grid of players × challenges. Each cell shows league points (hover: rank, raw score, bonuses). Dropped cells are greyed or struck through, DNFs are marked "–", and the finale column is highlighted. Cells are heat-colored by placement.

### 7.5 Season selector
Switching seasons reloads the leaderboard, matrix and links for that season. The URL reflects it: `/leaderboard?season=1&sort=wins&detailed=1`.

---

## 8. Admin Area

### 8.1 Auth and roles
- Sign in with Discord. Only Discord IDs in `AdminUser` can access `/admin`. Everyone else gets 403.
- **Owner:** everything, including managing admins and deleting seasons.
- **Admin:** manage challenges, players and scores.
- Every write goes through server-side authorization checks (never only UI hiding) and is recorded in `AuditLog`.

### 8.2 Season management
- Create a season, optionally **cloning settings, rules, FAQ and roster** from a previous season.
- Edit settings (§5.2) with validation. Editing settings of a completed season requires a confirmation and triggers a recompute.
- Edit Rules/FAQ markdown with a live preview.
- Status transitions: draft → signups_open → active → completed → archived. Completing a season freezes standings and sets the champion.
- Mark which season is "current" (shown on the home page).

### 8.3 Challenge management
- Create, edit and delete challenges: index, title, map, GeoGuessr URL, release/deadline times (season timezone), finale flag.
- **Bulk-generate a schedule:** "14 daily challenges starting Nov 27", each opening 12:00 AM ET and closing 11:59:59 PM ET the same day, last one marked finale. Deadlines stay editable per challenge.
- Close and finalize a challenge. Finalized challenges are locked: edits need an explicit "unlock" and are audit-logged.
- DQ a player for a challenge, with a reason.

### 8.4 Player management
- Add or edit players. Merge duplicates. Link a GeoGuessr username/ID and Discord ID.
- Add or remove players from a season roster. Import a roster by pasting a CSV export of the Google Form.
- *(Optional v2)* Native signup form on `/join` that creates a pending SeasonEntry for admin approval, replacing the Google Form.

### 8.5 Score entry (core)
Three ways to enter scores, all writing `RoundScore` rows:
1. **Grid editor:** pick a challenge to get a spreadsheet-like grid (players × rounds 1–10). Values are validated 0–5000, with a live row total, a live preview of placements and bonuses, and Save.
2. **Bulk paste/CSV:** columns `player, r1, …, r10` (or `player, round, score, distance`). Shows a preview diff with matched and unmatched players before committing.
3. *(Optional)* **GeoGuessr import:** fetch results for a challenge token from GeoGuessr's challenge results endpoint using an admin-supplied session cookie, map usernames to players, then show the same preview diff. This is an unofficial API and may break, so it must never be the only option.

Every save runs the scoring engine and refreshes caches. The UI shows "Standings updated."

### 8.6 Audit log
A filterable list of who changed what and when, with before/after values. Revert a single score change.

---

## 9. Player Detail Page (`/players/[slug]`)

**Season tab** (season selector, defaults to current):
- Header: name, avatar, country, current rank and points, record (wins / podiums / played).
- Stat cards: the §7.2 stats for this season.
- **Challenge breakdown table:** challenge #, date, map, rank, raw score, placement pts, 5K / sniper / consistency, league pts, and a dropped badge. Expand a row to see the **10 round scores** (perfect rounds and the sniper round highlighted, below-3,500 rounds marked).
- Charts: rank progression after each challenge, raw score per challenge vs the league average.

**Career tab** (across all seasons):
- Seasons played, titles, best season finish, total wins/podiums, all-time avg round score, total 5Ks, career best raw score.
- Per-season summary rows linking to that season's view.

---

## 10. Challenge Page (`/challenges/[id]`)

- Header: title, map, dates, status, link to play (hidden before release), finale badge.
- **While open:** list of players who have submitted (scores hidden until the deadline, to limit spoilers. Configurable per season).
- **After close:** full results table (rank, player, raw, placement pts, bonuses, total). Per-round averages bar chart with the sniper round marked, sniper winner(s), 5K list, consistency list.

---

## 11. Multi-Season Features

- Season selector everywhere season-scoped. Shareable URLs with `?season=`.
- `/seasons` archive with champion, podium, number of players and challenges, and dates.
- `/hall-of-fame`: champions by season, most titles, most challenge wins all-time, highest single-challenge raw score, most 5Ks, longest podium streak, and similar records.
- Players are global, so career stats aggregate automatically.
- Rules, settings, FAQ and prizes are versioned per season. Old seasons always render with their own rules.
- "Clone previous season" makes starting Season N+1 a few clicks.

---

## 12. Non-Functional Requirements

- **Mobile-first:** most players check on their phones. The leaderboard scrolls horizontally inside its own container and the Player column stays sticky.
- **Dark mode** (GeoGuessr's audience expects it) plus light mode.
- **Performance:** public pages render from cached computed tables. Leaderboard TTFB under 500 ms.
- **Timezones:** all times are stored in UTC and displayed in the viewer's local time, with the season timezone noted ("Deadline: Dec 1, 11:59 PM ET").
- **Accessibility:** semantic tables, keyboard-sortable headers, sufficient contrast.
- **SEO/sharing:** OpenGraph cards for leaderboard and player pages.
- **Backups:** daily DB backups. Admin "Export season as CSV/JSON".
- **Security:** admin endpoints authorized server-side, CSRF protection via the framework, rate-limited auth, no secrets in the client.

---

## 13. Open Questions / Rule Inconsistencies to Confirm

These conflict between the two rule sources or aren't specified. The spec's chosen default is shown in **bold**. All are configurable.

1. **Participation threshold.** The Rules tab says "every place from 10th down earns the 1-point participation award", but the Scoring table gives 10th = 3 and 11th–15th = 2. → **Use the Scoring table.**
2. **Finale points.** The Rules tab says "1st = 50, 2nd = 36". The Scoring table and the ×2 multiplier give 60 / 46. → **Use ×2 (60 / 46 …).**
3. ~~Challenge deadline~~ **Decided:** 24 hours, closing at 11:59:59 PM Eastern on the challenge's date.
4. ~~Sniper "closest guess"~~ **Decided:** highest score on the round with the lowest average of the 10 rounds. Distance is not used.
5. **Sniper average population.** Does a partial player's unplayed round count as a 0 in the average? → **No, average only players who played that round.**
6. **Can the finale be dropped?** → **Yes (`finaleDroppable: true`)**, as the rules are written.
7. **Tiebreaker 2.** Wins across all challenges, or counted only? Does a shared 1st count? → **All challenges. Shared 1st counts.**
8. **Late joiners.** Challenges before signup count as DNF (and likely get dropped). → **Yes.**
9. ~~Season timezone~~ **Decided:** America/New_York.
10. **Prizes.** TBD.

---

## 14. Delivery Plan

The season is already running (started Nov 27), so ship in slices:

**Milestone 1, "Usable now" (highest priority)**
- Static Rules, Scoring (with the Tie Split Calculator), FAQ, Join and Schedule pages.
- DB schema, seed Season 1 and its 14 challenges.
- Scoring engine with all §6.4 tests passing.
- Admin login, grid score editor and bulk paste.
- Leaderboard (default columns plus sorting).

**Milestone 2**
- Detailed stats toggle, matrix view, challenge pages, player season pages and charts.
- Audit log, finalize/lock, DQ.

**Milestone 3**
- Multi-season polish: season clone, archive, career tab, hall of fame.
- Optional GeoGuessr import, native signup, OG images.

### Acceptance criteria (v1)
- An admin can enter all 10 round scores for every player on a challenge, and standings update immediately and correctly per §4.
- Hand-calculated results for a sample challenge (ties, partial play, DNF, 5Ks, sniper tie, consistency) match the site exactly.
- The leaderboard sorts by every column. The detailed toggle works. Clicking a player opens their page with a correct round-level breakdown.
- A second season can be created with different settings without altering Season 1's standings.
- Non-admins cannot reach or call any admin endpoint.
