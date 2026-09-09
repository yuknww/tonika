import { StatusPill } from "@/design/ui";
import { assignmentsForRole } from "@/features/leader/assign/utils";
import type { CoverageRead, EventCompositionRead } from "@/features/leader/types";
import { toUiStatus } from "@/lib/assignmentStatus";

interface CompositionSectionProps {
  composition: EventCompositionRead;
  coverage: CoverageRead;
  onAddToRole: (roleId: string, roleName: string) => void;
  onEditComposition: () => void;
  onAddMember: () => void;
}

/** Состав служения: функции, покрытие, назначенные по каждой функции. */
export function CompositionSection({
  composition,
  coverage,
  onAddToRole,
  onEditComposition,
  onAddMember,
}: CompositionSectionProps) {
  const roleCoverageById = new Map(coverage.roles.map((r) => [r.team_role_id, r]));

  return (
    <section className="mt-6 rounded-4xl border border-line bg-card p-5 shadow-warm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-xl text-ink">Состав служения</h2>
          <p className="mt-0.5 text-[13px] text-muted">
            {composition.is_custom ? "Настроен под это служение" : "Стандартный набор функций"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onEditComposition}
            className="min-h-11 rounded-2xl border border-line bg-paper px-3 py-2 text-[13px] font-semibold text-inkSoft transition hover:bg-emberSoft active:scale-95"
          >
            Изменить состав
          </button>
          <button
            type="button"
            onClick={onAddMember}
            className="min-h-11 rounded-2xl border border-line bg-paper px-3 py-2 text-[13px] font-semibold text-inkSoft transition hover:bg-emberSoft active:scale-95"
          >
            + Участник
          </button>
        </div>
      </div>

      <ul className="mt-4 space-y-3">
        {composition.roles.map((role) => {
          const cov = roleCoverageById.get(role.team_role_id);
          const assigned = assignmentsForRole(coverage, role.team_role_id);
          const confirmed = cov?.confirmed_count ?? 0;
          const required = role.required_count;
          const closed = cov?.is_closed ?? false;

          return (
            <li key={role.team_role_id} className="rounded-3xl bg-paper p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-semibold text-ink">{role.name}</p>
                  <p className="text-[12px] text-muted">
                    {closed ? (
                      <span className="text-sage">Закрыто · {confirmed} из {required}</span>
                    ) : (
                      <span>
                        Открыто · {confirmed} из {required} подтверждено
                        {(cov?.assigned_count ?? 0) > 0 &&
                          ` · ${cov?.assigned_count} назначено`}
                      </span>
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onAddToRole(role.team_role_id, role.name)}
                  className="min-h-11 shrink-0 rounded-xl bg-ember px-3 py-2 text-[13px] font-semibold text-onAccent shadow-warm transition active:scale-95"
                >
                  + Добавить
                </button>
              </div>

              {assigned.length > 0 && (
                <ul className="mt-3 space-y-2 border-t border-lineSoft pt-3">
                  {assigned.map((a) => (
                    <li key={a.assignment_id} className="flex items-center gap-2 text-[13px]">
                      <span className="font-medium text-ink">{a.display_name}</span>
                      <StatusPill status={toUiStatus(a.status)} />
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
