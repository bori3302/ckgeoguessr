import type { Player } from "@prisma/client";
import { Field } from "../../_components/fields";

export function PlayerFields({ player }: { player?: Player }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Display name" name="displayName" required defaultValue={player?.displayName} />
      <Field label="Slug" name="slug" defaultValue={player?.slug} placeholder="auto from name" hint="Used in /players/<slug>. Must be unique." />
      <Field label="GeoGuessr username" name="geoguessrUsername" defaultValue={player?.geoguessrUsername} />
      <Field label="GeoGuessr user ID" name="geoguessrUserId" defaultValue={player?.geoguessrUserId} />
      <Field label="Discord user ID" name="discordUserId" defaultValue={player?.discordUserId} hint="Numeric ID (Developer Mode → Copy User ID)." />
      <Field label="Country code" name="countryCode" defaultValue={player?.countryCode} placeholder="US" hint="2 letters, ISO 3166." />
      <Field className="sm:col-span-2" label="Avatar URL" name="avatarUrl" type="url" defaultValue={player?.avatarUrl} />
    </div>
  );
}
