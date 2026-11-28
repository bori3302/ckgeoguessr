# CK GeoGuessr League

The website for the CK GeoGuessr challenge-link league. It has public pages (leaderboard, schedule, rules, scoring, FAQ, player and challenge pages, season archive, hall of fame) and an admin area for running seasons and entering scores. The full product spec is in [`SPEC.md`](./SPEC.md).

Built with Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4, Prisma 6 (SQLite locally, Postgres in production) and a pure, unit-tested scoring engine in `src/lib/scoring/`.

## Setup

```bash
npm install
cp .env.example .env        # then edit the values, see below
npx prisma db push          # creates prisma/dev.db from prisma/schema.prisma
npm run db:seed             # Season 1 with its 14 challenges (Nov 27 – Dec 10, #14 is the finale)
npm run dev                 # http://localhost:3000
```

To get fake players and scores for trying things out locally:

```bash
SEED_DEMO=1 npm run db:seed     # PowerShell: $env:SEED_DEMO=1; npm run db:seed
```

Other scripts: `npm test` (scoring engine tests), `npm run typecheck`, `npm run lint`, `npm run db:studio` (browse the database).

## Environment variables

| Variable | Required | Description |
|---|---|---|
| `DATABASE_URL` | yes | `file:./dev.db` for SQLite, or a Postgres connection string in production. |
| `SESSION_SECRET` | yes | Signs the admin session cookie. Use 32 or more random characters, for example `openssl rand -base64 48`. |
| `ADMIN_PASSWORD` | no | Turns on the owner password login at `/admin/login`. Leave it blank to turn that login off. |
| `DISCORD_CLIENT_ID` | no | Discord OAuth application ID. The "Sign in with Discord" button only appears when this is set. |
| `DISCORD_CLIENT_SECRET` | with Discord | Discord OAuth client secret. |
| `SITE_URL` | with Discord | Public base URL with no trailing slash, e.g. `https://league.example.com`. Used to build the OAuth redirect URI. |
| `OWNER_DISCORD_IDS` | no | Comma-separated Discord user IDs that are always owners. They can't be removed from the Admins page. |

## Discord sign-in

1. Go to <https://discord.com/developers/applications> and choose **New Application**.
2. Open **OAuth2**. Copy the **Client ID** into `DISCORD_CLIENT_ID` and reset or copy the **Client Secret** into `DISCORD_CLIENT_SECRET`.
3. Under **Redirects**, add `<SITE_URL>/api/auth/discord/callback`:
   - local: `http://localhost:3000/api/auth/discord/callback`
   - production: `https://your-domain/api/auth/discord/callback`

   The value must match `SITE_URL` exactly.
4. Restart the server. `/admin/login` now shows **Sign in with Discord**. The app only asks for the `identify` scope, which gives it your user ID and name.

A Discord user can sign in only if they are an admin (see below). Anyone else is sent back to the login page with a "not an admin" message.

## Granting admin access

There are two roles. **Owners** can do everything, including managing admins and deleting seasons. **Admins** can manage challenges, players, seasons and scores. Access is checked on the server for every admin page and every write, and every write is recorded in the audit log (`/admin/audit`).

There are three ways to grant access:

1. **`ADMIN_PASSWORD` (bootstrap).** Set a password and sign in at `/admin/login` as "Owner". Use this to get in before Discord is configured. Once real owners are set up, clear the variable to turn this login off.
2. **`OWNER_DISCORD_IDS`.** Discord user IDs listed here are always owners.
3. **Admins page (`/admin/admins`, owners only).** Add a Discord user ID with the role admin or owner, change roles, or remove people. A removed admin's session stops working on their next request. You can't remove or demote yourself if you are the last owner.

To find a Discord user ID, turn on Discord → Settings → Advanced → **Developer Mode**, then right-click the user and choose **Copy User ID**.

## Admin area overview

- **Dashboard** shows the current season, today's challenge, and closed challenges that still need scores.
- **Scores** has the grid editor and bulk paste.
- **Challenges** lets you create and edit challenges, bulk-generate a daily schedule, finalize or unlock, DQ a player for one challenge, and delete challenges. A challenge opens at 12:00 AM ET and closes at 11:59:59 PM ET on its date. You can override the deadline for a single challenge.
- **Players** lets you create, edit and search players, manage season rosters, import a roster from a paste or a Google Form CSV (you see a preview first), and merge duplicate players.
- **Seasons** lets you create a season (optionally cloning settings, rules, FAQ and roster from an earlier one) and edit its details, league settings, and the Rules and FAQ markdown (with a live preview). It also handles status changes (draft → signups open → active → completed → archived) and setting the current season. Completing a season sets the champion. Only owners can delete a season.
- **Audit log** lists every change with a before/after diff, and lets you revert a single round-score change.

## Production: Postgres and Vercel

SQLite works for local development but not on Vercel, so use a managed Postgres database such as Neon or Supabase.

1. In `prisma/schema.prisma`, change the datasource provider:
   ```prisma
   datasource db {
     provider = "postgresql"
     url      = env("DATABASE_URL")
   }
   ```
2. Set `DATABASE_URL` to the Postgres connection string. If you use a pooled URL, add `?pgbouncer=true&connection_limit=1`, or use the provider's direct URL for schema pushes.
3. Create the tables and seed Season 1:
   ```bash
   npx prisma db push
   npm run db:seed          # do NOT set SEED_DEMO in production
   ```
4. Deploy to Vercel:
   - Import the Git repository in Vercel (the framework is detected as Next.js).
   - Add the environment variables from the table above. Set `SITE_URL` to the production URL and use a strong `SESSION_SECRET`.
   - Set the build command to `prisma generate && next build`, so the Prisma client is generated on every build.
   - Add the production redirect URI to the Discord application (see above).
5. Sign in with Discord (through `OWNER_DISCORD_IDS`) or the bootstrap password, add the other admins, and then clear `ADMIN_PASSWORD`.

Back up the database daily. Neon and Supabase both offer automated backups.

## Resetting demo data

If you seeded the local database with `SEED_DEMO=1` and want a clean database with only the real Season 1:

```bash
rm prisma/dev.db            # PowerShell: Remove-Item prisma/dev.db
npx prisma db push
npm run db:seed             # without SEED_DEMO
```

This deletes everything in the local database, including admins and the audit log.

## Project layout

```
prisma/schema.prisma        data model (Season, Player, SeasonEntry, Challenge, RoundScore, ...)
prisma/seed.ts              Season 1 seed (+ optional demo data)
src/lib/scoring/            pure scoring engine + settings (unit tested)
src/lib/league.ts           loads a season and runs the engine
src/lib/auth.ts             session cookie, admin checks
src/lib/admin/              admin server actions and helpers
src/app/                    public pages
src/app/admin/              admin area (login + protected pages)
src/app/api/auth/discord/   Discord OAuth routes
```
