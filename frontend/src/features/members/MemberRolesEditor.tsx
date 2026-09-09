import { useEffect, useMemo, useState } from "react";

import { RoleChip } from "@/design/ui";
import { useTeamRoles } from "@/features/leader/hooks";
import type { MemberRead } from "@/features/events/types";
import type { TeamRoleRead } from "@/features/roles/hooks";
import { PRIMARY_ROLE_HINT } from "@/features/members/memberRolesDisplay";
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

function pruneArchivedRoles(
  items: MemberRoleEditItem[],
  catalog: TeamRoleRead[],
): { items: MemberRoleEditItem[]; removedNames: string[] } {
  if (catalog.length === 0) {
    return { items, removedNames: [] };
  }
  const catalogById = new Map(catalog.map((role) => [role.id, role.name]));
  const removedNames: string[] = [];
  const kept: MemberRoleEditItem[] = [];

  for (const item of items) {
    if (catalogById.has(item.team_role_id)) {
      kept.push({
        ...item,
        name: catalogById.get(item.team_role_id) ?? item.name,
      });
    } else {
      removedNames.push(item.name);
    }
  }

  return { items: kept, removedNames };
}

function formatRemovedRolesNotice(names: string[]): string {
  if (names.length === 1) {
    return `Функция «${names[0]}» больше не в команде — убрали её из выбора.`;
  }
  return `Функции «${names.join("», «")}» больше не в команде — убрали их из выбора.`;
}

function ensurePrimary(items: MemberRoleEditItem[]): MemberRoleEditItem[] {
  if (items.length === 0) {
    return items;
  }
  if (items.some((item) => item.isPrimary)) {
    return items;
  }
  return items.map((item, index) => ({ ...item, isPrimary: index === 0 }));
}

/** Редактор функций участника: multi-select + основная функция и доступность. */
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
    initialRoles.map((r) => ({
      team_role_id: r.team_role_id,
      name: r.name,
      isPrimary: r.kind === "primary",
      is_available: r.is_available,
    })),
  );
  const [error, setError] = useState<string | null>(null);
  const [removedNotice, setRemovedNotice] = useState<string | null>(null);

  const catalog = rolesQuery.data ?? [];

  useEffect(() => {
    if (catalog.length === 0) {
      return;
    }
    setSelected((prev) => {
      const { items, removedNames } = pruneArchivedRoles(prev, catalog);
      if (removedNames.length > 0) {
        setRemovedNotice(formatRemovedRolesNotice(removedNames));
      }
      const next = items.length === prev.length ? prev : items;
      return ensurePrimary(next);
    });
  }, [catalog]);

  const selectedIds = useMemo(
    () => new Set(selected.map((r) => r.team_role_id)),
    [selected],
  );

  const toggleRole = (roleId: string, name: string) => {
    setError(null);
    if (selectedIds.has(roleId)) {
      setSelected((prev) => {
        const next = prev.filter((r) => r.team_role_id !== roleId);
        return ensurePrimary(next);
      });
      return;
    }
    setSelected((prev) =>
      ensurePrimary([
        ...prev,
        {
          team_role_id: roleId,
          name,
          isPrimary: prev.length === 0,
          is_available: true,
        },
      ]),
    );
  };

  const setPrimary = (roleId: string) => {
    setSelected((prev) =>
      prev.map((r) => ({
        ...r,
        isPrimary: r.team_role_id === roleId,
      })),
    );
  };

  const updateItem = (
    roleId: string,
    patch: Partial<Pick<MemberRoleEditItem, "is_available">>,
  ) => {
    setSelected((prev) =>
      prev.map((r) => (r.team_role_id === roleId ? { ...r, ...patch } : r)),
    );
  };

  const handleSave = async () => {
    setError(null);
    const { items: activeSelected, removedNames } = pruneArchivedRoles(selected, catalog);
    if (removedNames.length > 0) {
      setRemovedNotice(formatRemovedRolesNotice(removedNames));
      setSelected(activeSelected);
    }
    const normalized = ensurePrimary(activeSelected);
    try {
      const payload = {
        roles: normalized.map((item) => ({
          team_role_id: item.team_role_id,
          kind: item.isPrimary ? ("primary" as const) : ("secondary" as const),
          can_substitute: false,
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
      {removedNotice && (
        <div
          role="status"
          className="rounded-3xl border border-line bg-paper px-4 py-3 text-[13px] text-muted"
        >
          <p>{removedNotice}</p>
          <p className="mt-1 text-[12px] text-muted/90">
            Выбери актуальные функции из списка ниже и сохрани.
          </p>
          <button
            type="button"
            onClick={() => setRemovedNotice(null)}
            className="mt-3 min-h-11 rounded-2xl border border-line bg-card px-4 text-[13px] font-semibold text-ink transition active:scale-[0.98]"
          >
            Понятно
          </button>
        </div>
      )}

      <div>
        <p className="text-[13px] text-muted">
          {compact ? PRIMARY_ROLE_HINT : `Отметь, что умеешь делать в этой команде. ${PRIMARY_ROLE_HINT}`}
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
                      checked={item.isPrimary}
                      onChange={() => setPrimary(item.team_role_id)}
                      className="h-4 w-4 rounded border-line accent-ember"
                    />
                    Основная
                  </label>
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
          className="flex min-h-11 flex-1 items-center justify-center rounded-2xl bg-ember px-4 py-3 text-[15px] font-semibold text-onAccent shadow-glow transition active:scale-[0.98] disabled:opacity-60"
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
