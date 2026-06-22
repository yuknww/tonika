import { useCallback, useState } from "react";
import { Link } from "react-router-dom";

import { ToastBanner } from "@/components/ToastBanner";
import { ScreenError, ScreenLoading } from "@/components/ScreenState";
import { ArrowLeft, Bell, Users } from "@/design/icons";
import { Eyebrow, RoleChip, StatusPill } from "@/design/ui";
import { useCoverage, useRemindUnconfirmed } from "@/features/leader/hooks";
import type { CoverageRead } from "@/features/leader/types";
import { useEventDetail } from "@/features/events/hooks";
import { toUiStatus } from "@/lib/assignmentStatus";
import { formatEventEyebrow } from "@/lib/dates";

interface CoverageContentProps {
  teamId: string;
  eventId: string;
}

/** Явка события: назначения, не ответившие, незакрытые функции. */
export function CoverageContent({ teamId, eventId }: CoverageContentProps) {
  const eventQuery = useEventDetail(teamId, eventId);
  const coverageQuery = useCoverage(teamId, eventId);
  const remindMutation = useRemindUnconfirmed();
  const [toast, setToast] = useState<string | null>(null);

  const dismissToast = useCallback(() => setToast(null), []);

  const isLoading = eventQuery.isPending || coverageQuery.isPending;

  if (isLoading) {
    return <ScreenLoading label="Загружаем явку…" />;
  }

  if (coverageQuery.isError || !coverageQuery.data) {
    return (
      <ScreenError
        title="Не удалось загрузить явку"
        description={coverageQuery.error?.message}
        action={
          <button
            type="button"
            onClick={() => void coverageQuery.refetch()}
            className="rounded-2xl bg-ink px-5 py-2.5 text-[14px] font-semibold text-paper"
          >
            Повторить
          </button>
        }
      />
    );
  }

  const event = eventQuery.data;
  const coverage = coverageQuery.data;
  const unclosed = coverage.roles.filter((r) => !r.is_closed);
  const hasUnconfirmed = coverage.unconfirmed.length > 0;

  const handleRemind = () => {
    remindMutation.mutate(
      { teamId, eventId },
      { onSuccess: () => setToast("Поставлено в очередь") },
    );
  };

  return (
    <>
      {toast && <ToastBanner message={toast} onDismiss={dismissToast} />}

      <header className="flex items-center gap-3">
        <Link
          to={`/t/${teamId}/leader`}
          aria-label="Назад к экрану лидера"
          className="grid h-10 w-10 place-items-center rounded-full border border-line bg-card text-inkSoft shadow-warm"
        >
          <ArrowLeft width={18} height={18} />
        </Link>
        <div className="min-w-0 flex-1">
          <Eyebrow>Явка</Eyebrow>
          <h1 className="mt-0.5 truncate font-display text-2xl text-ink md:text-3xl">
            {event?.title ?? "Служение"}
          </h1>
          {event && (
            <p className="mt-0.5 text-[13px] text-muted">{formatEventEyebrow(event.service_datetime)}</p>
          )}
        </div>
      </header>

      <CoverageStats coverage={coverage} />

      {hasUnconfirmed && (
        <section className="mt-6 rounded-4xl border border-line bg-card p-5 shadow-warm">
          <div className="flex items-center justify-between gap-3">
            <h2 className="inline-flex items-center gap-2 font-display text-xl text-ink">
              <Bell width={18} height={18} className="text-emberStrong" />
              Не ответили
            </h2>
            <span className="rounded-full bg-emberSoft px-2 py-0.5 text-[12px] font-bold text-emberStrong">
              {coverage.unconfirmed.length}
            </span>
          </div>
          <ul className="mt-3 space-y-1">
            {coverage.unconfirmed.map((name) => (
              <li key={name} className="rounded-2xl bg-paper px-3 py-2.5 text-[14px] font-semibold text-ink">
                {name}
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={handleRemind}
            disabled={remindMutation.isPending}
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-ember px-4 py-3.5 text-[15px] font-semibold text-white shadow-glow transition active:scale-[0.98] disabled:opacity-60"
          >
            <Bell width={17} height={17} />
            {remindMutation.isPending ? "Отправляем…" : "Напомнить не ответившим"}
          </button>
        </section>
      )}

      {unclosed.length > 0 && (
        <section className="mt-6 rounded-4xl border border-claretSoft bg-claretSoft/25 p-5 shadow-warm">
          <h2 className="font-display text-xl text-claret">Незакрытые функции</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {unclosed.map((role) => (
              <RoleChip key={role.team_role_id}>{role.name}</RoleChip>
            ))}
          </div>
          <Link
            to={`/t/${teamId}/events/${eventId}/assign`}
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-claret px-4 py-3 text-[14px] font-semibold text-white transition active:scale-[0.98]"
          >
            Позвать замену
          </Link>
        </section>
      )}

      <AssignmentsList coverage={coverage} />

      <Link
        to={`/t/${teamId}/events/${eventId}/assign`}
        className="mt-6 flex w-full items-center justify-center gap-2 rounded-2xl bg-ink px-4 py-3.5 text-[15px] font-semibold text-paper shadow-warm transition active:scale-[0.98]"
      >
        <Users width={17} height={17} />
        Назначить участника
      </Link>
    </>
  );
}

function CoverageStats({ coverage }: { coverage: CoverageRead }) {
  const items = [
    { label: "Будут", value: coverage.counts.confirmed ?? 0, cls: "text-sage" },
    { label: "Не ответили", value: coverage.counts.pending ?? 0, cls: "text-muted" },
    { label: "Под вопросом", value: coverage.counts.maybe ?? 0, cls: "text-emberStrong" },
    { label: "Не могут", value: coverage.counts.declined ?? 0, cls: "text-claret" },
  ];

  return (
    <section className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
      {items.map((item) => (
        <div key={item.label} className="rounded-3xl border border-line bg-card p-4 text-center shadow-warm">
          <p className={`font-display text-3xl ${item.cls}`}>{item.value}</p>
          <p className="mt-1 text-[12px] text-muted">{item.label}</p>
        </div>
      ))}
    </section>
  );
}

function AssignmentsList({ coverage }: { coverage: CoverageRead }) {
  if (coverage.assignments.length === 0) {
    return (
      <section className="mt-6 rounded-4xl border border-line bg-card p-5 text-[14px] text-muted shadow-warm">
        Пока никто не назначен на это служение.
      </section>
    );
  }

  return (
    <section className="mt-6 rounded-4xl border border-line bg-card p-5 shadow-warm">
      <h2 className="font-display text-xl text-ink">Назначения</h2>
      <ul className="mt-3 divide-y divide-lineSoft">
        {coverage.assignments.map((a, i) => (
          <li
            key={a.assignment_id}
            className={`flex items-center gap-3 py-3 ${i === 0 ? "pt-0" : ""}`}
          >
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-paper font-display text-sm text-inkSoft">
              {a.display_name.charAt(0)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold text-ink">{a.display_name}</p>
              <p className="truncate text-[12px] text-muted">
                {a.role_names.join(", ") || "—"}
              </p>
            </div>
            <StatusPill status={toUiStatus(a.status)} />
          </li>
        ))}
      </ul>
    </section>
  );
}
