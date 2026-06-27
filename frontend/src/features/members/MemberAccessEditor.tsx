import { useEffect, useState } from "react";

import { TonikaSelect } from "@/components/TonikaSelect";
import type { MemberRead } from "@/features/events/types";
import { useUpdateMemberAccess } from "@/features/members/hooks";
import { useTeamUsage } from "@/features/usage/hooks";
import {
  formatAccessLevel,
  OWNER_ASSIGNABLE_LEVELS,
} from "@/lib/accessLevel";
import { ApiError } from "@/lib/api";

interface MemberAccessEditorProps {
  teamId: string;
  membershipId: string;
  member: MemberRead;
  onSaved: (member: MemberRead) => void;
}

function needsLeaderConfirm(next: string, currentLevel: string): boolean {
  return currentLevel === "leader" || next === "leader";
}

function leaderConfirmMessage(_current: string, next: string, name: string): string {
  if (next === "leader") {
    return `Выдать ${name} права модератора? Сможет управлять служениями и участниками.`;
  }
  return `Снять с ${name} права модератора? Уровень станет «${formatAccessLevel(next)}».`;
}

/** Редактор access_level участника (только owner). */
export function MemberAccessEditor({
  teamId,
  membershipId,
  member,
  onSaved,
}: MemberAccessEditorProps) {
  const updateAccess = useUpdateMemberAccess(teamId, membershipId);
  const usageQuery = useTeamUsage(teamId);
  const [level, setLevel] = useState(member.access_level);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLevel(member.access_level);
    setError(null);
  }, [membershipId, member.access_level]);

  const moderatorCount = usageQuery.data?.moderator_count ?? 0;
  const moderatorLimit = usageQuery.data?.limits.max_moderators;
  const limitLabel =
    moderatorLimit == null ? "без лимита" : String(moderatorLimit);

  const handleSave = async (nextLevel: string) => {
    if (nextLevel === member.access_level) return;

    if (needsLeaderConfirm(member.access_level, nextLevel)) {
      const ok = window.confirm(
        leaderConfirmMessage(member.access_level, nextLevel, member.display_name),
      );
      if (!ok) {
        setLevel(member.access_level);
        return;
      }
    }

    setError(null);
    try {
      const updated = await updateAccess.mutateAsync(nextLevel);
      onSaved(updated);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Не удалось сохранить уровень");
      setLevel(member.access_level);
    }
  };

  const handleChange = (nextLevel: string) => {
    setLevel(nextLevel);
    void handleSave(nextLevel);
  };

  const currentOption = OWNER_ASSIGNABLE_LEVELS.find((o) => o.value === level);

  return (
    <div className="mt-4 space-y-4">
      <TonikaSelect
        label="Уровень доступа"
        value={level}
        onChange={handleChange}
        options={OWNER_ASSIGNABLE_LEVELS.map((o) => ({
          value: o.value,
          label: o.label,
        }))}
        disabled={updateAccess.isPending}
      />

      {currentOption && (
        <p className="text-[13px] text-muted">{currentOption.description}</p>
      )}

      {level === "leader" && (
        <p className="rounded-2xl bg-paper px-3 py-2 text-[13px] text-inkSoft">
          Модераторов: {moderatorCount} / {limitLabel}
        </p>
      )}

      {error && (
        <p className="rounded-2xl bg-claretSoft px-3 py-2 text-[13px] text-claret">
          {error}
        </p>
      )}

      {updateAccess.isPending && (
        <p className="text-[13px] text-muted">Сохраняем…</p>
      )}
    </div>
  );
}
