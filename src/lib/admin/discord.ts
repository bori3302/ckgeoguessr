/** Discord OAuth helpers shared by the /api/auth/discord route handlers. */
export const OAUTH_STATE_COOKIE = "ckgg_oauth_state";

/** Public base URL (SITE_URL, else the request origin), without a trailing slash. */
export function siteUrl(req: Request): string {
  return (process.env.SITE_URL || new URL(req.url).origin).replace(/\/+$/, "");
}
