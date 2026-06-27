import { useMemo, useState } from "react";

import { RoleChip } from "@/design/ui";
import { useTeamRoles } from "@/features/leader/hooks";
import type { MemberRead } from "@/features/events/types";
import type { MemberRoleEditItem } from "@/features/members/types";
import { useUpdateMemberRoles } from "@/features/members/hooks";
import { ApiError } from "@/lib/api";

interface MemberRolesEditorProps {
  teamId: string;
  membershipId: string;
  initialRoles: MemberRead["roles"];
  onSaved: (member: MemberRead) => void;
  onCancel?: () => void;
  /** Компактный вид для BottomSheet */
  compact?: boolean;
}

function toEditItems(roles: MemberRead["roles"]): MemberRoleEditItem[] {
  return roles.map((r) => ({
    team_role_id: r.team_role_id,
    name: r.name,
    can_substitute: r.can_substitute,
    is_available: r.is_available,
  }));
}

/** Редактор функций участника: multi-select + доступность и замена. */
export function MemberRolesEditor({
  teamId,
  membershipId,
  initialRoles,
  onSaved,
  onCancel,
  compact = false,
}: MemberRolesEditorProps) {
  const rolesQuery = useTeamRoles(teamId);
  const updateRoles = useUpdateMemberRoles(teamId, membershipId);
  const [selected, setSelected] = useState<MemberRoleEditItem[]>(() =>
    toEditItems(initialRoles),
  );
  const [error, setError] = useState<string | null>(null);

  const catalog = rolesQuery.data ?? [];
  const selectedIds = useMemo(
    () => new Set(selected.map((r) => r.team_role_id)),
    [selected],
  );

  const toggleRole = (roleId: string, name: string) => {
    setError(null);
    if (selectedIds.has(roleId)) {
      setSelected((prev) => prev.filter((r) => r.team_role_id !== roleId));
      return;
    }
    setSelected((prev) => [
      ...prev,
      {
        team_role_id: roleId,
        name,
        can_substitute: false,
        is_available: true,
      },
    ]);
  };

  const updateItem = (
    roleId: string,
    patch: Partial<Pick<MemberRoleEditItem, "can_substitute" | "is_available">>,
  ) => {
    setSelected((prev) =>
      prev.map((r) => (r.team_role_id === roleId ? { ...r, ...patch } : r)),
    );
  };

  const handleSave = async () => {
    setError(null);
    try {
      const payload = {
        roles: selected.map((item, index) => ({
          team_role_id: item.team_role_id,
          kind: index === 0 ? ("primary" as const) : ("secondary" as const),
          can_substitute: item.can_substitute,
          is_available: item.is_available,
        })),
      };
      const member = await updateRoles.mutateAsync(payload);
      onSaved(member);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Не удалось сохранить функции");
    }
  };

  if (rolesQuery.isPending) {
    return <p className="text-[14px] text-muted">Загружаем функции команды…</p>;
  }

  if (rolesQuery.isError) {
    return (
      <p className="text-[14px] text-claret">
        {rolesQuery.error?.message ?? "Не удалось загрузить функции"}
      </p>
    );
  }

  return (
    <div className={compact ? "space-y-4" : "space-y-5"}>
      <div>
        <p className="text-[13px] text-muted">
          Отметь, что умеешь делать в этой команде. Первая функция — основная.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {catalog.map((role) => {
            const active = selectedIds.has(role.id);
            return (
              <button
                key={role.id}
                type="button"
                onClick={() => toggleRole(role.id, role.name)}
                className={`min-h-11 rounded-full px-4 py-2 text-[14px] font-semibold transition active:scale-95 ${
                  active
                    ? "bg-ink text-paper shadow-warm"
                    : "border border-line bg-paper text-inkSoft hover:border-ink/20"
                }`}
              >
                {role.name}
              </button>
            );
          })}
        </div>
      </div>

      {selected.length > 0 && (
        <ul className="space-y-2">
          {selected.map((item) => (
            <li
              key={item.team_role_id}
              className="rounded-3xl border border-lineSoft bg-paper px-4 py-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <RoleChip>{item.name}</RoleChip>
                <div className="flex flex-wrap gap-3">
                  <label className="flex min-h-11 cursor-pointer items-center gap-2 text-[13px] text-inkSoft">
                    <input
                      type="checkbox"
                      checked={item.is_available}
                      onChange={(e) =>
                        updateItem(item.team_role_id, { is_available: e.target.checked })
                      }
                      className="h-4 w-4 rounded border-line accent-ember"
                    />
                    Доступен
                  </label>
                  <label className="flex min-h-11 cursor-pointer items-center gap-2 text-[13px] text-inkSoft">
                    <input
                      type="checkbox"
                      checked={item.can_substitute}
                      onChange={(e) =>
                        updateItem(item.team_role_id, { can_substitute: e.target.checked })
                      }
                      className="h-4 w-4 rounded border-line accent-ember"
                    />
                    Могу заменить
                  </label>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {error && (
        <p className="rounded-2xl bg-claretSoft px-4 py-3 text-[13px] text-claret">{error}</p>
      )}

      <div className={`flex gap-3 ${compact ? "flex-col" : "flex-col sm:flex-row"}`}>
        <button
          type="button"
          disabled={updateRoles.isPending}
          onClick={() => void handleSave()}
          className="flex min-h-11 flex-1 items-center justify-center rounded-2xl bg-ember px-4 py-3 text-[15px] font-semibold text-white shadow-glow transition active:scale-[0.98] disabled:opacity-60"
        >
          {updateRoles.isPending ? "Сохраняем…" : "Сохранить функции"}
        </button>
        {onCancel && (
          <button
            type="button"
            disabled={updateRoles.isPending}
            onClick={onCancel}
            className="flex min-h-11 flex-1 items-center justify-center rounded-2xl border border-line bg-card px-4 py-3 text-[15px] font-semibold text-inkSoft transition active:scale-[0.98]"
          >
            Отмена
          </button>
        )}
      </div>
    </div>
  );
}
