/** Discord IDs that are always owners (OWNER_DISCORD_IDS, comma-separated). */
export function envOwnerIds(): string[] {
  return (process.env.OWNER_DISCORD_IDS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}
