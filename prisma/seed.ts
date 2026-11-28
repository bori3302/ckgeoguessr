/**
 * Seeds Season 1 (14 daily challenges, Nov 27 – Dec 10 2026, finale = #14).
 * Safe to re-run: skips anything that already exists.
 *
 *   npm run db:seed            # real season skeleton only
 *   SEED_DEMO=1 npm run db:seed  # also adds fake players + scores (local testing only!)
 */
import { PrismaClient } from "@prisma/client";
import { DEFAULT_SETTINGS } from "../src/lib/scoring/settings";
import { DEFAULT_FAQ_MD, DEFAULT_RULES_MD } from "../src/lib/content/defaults";
import { addDays, challengeWindow } from "../src/lib/time";

const prisma = new PrismaClient();

async function main() {
  const start = "2026-11-27";
  const count = 14;

  let season = await prisma.season.findUnique({ where: { number: 1 } });
  if (!season) {
    season = await prisma.season.create({
      data: {
        number: 1,
        name: "Season 1",
        slug: "season-1",
        status: "active",
        isCurrent: true,
        startDate: start,
        endDate: addDays(start, count - 1),
        timezone: "America/New_York",
        discordUrl: "https://discord.gg/8DVyPy87BT",
        signupFormUrl: null,
        prizesText: "Hmmmm... I'll think about it",
        rulesMarkdown: DEFAULT_RULES_MD,
        faqMarkdown: DEFAULT_FAQ_MD,
        settingsJson: JSON.stringify(DEFAULT_SETTINGS),
      },
    });
    console.log("Created Season 1");
  }

  for (let i = 1; i <= count; i++) {
    const date = addDays(start, i - 1);
    const exists = await prisma.challenge.findUnique({ where: { seasonId_index: { seasonId: season.id, index: i } } });
    if (exists) continue;
    const { releaseAt, deadlineAt } = challengeWindow(date);
    await prisma.challenge.create({
      data: {
        seasonId: season.id,
        index: i,
        title: i === count ? "League Finale" : `Challenge ${i}`,
        date,
        releaseAt,
        deadlineAt,
        isFinale: i === count,
        roundsCount: DEFAULT_SETTINGS.roundsPerChallenge,
      },
    });
  }
  console.log(`Season 1 has ${count} challenges`);

  if (process.env.SEED_DEMO === "1") await seedDemo(season.id);
}

/** Deterministic fake data so the UI can be exercised locally. */
async function seedDemo(seasonId: number) {
  const names = ["Atlas", "Borealis", "Cartographer", "Dunes", "Equator", "Fjord", "Glacier", "Horizon", "Isthmus", "Jungle", "Kestrel", "Lagoon"];
  let seed = 42;
  const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  const players = [];
  for (const n of names) {
    const slug = n.toLowerCase();
    const p = (await prisma.player.findUnique({ where: { slug } })) ?? (await prisma.player.create({ data: { displayName: n, slug, geoguessrUsername: n } }));
    await prisma.seasonEntry.upsert({ where: { seasonId_playerId: { seasonId, playerId: p.id } }, create: { seasonId, playerId: p.id }, update: {} });
    players.push(p);
  }
  const challenges = await prisma.challenge.findMany({ where: { seasonId, releaseAt: { lte: new Date() } } });
  for (const c of challenges) {
    for (const [k, p] of players.entries()) {
      if (rand() < 0.12) continue; // DNF
      const skill = 0.55 + (k / players.length) * 0.35;
      const rounds = rand() < 0.08 ? 6 : c.roundsCount;
      for (let r = 1; r <= rounds; r++) {
        const v = rand();
        const score = v > 0.97 ? 5000 : Math.max(0, Math.min(4999, Math.round(5000 * (skill * (0.6 + 0.5 * rand())) - (r % 4 === 0 ? 1200 : 0))));
        await prisma.roundScore.upsert({
          where: { challengeId_playerId_roundNumber: { challengeId: c.id, playerId: p.id, roundNumber: r } },
          create: { challengeId: c.id, playerId: p.id, roundNumber: r, score },
          update: {},
        });
      }
    }
  }
  console.log(`Demo data: ${players.length} players, ${challenges.length} released challenges`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
