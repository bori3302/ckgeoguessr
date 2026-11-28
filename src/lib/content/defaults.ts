/** Default Rules and FAQ markdown for a new season (admins can edit per season). */

export const DEFAULT_RULES_MD = `## 1. League Overview

| | |
|---|---|
| **Format** | Challenge links (10 rounds per seed, 50,000 max points, asynchronous) |
| **Players** | Sign up through the Google Form. See the Join page for current signups |
| **Season schedule** | 14 challenges over 2 weeks. Starts November 27th, ends December 10th. See the Schedule page |
| **How do I play?** | Each day of the season a new challenge link is posted on the Schedule page and in the Discord server. Play its 10 rounds of GeoGuessr |
| **Challenge window** | Each challenge is open for 24 hours: from 12:00 AM to 11:59 PM Eastern Time on its date |
| **Prizes** | Hmmmm... I'll think about it |
| **How do I join?** | Fill out the Google Form and join the Discord server |
| **Server link** | https://discord.gg/8DVyPy87BT |

## 2. Per-Challenge Placement Scoring

**How it works.** Every 10-round challenge link gives a score out of 50,000. Once a challenge deadline passes, players are ranked from 1st place down on that challenge's leaderboard and awarded league points (see the Scoring page). Every place below 15th earns the 1-point participation award.

**Ties.** If players tie in raw score on a challenge, they split the combined points of the positions they occupy evenly.

**Did Not Finish.** A DNF (no rounds played in a challenge) earns 0 league points. If a player plays only some rounds, the remaining rounds score 0 and the player is ranked on that total.

## 3. Modifiers & Bonuses

- **5K Bonus.** Earn +1 bonus point for each perfect 5,000-point round, up to a maximum of +2 bonus points per challenge.
- **Sniper Bonus.** On the single hardest round of the 10 (the round with the lowest average score across all players), whoever has the highest score on that round earns +1 bonus point. If players tie, the point is split evenly between them.
- **Consistency Bonus.** Any player who scores 3,500+ points on all 10 rounds earns +1 bonus point.
- **Drop Challenges.** The league points from each player's 2 lowest-scoring challenges (including 0-point missed challenges) are automatically dropped from their season total.
- **League Finale.** The final challenge of the season awards Double Placement Points (1st = 60 pts, 2nd = 46 pts, etc.) and will be the hardest map. Bonus points are not doubled.

## 4. Standings, Tiebreakers & Edge Cases

| | |
|---|---|
| **Primary ranking** | Total league points (after dropping each player's 2 lowest challenges) |
| **Tiebreaker 1** | Cumulative raw GeoGuessr points across all counted (non-dropped) challenges |
| **Tiebreaker 2** | Most 1st-place challenge wins |
| **Sniper ties** | If players get the exact same highest score on the sniper round, the point is split |
| **Sniper round ties** | If two rounds have the exact same average score, the earlier round has priority |
| **Non-completions** | Every uncompleted round counts as 0 points. Not playing a single round counts as a DNF |

## 5. Fair Play

- **No spoilers.** Don't play a seed more than once (e.g. on an alt account to see the locations), and don't search for spoilers.
- **No external assistance.** Nothing outside the GeoGuessr game itself, including scripts or the internet.
`;

export const DEFAULT_FAQ_MD = `### When does each challenge open and close?
Each challenge opens at 12:00 AM Eastern Time on its date and closes at 11:59 PM Eastern Time the same day. You have 24 hours.

### Where do I find the link?
On the Schedule page and in the Discord server. A challenge's link appears when it opens.

### What if I miss a day?
You get 0 points for that challenge (a DNF). Your 2 lowest challenges are dropped, so one or two missed days won't ruin your season.

### What if I only play some rounds?
Unplayed rounds count as 0 and you're ranked on your total. Playing at least one round avoids a DNF and earns at least the participation point.

### How are ties handled?
Tied players split the combined placement points of the positions they occupy. Two players tied for 1st each get (30 + 23) / 2 = 26.5. Try the Tie Split Calculator on the Scoring page.

### What is the sniper round?
The round with the lowest average score among all players. The highest score on that round earns +1 bonus point (split on ties).

### Is the finale worth more?
Yes. The last challenge of the season doubles placement points (1st = 60). Bonus points are not doubled.

### When do standings update?
After each challenge closes and an admin enters the scores. Standings are recalculated instantly.

### Can I play on another account?
No. Playing a seed more than once or looking up spoilers is not allowed.
`;
