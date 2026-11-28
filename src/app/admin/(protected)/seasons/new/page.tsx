import { prisma } from "@/lib/db";
import { btn, Card, PageHeader } from "@/components/ui";
import { createSeason } from "@/lib/admin/season-actions";
import { SEASON_STATUSES, STATUS_LABEL } from "@/lib/admin/season-status";
import { addDays, todayInTz } from "@/lib/time";
import { DEFAULT_DISCORD_URL } from "@/lib/constants";
import { ActionForm, SubmitButton } from "../../../_components/action-form";
import { CheckField, SelectField } from "../../../_components/fields";
import { SeasonDetailsFields } from "../season-details-fields";

export const dynamic = "force-dynamic";
export const metadata = { title: "New season" };

export default async function NewSeasonPage() {
  const seasons = await prisma.season.findMany({ orderBy: { number: "desc" }, include: { _count: { select: { entries: true } } } });
  const nextNumber = (seasons[0]?.number ?? 0) + 1;
  const start = todayInTz();
  return (
    <div className="max-w-3xl">
      <PageHeader title="New season" subtitle="Starts as a draft unless you pick another status." />
      <ActionForm action={createSeason} className="space-y-6">
        <Card title="Details">
          <SeasonDetailsFields
            defaults={{
              number: nextNumber,
              name: `Season ${nextNumber}`,
              startDate: start,
              endDate: addDays(start, 13),
              discordUrl: seasons[0]?.discordUrl ?? DEFAULT_DISCORD_URL,
            }}
          />
          <SelectField
            className="mt-4 max-w-xs"
            label="Status"
            name="status"
            defaultValue="draft"
            options={SEASON_STATUSES.map((s) => ({ value: s, label: STATUS_LABEL[s] }))}
          />
        </Card>
        <Card title="Clone from an existing season (optional)">
          <SelectField
            label="Source season"
            name="cloneFrom"
            defaultValue={seasons[0]?.id ?? ""}
            options={[
              { value: "", label: "None (use defaults)" },
              ...seasons.map((s) => ({ value: s.id, label: `#${s.number} ${s.name} (${s._count.entries} players)` })),
            ]}
          />
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <CheckField name="cloneSettings" label="League settings" defaultChecked hint="Scoring rules, drops, bonuses." />
            <CheckField name="cloneRules" label="Rules page" defaultChecked />
            <CheckField name="cloneFaq" label="FAQ page" defaultChecked />
            <CheckField name="cloneRoster" label="Roster" hint="Copies active players from the source season." />
          </div>
          <p className="mt-3 text-xs text-muted">Challenges are not cloned. Generate a schedule on the Challenges page afterwards.</p>
        </Card>
        <SubmitButton className={btn.primary} pendingText="Creating…">
          Create season
        </SubmitButton>
      </ActionForm>
    </div>
  );
}
