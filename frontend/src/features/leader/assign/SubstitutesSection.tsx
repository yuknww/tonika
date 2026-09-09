import { useState } from "react";

import { TonikaSelect } from "@/components/TonikaSelect";
import type { TeamRoleRead } from "@/features/events/types";
import { useSubstitutes } from "@/features/leader/hooks";
import type { SubstituteRead } from "@/features/leader/types";
import { formatRelativeDays } from "@/lib/dates";

interface SubstitutesSectionProps {
  teamId: string;
  eventId: string;
  substitutes: SubstituteRead[];
  roles: TeamRoleRead[];
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
}

/** Свёрнутый список кандидатов на замену (под текущими назначениями). */
export function SubstitutesSection({
  teamId,
  eventId,
  substitutes,
  roles,
  isLoading,
  isError,
  onRetry,
}: SubstitutesSectionProps) {
  const [expanded, setExpanded] = useState(false);
  const [filterRoleId, setFilterRoleId] = useState("");
  const filteredQuery = useSubstitutes(teamId, eventId, filterRoleId || null);
  const list = filterRoleId ? (filteredQuery.data ?? []) : substitutes;

  return (
    <section className="mt-6 rounded-4xl border border-line bg-card shadow-warm">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="flex min-h-11 w-full items-center justify-between gap-3 p-5 text-left"
      >
        <div>
          <h2 className="font-display text-xl text-ink">Кандидаты на замену</h2>
          <p className="mt-0.5 text-[13px] text-muted">
            Не заняты · кто давно не служил — выше
          </p>
        </div>
        <span className="shrink-0 text-[13px] font-semibold text-emberStrong">
          {expanded ? "Свернуть" : "Показать"}
        </span>
      </button>

      {expanded && (
        <div className="border-t border-lineSoft px-5 pb-5">
          {roles.length > 0 && (
            <div className="mt-4 min-w-0">
              <TonikaSelect
                label="Фильтр по функции"
                value={filterRoleId}
                onChange={setFilterRoleId}
                options={[
                  { value: "", label: "Все функции" },
                  ...roles.map((r) => ({ value: r.id, label: r.name })),
                ]}
              />
            </div>
          )}

          {isLoading || (filterRoleId && filteredQuery.isPending) ? (
            <p className="mt-4 text-[14px] text-muted">Загружаем кандидатов…</p>
          ) : isError ? (
            <div className="mt-4 text-center">
              <p className="text-[14px] text-claret">Не удалось загрузить кандидатов</p>
              <button
                type="button"
                onClick={onRetry}
                className="mt-2 text-[13px] font-semibold text-ink underline"
              >
                Повторить
              </button>
            </div>
          ) : list.length === 0 ? (
            <p className="mt-4 text-[14px] text-muted">Свободных кандидатов не найдено.</p>
          ) : (
            <ul className="mt-4 space-y-2">
              {list.map((sub) => (
                <SubstituteRow key={sub.membership_id} substitute={sub} />
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}

function SubstituteRow({ substitute }: { substitute: SubstituteRead }) {
  const servedLabel = substitute.last_served_at
    ? formatRelativeDays(substitute.last_served_at)
    : "ещё не служил";

  return (
    <li className="flex items-center gap-3 rounded-3xl bg-paper p-3">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-card font-display text-sm text-inkSoft">
        {substitute.display_name.charAt(0)}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold text-ink">{substitute.display_name}</p>
        <p className="truncate text-[12px] text-muted">
          {substitute.role_names.join(", ")} · {servedLabel}
        </p>
      </div>
    </li>
  );
}
