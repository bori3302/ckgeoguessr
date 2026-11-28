import type { Season } from "@prisma/client";
import { input } from "@/components/ui";
import { Field } from "../../_components/fields";

/** Shared inputs for creating and editing a season's details. */
export function SeasonDetailsFields({ season, defaults }: { season?: Season; defaults?: Partial<Season> }) {
  const v = season ?? defaults ?? {};
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Season number" name="number" type="number" min={1} required defaultValue={v.number} />
      <Field label="Name" name="name" required defaultValue={v.name} placeholder="Season 2" />
      <Field label="Slug" name="slug" defaultValue={v.slug} placeholder="auto from name" hint="URL-safe id. Leave blank to generate." />
      <div className="hidden sm:block" />
      <Field label="Start date (ET)" name="startDate" type="date" required defaultValue={v.startDate} />
      <Field label="End date (ET)" name="endDate" type="date" required defaultValue={v.endDate} />
      <Field label="Discord invite URL" name="discordUrl" type="url" defaultValue={v.discordUrl} />
      <Field label="Signup form URL" name="signupFormUrl" type="url" defaultValue={v.signupFormUrl} />
      <label className="block text-sm sm:col-span-2">
        <span className="mb-1 block font-medium">Prizes</span>
        <textarea className={input} name="prizesText" rows={2} defaultValue={v.prizesText ?? ""} />
      </label>
    </div>
  );
}
