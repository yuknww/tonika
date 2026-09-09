import { useEffect, useState } from "react";

import { BottomSheet } from "@/components/BottomSheet";
import { TonikaSelect } from "@/components/TonikaSelect";
import { useCreateAssignment } from "@/features/assignments/hooks";
import type { MemberRead } from "@/features/events/types";
import {
  availableRolesForMember,
  primaryRoleId,
} from "@/features/leader/assign/utils";

interface AddMemberSheetProps {
  open: boolean;
  onClose: () => void;
  teamId: string;
  eventId: string;
  members: MemberRead[];
}

/** Ручное назначение: участник → только его доступные функции. */
export function AddMemberSheet({
  open,
  onClose,
  teamId,
  eventId,
  members,
}: AddMemberSheetProps) {
  const createMutation = useCreateAssignment();
  const [membershipId, setMembershipId] = useState("");
  const [roleIds, setRoleIds] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  const selectedMember = members.find((m) => m.membership_id === membershipId);
  const memberRoles = selectedMember ? availableRolesForMember(selectedMember) : [];

  useEffect(() => {
    if (!open) {
      setMembershipId("");
      setRoleIds([]);
      setError(null);
      return;
    }
  }, [open]);

  useEffect(() => {
    if (!open || !membershipId) {
      if (!membershipId) setRoleIds([]);
      return;
    }
    const member = members.find((m) => m.membership_id === membershipId);
    if (!member) return;
    const primary = primaryRoleId(member);
    setRoleIds(primary ? [primary] : []);
  }, [membershipId, open]);

  const toggleRole = (id: string) => {
    setRoleIds((prev) => (prev.includes(id) ? prev.filter((r) => r !== id) : [...prev, id]));
  };

  const handleSubmit = () => {
    setError(null);
    if (!membershipId) {
      setError("Выберите участника");
      return;
    }
    if (roleIds.length === 0) {
      setError("Выберите хотя бы одну функцию");
      return;
    }
    createMutation.mutate(
      { teamId, eventId, payload: { membership_id: membershipId, team_role_ids: roleIds } },
      {
        onSuccess: () => {
          onClose();
        },
        onError: (err) => setError(err.message),
      },
    );
  };

  return (
    <BottomSheet open={open} onClose={onClose} title="Добавить участника">
      <TonikaSelect
        label="Участник"
        value={membershipId}
        onChange={setMembershipId}
        placeholder="Выберите…"
        options={[
          { value: "", label: "Выберите…" },
          ...members.map((m) => ({
            value: m.membership_id,
            label: m.display_name,
          })),
        ]}
      />

      {selectedMember && memberRoles.length > 0 && (
        <fieldset className="mt-4">
          <legend className="text-[13px] font-semibold text-muted">Функции участника</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {memberRoles.map((role) => {
              const active = roleIds.includes(role.team_role_id);
              return (
                <button
                  key={role.team_role_id}
                  type="button"
                  onClick={() => toggleRole(role.team_role_id)}
                  className={`rounded-full px-3 py-1.5 text-[13px] font-semibold transition active:scale-95 ${
                    active
                      ? "bg-ember text-onAccent shadow-warm"
                      : "border border-line bg-paper text-inkSoft hover:bg-emberSoft"
                  }`}
                >
                  {role.name}
                </button>
              );
            })}
          </div>
        </fieldset>
      )}

      {selectedMember && memberRoles.length === 0 && (
        <p className="mt-3 text-[13px] text-muted">У участника нет доступных функций.</p>
      )}

      {error && <p className="mt-3 text-[13px] text-claret">{error}</p>}

      <button
        type="button"
        disabled={createMutation.isPending || members.length === 0}
        onClick={handleSubmit}
        className="mt-5 flex min-h-11 w-full items-center justify-center rounded-2xl bg-ember px-4 py-3.5 text-[15px] font-semibold text-onAccent shadow-glow transition active:scale-[0.98] disabled:opacity-60"
      >
        {createMutation.isPending ? "Назначаем…" : "Назначить"}
      </button>
    </BottomSheet>
  );
}
