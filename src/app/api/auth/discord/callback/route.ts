import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { createSession, discordRole } from "@/lib/auth";
import { logAudit } from "@/lib/league";
import { rateLimit, trustedClientIp } from "@/lib/admin/rate-limit";
import { OAUTH_STATE_COOKIE, siteUrl } from "@/lib/admin/discord";

export const dynamic = "force-dynamic";

function safeEqual(a: string, b: string) {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

/** Discord OAuth callback: verify state, exchange code, look up the user, create the admin session. */
export async function GET(req: NextRequest) {
  const base = siteUrl(req);
  const done = (path: string) => {
    const res = NextResponse.redirect(`${base}${path}`);
    res.cookies.set(OAUTH_STATE_COOKIE, "", { path: "/api/auth/discord", maxAge: 0 });
    return res;
  };
  const fail = (code: string) => done(`/admin/login?error=${code}`);

  const ip = trustedClientIp(req.headers);
  if (!rateLimit(`discord:${ip}`, 20, 15 * 60 * 1000).ok) return fail("discord");

  const clientId = process.env.DISCORD_CLIENT_ID;
  const clientSecret = process.env.DISCORD_CLIENT_SECRET;
  if (!clientId || !clientSecret) return fail("config");

  const params = req.nextUrl.searchParams;
  if (params.get("error")) return fail("denied");
  const code = params.get("code");
  const state = params.get("state");
  const cookieState = req.cookies.get(OAUTH_STATE_COOKIE)?.value;
  if (!code || !state || !cookieState || !safeEqual(state, cookieState)) return fail("state");

  try {
    const tokenRes = await fetch("https://discord.com/api/oauth2/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        grant_type: "authorization_code",
        code,
        redirect_uri: `${base}/api/auth/discord/callback`,
      }),
      cache: "no-store",
    });
    if (!tokenRes.ok) return fail("discord");
    const token = (await tokenRes.json()) as { access_token?: string; token_type?: string };
    if (!token.access_token) return fail("discord");

    const userRes = await fetch("https://discord.com/api/users/@me", {
      headers: { Authorization: `Bearer ${token.access_token}` },
      cache: "no-store",
    });
    if (!userRes.ok) return fail("discord");
    const user = (await userRes.json()) as { id?: string; username?: string; global_name?: string | null };
    if (!user.id) return fail("discord");

    const role = await discordRole(user.id);
    if (!role) return fail("not_admin");

    const name = user.global_name || user.username || "Admin";
    await createSession({ sub: `discord:${user.id}`, name, role });
    await logAudit(`${name} (discord:${user.id})`, "login", "Session", null, null, { method: "discord", role });
  } catch {
    return fail("discord");
  }
  return done("/admin");
}
