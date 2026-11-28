import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { OAUTH_STATE_COOKIE, siteUrl } from "@/lib/admin/discord";

export const dynamic = "force-dynamic";

/** Starts Discord OAuth: redirect to the authorize URL with a random state stored in an httpOnly cookie. */
export async function GET(req: Request) {
  const clientId = process.env.DISCORD_CLIENT_ID;
  const base = siteUrl(req);
  if (!clientId) return NextResponse.redirect(`${base}/admin/login?error=config`);
  const state = randomBytes(24).toString("base64url");
  const url = new URL("https://discord.com/oauth2/authorize");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "identify");
  url.searchParams.set("redirect_uri", `${base}/api/auth/discord/callback`);
  url.searchParams.set("state", state);
  const res = NextResponse.redirect(url.toString());
  res.cookies.set(OAUTH_STATE_COOKIE, state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api/auth/discord",
    maxAge: 600,
  });
  return res;
}
