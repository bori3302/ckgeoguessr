import type { LeagueSettings } from "@/lib/scoring/settings";
import { CheckField, Field } from "../../../_components/fields";

/** Inputs for every LeagueSettings field (names match src/lib/admin/settings-form.ts). */
export function SettingsFields({ s }: { s: LeagueSettings }) {
  return (
    <div className="space-y-6">
      <fieldset className="grid gap-4 sm:grid-cols-3">
        <legend className="mb-2 text-sm font-semibold">Format</legend>
        <Field
          label="Rounds per challenge"
          name="roundsPerChallenge"
          type="number"
          min={1}
          max={50}
          required
          defaultValue={s.roundsPerChallenge}
          hint="New challenges copy this. Existing ones keep their own round count."
        />
        <Field label="Max points per round" name="maxPointsPerRound" type="number" min={1} required defaultValue={s.maxPointsPerRound} />
        <Field label="Lowest challenges dropped" name="dropLowest" type="number" min={0} required defaultValue={s.dropLowest} />
        <Field
          label="Finale placement multiplier"
          name="finaleMultiplier"
          type="number"
          min={0}
          step="any"
          required
          defaultValue={s.finaleMultiplier}
        />
        <Field
          label="Consistency threshold"
          name="consistencyThreshold"
          type="number"
          min={0}
          required
          defaultValue={s.consistencyThreshold}
          hint="Minimum score on every round."
        />
        <Field
          label="Participation points"
          name="participationPoints"
          type="number"
          min={0}
          step="any"
          required
          defaultValue={s.participationPoints}
          hint="For positions beyond the table."
        />
        <Field
          className="sm:col-span-3"
          label="Placement table"
          name="placementTable"
          required
          defaultValue={s.placementTable.join(", ")}
          hint="Comma list: points for 1st, 2nd, 3rd, …"
        />
        <Field
          className="sm:col-span-3"
          label="Tiebreakers (in order)"
          name="tiebreakers"
          required
          defaultValue={s.tiebreakers.join(", ")}
          hint="Comma list of: totalPoints, rawCounted, wins"
        />
        <div className="space-y-3 sm:col-span-3">
          <CheckField name="finaleDroppable" label="Finale can be dropped" defaultChecked={s.finaleDroppable} />
          <CheckField
            name="hideScoresUntilDeadline"
            label="Hide scores on public pages until the deadline"
            defaultChecked={s.hideScoresUntilDeadline}
          />
        </div>
      </fieldset>

      <fieldset className="grid gap-4 sm:grid-cols-3">
        <legend className="mb-2 text-sm font-semibold">Bonuses (never multiplied)</legend>
        <div className="space-y-3 rounded-lg border border-line p-3">
          <CheckField name="fiveK_enabled" label="5K bonus" defaultChecked={s.bonuses.fiveK.enabled} />
          <Field label="Points per 5K round" name="fiveK_pointsEach" type="number" min={0} step="any" required defaultValue={s.bonuses.fiveK.pointsEach} />
          <Field label="Max per challenge" name="fiveK_max" type="number" min={0} step="any" required defaultValue={s.bonuses.fiveK.maxPerChallenge} />
        </div>
        <div className="space-y-3 rounded-lg border border-line p-3">
          <CheckField
            name="sniper_enabled"
            label="Sniper bonus"
            defaultChecked={s.bonuses.sniper.enabled}
            hint="Top score on the round with the lowest average (split on ties)."
          />
          <Field label="Points" name="sniper_points" type="number" min={0} step="any" required defaultValue={s.bonuses.sniper.points} />
        </div>
        <div className="space-y-3 rounded-lg border border-line p-3">
          <CheckField
            name="consistency_enabled"
            label="Consistency bonus"
            defaultChecked={s.bonuses.consistency.enabled}
            hint="All rounds played, each at or above the threshold."
          />
          <Field label="Points" name="consistency_points" type="number" min={0} step="any" required defaultValue={s.bonuses.consistency.points} />
        </div>
      </fieldset>
    </div>
  );
}
