import type { Challenge } from "@prisma/client";
import { challengeWindow } from "@/lib/time";
import { toLocalInput } from "@/lib/admin/time-format";
import { CheckField, Field } from "../../_components/fields";

/** Inputs for creating / editing a challenge. Overrides are only prefilled when they differ from the default window. */
export function ChallengeFields({
  challenge,
  defaults,
}: {
  challenge?: Challenge;
  defaults: { index: number; date: string; roundsCount: number; title?: string };
}) {
  const date = challenge?.date ?? defaults.date;
  const win = challengeWindow(date);
  const releaseOverride =
    challenge && challenge.releaseAt.getTime() !== win.releaseAt.getTime() ? toLocalInput(challenge.releaseAt) : "";
  const deadlineOverride =
    challenge && challenge.deadlineAt.getTime() !== win.deadlineAt.getTime() ? toLocalInput(challenge.deadlineAt) : "";
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Number (index)" name="index" type="number" min={1} required defaultValue={challenge?.index ?? defaults.index} />
      <Field label="Title" name="title" required defaultValue={challenge?.title ?? defaults.title ?? `Challenge #${defaults.index}`} />
      <Field label="Map" name="mapName" defaultValue={challenge?.mapName} placeholder="A Community World" />
      <Field label="Rounds" name="roundsCount" type="number" min={1} max={50} required defaultValue={challenge?.roundsCount ?? defaults.roundsCount} />
      <Field
        className="sm:col-span-2"
        label="GeoGuessr challenge URL"
        name="url"
        type="url"
        defaultValue={challenge?.url}
        placeholder="https://www.geoguessr.com/challenge/…"
        hint="Shown publicly only once the challenge is released."
      />
      <Field label="Challenge token" name="token" defaultValue={challenge?.token} hint="Leave blank to take it from the URL." />
      <Field
        label="Date (ET)"
        name="date"
        type="date"
        required
        defaultValue={date}
        hint="Opens 12:00 AM and closes 11:59:59 PM Eastern on this date."
      />
      <Field
        label="Release override (ET, optional)"
        name="releaseOverride"
        type="datetime-local"
        step={1}
        defaultValue={releaseOverride}
        hint="Leave blank for 12:00 AM ET on the date."
      />
      <Field
        label="Deadline override (ET, optional)"
        name="deadlineOverride"
        type="datetime-local"
        step={1}
        defaultValue={deadlineOverride}
        hint="Leave blank for 11:59:59 PM ET on the date."
      />
      <div className="sm:col-span-2">
        <CheckField
          name="isFinale"
          label="Finale"
          defaultChecked={challenge?.isFinale}
          hint="Placement points are multiplied by the season's finale multiplier."
        />
      </div>
    </div>
  );
}
