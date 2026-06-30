import { BottomSheet } from "@/components/BottomSheet";
import { useCreateAssignment } from "@/features/assignments/hooks";
import type { MemberRead } from "@/features/events/types";
import { servedLabel } from "@/features/leader/assign/utils";

interface MemberPickerSheetProps {
  open: boolean;
  onClose: () => void;
  teamId: string;
  eventId: string;
  roleId: string;
  roleName: string;
  members: MemberRead[];
}

/** Выбор участника для конкретной функции. */
export function MemberPickerSheet({
  open,
  onClose,
  teamId,
  eventId,
  roleId,
  roleName,
  members,
}: MemberPickerSheetProps) {
  const createMutation = useCreateAssignment();

  const handlePick = (membershipId: string) => {
    createMutation.mutate(
      {
        teamId,
        eventId,
        payload: { membership_id: membershipId, team_role_ids: [roleId] },
      },
      { onSuccess: onClose },
    );
  };

  return (
    <BottomSheet open={open} onClose={onClose} title={`${roleName}: выбрать участника`}>
      <p className="mb-4 text-[13px] text-muted">
        Не заняты · кто давно не служил — выше
      </p>

      {members.length === 0 ? (
        <p className="text-[14px] text-muted">Нет доступных участников для этой функции.</p>
      ) : (
        <ul className="space-y-2">
          {members.map((m) => (
            <li key={m.membership_id}>
              <button
                type="button"
                disabled={createMutation.isPending}
                onClick={() => handlePick(m.membership_id)}
                className="flex w-full min-h-11 items-center gap-3 rounded-3xl bg-paper p-3 text-left transition hover:bg-emberSoft active:scale-[0.98] disabled:opacity-50"
              >
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-card font-display text-sm text-inkSoft">
                  {m.display_name.charAt(0)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-ink">{m.display_name}</p>
                  <p className="truncate text-[12px] text-muted">{servedLabel(m.last_served_at)}</p>
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}
    </BottomSheet>
  );
}
