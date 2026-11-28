import { btn, input } from "@/components/ui";
import { removeFromRoster, setEntryStatus } from "@/lib/admin/player-actions";
import { ActionForm, SubmitButton } from "../../_components/action-form";

export const ENTRY_STATUSES = ["active", "withdrawn", "disqualified"] as const;

/** Inline roster controls: change entry status, remove from roster. */
export function RosterRowActions({
  seasonId,
  playerId,
  status,
  playerName,
  seasonName,
}: {
  seasonId: number;
  playerId: number;
  status: string;
  playerName: string;
  seasonName: string;
}) {
  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      <ActionForm action={setEntryStatus} className="flex items-center gap-1">
        <input type="hidden" name="seasonId" value={seasonId} />
        <input type="hidden" name="playerId" value={playerId} />
        <label className="sr-only" htmlFor={`st-${seasonId}-${playerId}`}>
          Roster status for {playerName}
        </label>
        <select id={`st-${seasonId}-${playerId}`} name="status" defaultValue={status} className={`${input} !w-auto !py-1`}>
          {ENTRY_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <SubmitButton className={`${btn.secondary} !px-2 !py-1`} pendingText="…">
          Set
        </SubmitButton>
      </ActionForm>
      <ActionForm action={removeFromRoster} confirm={`Remove ${playerName} from the ${seasonName} roster?`}>
        <input type="hidden" name="seasonId" value={seasonId} />
        <input type="hidden" name="playerId" value={playerId} />
        <SubmitButton className={`${btn.secondary} !px-2 !py-1 text-danger`} pendingText="…">
          Remove
        </SubmitButton>
      </ActionForm>
    </div>
  );
}
