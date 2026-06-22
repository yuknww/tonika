import { useState } from "react";
import { Link } from "react-router-dom";

import { ScreenError, ScreenLoading } from "@/components/ScreenState";
import { ArrowLeft, Users } from "@/design/icons";
import { Eyebrow, StatusPill } from "@/design/ui";
import {
  useCreateAssignment,
  useDeleteAssignment,
  useUpdateAssignmentStatus,
} from "@/features/assignments/hooks";
import { useEventDetail, useTeamMembers } from "@/features/events/hooks";
import type { MemberRead } from "@/features/events/types";
import { useCoverage, useSubstitutes, useTeamRoles } from "@/features/leader/hooks";
import type { SubstituteRead } from "@/features/leader/types";
import type { CoverageRead } from "@/features/leader/types";
import { toUiStatus, type ApiAssignmentStatus } from "@/lib/assignmentStatus";
import { formatEventEyebrow, formatRelativeDays } from "@/lib/dates";

interface AssignContentProps {
  teamId: string;
  eventId: string;
}

/** Назначение участников и замены на событие. */
export function AssignContent({ teamId, eventId }: AssignContentProps) {
  const eventQuery = useEventDetail(teamId, eventId);
  const coverageQuery = useCoverage(teamId, eventId);
  const membersQuery = useTeamMembers(teamId);
  const rolesQuery = useTeamRoles(teamId);
  const substitutesQuery = useSubstitutes(teamId, eventId);

  const isLoading =
    eventQuery.isPending ||
    coverageQuery.isPending ||
    membersQuery.isPending ||
    rolesQuery.isPending;

  if (isLoading) {
    return <ScreenLoading label="Загружаем назначения…" />;
  }

  if (coverageQuery.isError || !coverageQuery.data) {
    return (
      <ScreenError
        title="Не удалось загрузить назначения"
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
  const members = membersQuery.data ?? [];
  const roles = rolesQuery.data ?? [];
  const substitutes = substitutesQuery.data ?? [];

  const assignedIds = new Set(coverage.assignments.map((a) => a.membership_id));
  const availableMembers = members.filter(
    (m) => m.is_active && !assignedIds.has(m.membership_id),
  );

  return (
    <>
      <header className="flex items-center gap-3">
        <Link
          to={`/t/${teamId}/events/${eventId}/coverage`}
          aria-label="Назад к явке"
          className="grid h-10 w-10 place-items-center rounded-full border border-line bg-card text-inkSoft shadow-warm"
        >
          <ArrowLeft width={18} height={18} />
        </Link>
        <div className="min-w-0 flex-1">
          <Eyebrow>Назначение</Eyebrow>
          <h1 className="mt-0.5 truncate font-display text-2xl text-ink md:text-3xl">
            {event?.title ?? "Служение"}
          </h1>
          {event && (
            <p className="mt-0.5 text-[13px] text-muted">{formatEventEyebrow(event.service_datetime)}</p>
          )}
        </div>
      </header>

      <AssignForm
        teamId={teamId}
        eventId={eventId}
        members={availableMembers}
        roles={roles}
      />

      <SubstitutesSection
        teamId={teamId}
        eventId={eventId}
        substitutes={substitutes}
        roles={roles}
        isLoading={substitutesQuery.isPending}
        isError={substitutesQuery.isError}
        onRetry={() => void substitutesQuery.refetch()}
      />

      <CurrentAssignments teamId={teamId} eventId={eventId} coverage={coverage} />
    </>
  );
}

function AssignForm({
  teamId,
  eventId,
  members,
  roles,
}: {
  teamId: string;
  eventId: string;
  members: MemberRead[];
  roles: { id: string; name: string }[];
}) {
  const createMutation = useCreateAssignment();
  const [membershipId, setMembershipId] = useState("");
  const [roleIds, setRoleIds] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  const toggleRole = (id: string) => {
    setRoleIds((prev) => (prev.includes(id) ? prev.filter((r) => r !== id) : [...prev, id]));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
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
          setMembershipId("");
          setRoleIds([]);
        },
        onError: (err) => setError(err.message),
      },
    );
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="mt-6 rounded-4xl border border-line bg-card p-5 shadow-warm"
    >
      <h2 className="inline-flex items-center gap-2 font-display text-xl text-ink">
        <Users width={18} height={18} />
        Назначить участника
      </h2>

      <label className="mt-4 block">
        <span className="text-[13px] font-semibold text-muted">Участник</span>
        <select
          value={membershipId}
          onChange={(e) => setMembershipId(e.target.value)}
          className="mt-1.5 w-full rounded-2xl border border-line bg-paper px-4 py-3 text-[15px] text-ink outline-none focus:border-ember"
        >
          <option value="">Выберите…</option>
          {members.map((m) => (
            <option key={m.membership_id} value={m.membership_id}>
              {m.display_name}
            </option>
          ))}
        </select>
      </label>

      {roles.length > 0 && (
        <fieldset className="mt-4">
          <legend className="text-[13px] font-semibold text-muted">Функции</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {roles.map((role) => {
              const active = roleIds.includes(role.id);
              return (
                <button
                  key={role.id}
                  type="button"
                  onClick={() => toggleRole(role.id)}
                  className={`rounded-full px-3 py-1.5 text-[13px] font-semibold transition active:scale-95 ${
                    active
                      ? "bg-ember text-white shadow-warm"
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

      {error && <p className="mt-3 text-[13px] text-claret">{error}</p>}

      <button
        type="submit"
        disabled={createMutation.isPending || members.length === 0}
        className="mt-4 flex w-full items-center justify-center rounded-2xl bg-ember px-4 py-3.5 text-[15px] font-semibold text-white shadow-glow transition active:scale-[0.98] disabled:opacity-60"
      >
        {createMutation.isPending ? "Назначаем…" : "Назначить"}
      </button>

      {members.length === 0 && (
        <p className="mt-2 text-center text-[13px] text-muted">Все участники уже назначены.</p>
      )}
    </form>
  );
}

function SubstitutesSection({
  teamId,
  eventId,
  substitutes,
  roles,
  isLoading,
  isError,
  onRetry,
}: {
  teamId: string;
  eventId: string;
  substitutes: SubstituteRead[];
  roles: { id: string; name: string }[];
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
}) {
  const [filterRoleId, setFilterRoleId] = useState<string>("");
  const filteredQuery = useSubstitutes(teamId, eventId, filterRoleId || null);
  const list = filterRoleId ? (filteredQuery.data ?? []) : substitutes;

  return (
    <section className="mt-6 rounded-4xl border border-line bg-card p-5 shadow-warm">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-xl text-ink">Кандидаты на замену</h2>
          <p className="mt-0.5 text-[13px] text-muted">Свободны · давно не служили — выше</p>
        </div>
        {roles.length > 0 && (
          <select
            value={filterRoleId}
            onChange={(e) => setFilterRoleId(e.target.value)}
            aria-label="Фильтр по функции"
            className="rounded-2xl border border-line bg-paper px-3 py-2 text-[13px] text-ink"
          >
            <option value="">Все функции</option>
            {roles.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        )}
      </div>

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

function CurrentAssignments({
  teamId,
  eventId,
  coverage,
}: {
  teamId: string;
  eventId: string;
  coverage: CoverageRead;
}) {
  const deleteMutation = useDeleteAssignment();
  const statusMutation = useUpdateAssignmentStatus();

  if (coverage.assignments.length === 0) {
    return (
      <section className="mt-6 rounded-4xl border border-line bg-card p-5 text-[14px] text-muted shadow-warm">
        Назначений пока нет — добавьте участника выше или выберите кандидата на замену.
      </section>
    );
  }

  const statusOptions: { value: ApiAssignmentStatus; label: string }[] = [
    { value: "confirmed", label: "Буду" },
    { value: "declined", label: "Не могу" },
    { value: "maybe", label: "Под вопросом" },
    { value: "pending", label: "Нет ответа" },
  ];

  return (
    <section className="mt-6 rounded-4xl border border-line bg-card p-5 shadow-warm">
      <h2 className="font-display text-xl text-ink">Текущие назначения</h2>
      <ul className="mt-3 space-y-3">
        {coverage.assignments.map((a) => (
          <li key={a.assignment_id} className="rounded-3xl bg-paper p-4">
            <div className="flex items-start gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-card font-display text-sm text-inkSoft">
                {a.display_name.charAt(0)}
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-ink">{a.display_name}</p>
                <p className="text-[12px] text-muted">{a.role_names.join(", ") || "—"}</p>
                <div className="mt-2">
                  <StatusPill status={toUiStatus(a.status)} />
                </div>
              </div>
              <button
                type="button"
                aria-label={`Снять ${a.display_name}`}
                disabled={deleteMutation.isPending}
                onClick={() =>
                  deleteMutation.mutate({
                    teamId,
                    eventId,
                    assignmentId: a.assignment_id,
                  })
                }
                className="shrink-0 rounded-xl border border-claretSoft px-2.5 py-1.5 text-[12px] font-semibold text-claret transition hover:bg-claretSoft active:scale-95"
              >
                Снять
              </button>
            </div>

            <div className="mt-3 flex flex-wrap gap-1.5">
              {statusOptions.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  disabled={statusMutation.isPending || a.status === opt.value}
                  onClick={() =>
                    statusMutation.mutate({
                      teamId,
                      eventId,
                      assignmentId: a.assignment_id,
                      payload: { status: opt.value },
                    })
                  }
                  className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition active:scale-95 ${
                    a.status === opt.value
                      ? "bg-ink text-paper"
                      : "border border-line bg-card text-inkSoft hover:bg-emberSoft"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
