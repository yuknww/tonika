import { useEffect, useRef, useState } from "react";

import { BottomSheet } from "@/components/BottomSheet";
import type { TeamRoleRead } from "@/features/events/types";
import type { EventCompositionRead } from "@/features/leader/types";
import { useUpdateComposition } from "@/features/leader/hooks";

interface EditCompositionSheetProps {
  open: boolean;
  onClose: () => void;
  teamId: string;
  eventId: string;
  composition: EventCompositionRead;
  teamRoles: TeamRoleRead[];
}

/** Редактирование кастомного состава служения. */
export function EditCompositionSheet({
  open,
  onClose,
  teamId,
  eventId,
  composition,
  teamRoles,
}: EditCompositionSheetProps) {
  const updateMutation = useUpdateComposition();
  const [selected, setSelected] = useState<Map<string, number>>(new Map());
  const [error, setError] = useState<string | null>(null);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (!open) {
      wasOpenRef.current = false;
      return;
    }
    if (wasOpenRef.current) return;
    wasOpenRef.current = true;

    const map = new Map<string, number>();
    if (composition.is_custom) {
      for (const role of composition.roles) {
        map.set(role.team_role_id, role.required_count);
      }
    } else {
      for (const role of teamRoles) {
        map.set(role.id, 1);
      }
    }
    setSelected(map);
    setError(null);
  }, [open, composition, teamRoles]);

  const toggleRole = (roleId: string) => {
    setSelected((prev) => {
      const next = new Map(prev);
      if (next.has(roleId)) {
        next.delete(roleId);
      } else {
        next.set(roleId, 1);
      }
      return next;
    });
  };

  const setCount = (roleId: string, count: number) => {
    setSelected((prev) => {
      const next = new Map(prev);
      next.set(roleId, Math.max(1, count));
      return next;
    });
  };

  const handleReset = () => {
    updateMutation.mutate(
      { teamId, eventId, payload: { roles: [] } },
      { onSuccess: onClose },
    );
  };

  const handleSave = () => {
    if (selected.size === 0) {
      setError("Выберите хотя бы одну функцию");
      return;
    }
    const roles = [...selected.entries()].map(([team_role_id, required_count]) => ({
      team_role_id,
      required_count,
    }));
    updateMutation.mutate(
      { teamId, eventId, payload: { roles } },
      { onSuccess: onClose, onError: (err) => setError(err.message) },
    );
  };

  const isDefaultSelection =
    !composition.is_custom &&
    selected.size === teamRoles.length &&
    [...selected.values()].every((c) => c === 1);

  return (
    <BottomSheet open={open} onClose={onClose} title="Состав служения">
      <p className="mb-4 text-[13px] text-muted">
        По умолчанию — все функции команды. Можно настроить под это служение.
      </p>

      <ul className="space-y-2">
        {teamRoles.map((role) => {
          const active = selected.has(role.id);
          const count = selected.get(role.id) ?? 1;
          return (
            <li
              key={role.id}
              className="flex min-h-11 items-center gap-3 rounded-2xl bg-paper px-3 py-2"
            >
              <button
                type="button"
                onClick={() => toggleRole(role.id)}
                className={`shrink-0 rounded-full px-3 py-1.5 text-[13px] font-semibold transition active:scale-95 ${
                  active
                    ? "bg-ember text-onAccent"
                    : "border border-line bg-card text-muted line-through"
                }`}
              >
                {role.name}
              </button>
              {active && (
                <div className="ml-auto flex items-center gap-2">
                  <span className="text-[12px] text-muted">нужно</span>
                  <button
                    type="button"
                    aria-label="Уменьшить"
                    disabled={count <= 1}
                    onClick={() => setCount(role.id, count - 1)}
                    className="grid h-9 w-9 place-items-center rounded-full border border-line bg-card text-inkSoft disabled:opacity-40"
                  >
                    −
                  </button>
                  <span className="min-w-[1.5rem] text-center font-mono text-[14px]">{count}</span>
                  <button
                    type="button"
                    aria-label="Увеличить"
                    onClick={() => setCount(role.id, count + 1)}
                    className="grid h-9 w-9 place-items-center rounded-full border border-line bg-card text-inkSoft"
                  >
                    +
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {error && <p className="mt-3 text-[13px] text-claret">{error}</p>}

      <div className="mt-5 flex flex-col gap-2">
        <button
          type="button"
          disabled={updateMutation.isPending || isDefaultSelection}
          onClick={handleSave}
          className="flex min-h-11 w-full items-center justify-center rounded-2xl bg-ember px-4 py-3 text-[15px] font-semibold text-onAccent shadow-glow transition active:scale-[0.98] disabled:opacity-60"
        >
          {updateMutation.isPending ? "Сохраняем…" : "Сохранить состав"}
        </button>
        {composition.is_custom && (
          <button
            type="button"
            disabled={updateMutation.isPending}
            onClick={handleReset}
            className="flex min-h-11 w-full items-center justify-center rounded-2xl border border-line bg-card px-4 py-3 text-[14px] font-semibold text-inkSoft transition active:scale-[0.98]"
          >
            Сбросить к стандартному
          </button>
        )}
      </div>
    </BottomSheet>
  );
}
