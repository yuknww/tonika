import { Link, useNavigate } from "react-router-dom";

import { ScreenError, ScreenLoading } from "@/components/ScreenState";
import { ArrowLeft, Clock, Drum, Play, Users } from "@/design/icons";
import { Eyebrow, StatusPill } from "@/design/ui";
import { useAuth } from "@/features/auth/AuthProvider";
import {
  ConfirmParticipation,
  useConfirmQuery,
} from "@/features/assignments/ConfirmParticipation";
import {
  confirmedPayload,
  useUpdateAssignmentStatus,
} from "@/features/assignments/hooks";
import {
  useEventDetail,
  useEventSetlist,
  useTeamMembers,
  useTeamSongs,
} from "@/features/events/hooks";
import type { AssignmentRead, EventDetailRead, MemberRead, SetlistItemRead, SongRead } from "@/features/events/types";
import { useTeam } from "@/features/teams/TeamProvider";
import { toUiStatus } from "@/lib/assignmentStatus";
import { isLeaderPlus } from "@/lib/accessLevel";
import { formatEventEyebrow, formatTime } from "@/lib/dates";

interface EventDetailContentProps {
  teamId: string;
  eventId: string;
}

/** Детали служения: роль, команда, сет-лист. */
export function EventDetailContent({ teamId, eventId }: EventDetailContentProps) {
  const { user, memberships } = useAuth();
  const { currentTeam } = useTeam();
  const eventQuery = useEventDetail(teamId, eventId);
  const setlistQuery = useEventSetlist(teamId, eventId);
  const membersQuery = useTeamMembers(teamId);
  const songsQuery = useTeamSongs(teamId);
  const confirmChoice = useConfirmQuery();

  const isLoading = eventQuery.isPending || membersQuery.isPending;

  if (isLoading) {
    return <ScreenLoading label="Загружаем служение…" />;
  }

  if (eventQuery.isError || !eventQuery.data) {
    return (
      <ScreenError
        title="Не удалось загрузить служение"
        description={eventQuery.error?.message}
        action={
          <button
            type="button"
            onClick={() => void eventQuery.refetch()}
            className="rounded-2xl bg-ink px-5 py-2.5 text-[14px] font-semibold text-paper"
          >
            Повторить
          </button>
        }
      />
    );
  }

  const event = eventQuery.data;
  const teamName = memberships.find((m) => m.team_id === teamId)?.team_name ?? "Команда";
  const members = membersQuery.data ?? [];
  const myMembershipId = members.find((m) => m.user_id === user?.id)?.membership_id;
  const myAssignment = myMembershipId
    ? event.assignments.find((a) => a.membership_id === myMembershipId)
    : undefined;

  const roleNameById = buildRoleNameMap(members);
  const memberById = new Map(members.map((m) => [m.membership_id, m]));
  const songById = new Map((songsQuery.data ?? []).map((s) => [s.id, s]));

  const myRoleNames = roleNamesForAssignment(myAssignment, roleNameById);
  const setlistItems = [...(setlistQuery.data?.items ?? [])].sort((a, b) => a.position - b.position);
  const canEditSetlist = isLeaderPlus(currentTeam?.access_level ?? "");
  const canManageTeam = canEditSetlist;

  const showConfirm =
    Boolean(confirmChoice) &&
    Boolean(myAssignment) &&
    (confirmChoice === "declined" || confirmChoice === "maybe" || confirmChoice === "confirmed");

  return (
    <>
      {showConfirm && myAssignment && (
        <ConfirmParticipation
          teamId={teamId}
          eventId={eventId}
          assignmentId={myAssignment.id}
          title={event.title}
          teamName={teamName}
          serviceDatetime={event.service_datetime}
          roleNames={myRoleNames}
          initialChoice={confirmChoice ?? undefined}
          rehearsalLabel={buildRehearsalLabel(event)}
        />
      )}

      <header className="flex items-center gap-3">
        <Link
          to={`/t/${teamId}/services`}
          aria-label="Назад к служениям"
          className="grid h-10 w-10 place-items-center rounded-full border border-line bg-card text-inkSoft shadow-warm md:hidden"
        >
          <ArrowLeft width={18} height={18} />
        </Link>
        <div className="flex-1">
          <Eyebrow>{formatEventEyebrow(event.service_datetime)}</Eyebrow>
          <h1 className="mt-0.5 font-display text-3xl text-ink md:text-4xl">{event.title}</h1>
          <ScheduleMeta event={event} />
        </div>
        {canManageTeam && (
          <Link
            to={`/t/${teamId}/events/${eventId}/edit`}
            className="shrink-0 rounded-2xl border border-line bg-card px-3 py-2 text-[13px] font-semibold text-inkSoft transition hover:bg-paper"
          >
            Изменить
          </Link>
        )}
      </header>

      <div className="mt-6 grid gap-5 lg:grid-cols-[1fr_1.5fr] lg:items-start">
        <div className="grid gap-5">
          {canManageTeam && (
            <LeaderActions teamId={teamId} eventId={eventId} />
          )}

          {myAssignment ? (
            <MyRoleSection
              event={event}
              roleNames={myRoleNames}
              assignment={myAssignment}
              teamId={teamId}
              eventId={eventId}
            />
          ) : (
            <section className="rounded-4xl border border-line bg-card p-5 text-[14px] text-muted shadow-warm">
              Вы не назначены на это служение.
            </section>
          )}

          <TeamSection
            assignments={event.assignments}
            memberById={memberById}
            roleNameById={roleNameById}
          />
        </div>

        <SetlistSection
          teamId={teamId}
          eventId={eventId}
          items={setlistItems}
          songById={songById}
          setlistNotes={setlistQuery.data?.notes ?? null}
          isLoading={setlistQuery.isPending}
          setlistError={setlistQuery.isError}
          setlistExists={Boolean(setlistQuery.data)}
          isPublished={setlistQuery.data?.is_published ?? false}
          canEdit={canEditSetlist}
          onRetry={() => void setlistQuery.refetch()}
        />
      </div>
    </>
  );
}

function LeaderActions({ teamId, eventId }: { teamId: string; eventId: string }) {
  return (
    <section className="rounded-4xl border border-emberSoft bg-emberSoft/30 p-4 shadow-warm">
      <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-emberStrong">
        Режим лидера
      </p>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <Link
          to={`/t/${teamId}/events/${eventId}/coverage`}
          className="flex items-center justify-center gap-2 rounded-2xl bg-ember px-4 py-3 text-[14px] font-semibold text-white shadow-glow transition active:scale-[0.98]"
        >
          <Users width={16} height={16} />
          Явка
        </Link>
        <Link
          to={`/t/${teamId}/events/${eventId}/assign`}
          className="flex items-center justify-center gap-2 rounded-2xl border border-line bg-card px-4 py-3 text-[14px] font-semibold text-ink transition hover:bg-paper active:scale-[0.98]"
        >
          Назначить
        </Link>
      </div>
      <Link
        to={`/t/${teamId}/leader`}
        className="mt-2 block text-center text-[13px] font-semibold text-emberStrong transition hover:text-ember"
      >
        Экран лидера →
      </Link>
    </section>
  );
}

function ScheduleMeta({ event }: { event: EventDetailRead }) {
  const parts: string[] = [];
  if (event.location) parts.push(event.location);
  if (event.soundcheck_datetime) {
    parts.push(`Саундчек ${formatTime(event.soundcheck_datetime)}`);
  }
  if (event.rehearsal_datetime) {
    parts.push(`Репетиция ${formatTime(event.rehearsal_datetime)}`);
  }
  if (parts.length === 0) return null;
  return <p className="mt-1 text-[13px] text-muted">{parts.join(" · ")}</p>;
}

function MyRoleSection({
  event,
  roleNames,
  assignment,
  teamId,
  eventId,
}: {
  event: EventDetailRead;
  roleNames: string[];
  assignment: AssignmentRead;
  teamId: string;
  eventId: string;
}) {
  const mutation = useUpdateAssignmentStatus();
  const navigate = useNavigate();

  const meta = [
    event.soundcheck_datetime ? `саундчек ${formatTime(event.soundcheck_datetime)}` : null,
    event.location,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <section className="grain overflow-hidden rounded-4xl bg-stage p-6 text-stageText shadow-warmLg">
      <Eyebrow>
        <span className="text-glow">Твоя роль</span>
      </Eyebrow>
      <div className="mt-3 flex items-center gap-3">
        <span className="grid h-12 w-12 place-items-center rounded-2xl bg-white/10 text-glow">
          <Drum width={22} height={22} />
        </span>
        <div>
          <p className="font-display text-2xl leading-none">
            {roleNames.join(", ") || "Участник"}
          </p>
          {meta && <p className="mt-1 text-[13px] text-stageDim">{meta}</p>}
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <StatusPill status={toUiStatus(assignment.status)} withCheck />
        {assignment.status === "pending" && (
          <button
            type="button"
            onClick={() =>
              mutation.mutate({
                teamId,
                eventId,
                assignmentId: assignment.id,
                payload: confirmedPayload(),
              })
            }
            disabled={mutation.isPending}
            className="rounded-full bg-sage px-3 py-1 text-[12px] font-semibold text-white"
          >
            Буду
          </button>
        )}
        <button
          type="button"
          onClick={() => navigate(`/t/${teamId}/events/${eventId}?confirm=declined`)}
          className="rounded-full bg-white/10 px-3 py-1 text-[12px] font-semibold text-stageText"
        >
          Изменить ответ
        </button>
      </div>
    </section>
  );
}

function TeamSection({
  assignments,
  memberById,
  roleNameById,
}: {
  assignments: AssignmentRead[];
  memberById: Map<string, MemberRead>;
  roleNameById: Map<string, string>;
}) {
  if (assignments.length === 0) {
    return (
      <section className="rounded-4xl border border-line bg-card p-5 shadow-warm">
        <h3 className="font-display text-xl text-ink">Команда</h3>
        <p className="mt-2 text-[14px] text-muted">Пока никто не назначен.</p>
      </section>
    );
  }

  return (
    <section className="rounded-4xl border border-line bg-card p-5 shadow-warm">
      <div className="flex items-center justify-between">
        <h3 className="inline-flex items-center gap-2 font-display text-xl text-ink">
          <Users width={18} height={18} /> Команда
        </h3>
        <span className="text-[13px] text-muted">{assignments.length} чел.</span>
      </div>
      <ul className="mt-3 space-y-1">
        {assignments.map((a) => {
          const member = memberById.get(a.membership_id);
          const roles = roleNamesForAssignment(a, roleNameById).join(", ");
          return (
            <li key={a.id} className="flex items-center gap-3 rounded-2xl p-2">
              <span className="grid h-9 w-9 place-items-center rounded-full bg-paper font-display text-sm text-inkSoft">
                {member?.display_name.charAt(0) ?? "?"}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-ink">
                  {member?.display_name ?? "Участник"}
                </p>
                <p className="truncate text-[12px] text-muted">{roles || "—"}</p>
              </div>
              <StatusPill status={toUiStatus(a.status)} />
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function SetlistSection({
  teamId,
  eventId,
  items,
  songById,
  setlistNotes,
  isLoading,
  setlistError,
  setlistExists,
  isPublished,
  canEdit,
  onRetry,
}: {
  teamId: string;
  eventId: string;
  items: SetlistItemRead[];
  songById: Map<string, SongRead>;
  setlistNotes: string | null;
  isLoading: boolean;
  setlistError: boolean;
  /** false — GET вернул 404, сет-лист ещё не создан */
  setlistExists: boolean;
  isPublished: boolean;
  canEdit: boolean;
  onRetry: () => void;
}) {
  const isEmpty = !setlistError && !isLoading && items.length === 0;

  return (
    <section className="rounded-4xl border border-line bg-card p-5 shadow-warm md:p-6">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h3 className="font-display text-2xl text-ink">Сет-лист</h3>
          <p className="mt-0.5 text-[13px] text-muted">
            {isLoading
              ? "Загружаем…"
              : setlistError
                ? "Не удалось загрузить"
                : `${items.length} ${items.length === 1 ? "песня" : "песен"}${isPublished ? " · опубликован" : items.length > 0 ? " · черновик" : ""}`}
          </p>
        </div>
        {canEdit && !isLoading && (
          <Link
            to={`/t/${teamId}/events/${eventId}/setlist/edit`}
            className="shrink-0 rounded-2xl border border-line bg-paper px-3 py-2 text-[13px] font-semibold text-ink transition hover:bg-emberSoft"
          >
            {setlistExists ? "Редактировать" : "Создать"}
          </Link>
        )}
      </div>

      {isLoading ? (
        <SetlistSkeleton />
      ) : setlistError ? (
        <div className="mt-4 text-center">
          <p className="text-[14px] text-muted">Не удалось загрузить сет-лист.</p>
          <button
            type="button"
            onClick={onRetry}
            className="mt-3 rounded-2xl border border-line bg-paper px-4 py-2 text-[13px] font-semibold text-ink transition hover:bg-emberSoft"
          >
            Повторить
          </button>
        </div>
      ) : isEmpty ? (
        <>
          {setlistNotes && (
            <p className="mt-4 rounded-2xl border border-line bg-paper px-3 py-2.5 text-[14px] text-inkSoft">
              {setlistNotes}
            </p>
          )}
          <p className="mt-4 text-[14px] text-muted">
            {setlistExists
              ? "Сет-лист пока пуст."
              : canEdit
                ? "Сет-лист ещё не создан — добавьте песни в редакторе."
                : "Сет-лист пока пуст."}
          </p>
        </>
      ) : (
        <>
          {setlistNotes && (
            <p className="mt-4 rounded-2xl border border-line bg-paper px-3 py-2.5 text-[14px] text-inkSoft">
              {setlistNotes}
            </p>
          )}
          <ol className="mt-4 space-y-2.5">
          {items.map((item) => {
            const song = songById.get(item.song_id);
            return (
              <li key={item.id}>
                <Link
                  to={`/t/${teamId}/songs/${item.song_id}`}
                  className="group flex items-center gap-4 rounded-3xl bg-paper p-3.5 transition hover:bg-emberSoft/60"
                >
                  <span className="font-display text-2xl leading-none text-muted/70">
                    {item.position + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-ink">
                      {song?.title ?? "Песня"}
                    </p>
                    {item.transition && (
                      <p className="truncate text-[13px] text-ember">→ {item.transition}</p>
                    )}
                    {item.notes && (
                      <p className="truncate text-[13px] text-muted">{item.notes}</p>
                    )}
                  </div>
                  {item.key && (
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-ink font-mono text-sm font-bold text-paper">
                      {item.key}
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ol>
        </>
      )}

      {items.length > 0 && (
        <Link
          to={`/t/${teamId}/events/${eventId}/live`}
          className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-ink px-4 py-3.5 text-[15px] font-semibold text-paper shadow-warm transition active:scale-[0.98]"
        >
          <Play width={17} height={17} />
          Открыть режим служения
        </Link>
      )}
      <p className="mt-2 inline-flex w-full items-center justify-center gap-1.5 text-[12px] text-muted">
        <Clock width={13} height={13} /> кэшируется офлайн
      </p>
    </section>
  );
}

function SetlistSkeleton() {
  return (
    <ul className="mt-4 space-y-2.5" aria-hidden>
      {[0, 1, 2].map((i) => (
        <li key={i} className="flex items-center gap-4 rounded-3xl bg-paper p-3.5">
          <span className="h-7 w-5 animate-pulse rounded bg-line" />
          <span className="h-4 flex-1 animate-pulse rounded bg-line" />
          <span className="h-9 w-9 animate-pulse rounded-xl bg-line" />
        </li>
      ))}
    </ul>
  );
}

function buildRoleNameMap(members: MemberRead[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const member of members) {
    for (const role of member.roles) {
      map.set(role.team_role_id, role.name);
    }
  }
  return map;
}

function roleNamesForAssignment(
  assignment: AssignmentRead | undefined,
  roleNameById: Map<string, string>,
): string[] {
  if (!assignment) return [];
  return assignment.roles
    .map((r) => roleNameById.get(r.team_role_id))
    .filter((n): n is string => Boolean(n));
}

function buildRehearsalLabel(event: EventDetailRead): string | null {
  if (event.rehearsal_datetime) {
    return `Репетиция ${formatTime(event.rehearsal_datetime)}`;
  }
  if (event.soundcheck_datetime) {
    return `Саундчек ${formatTime(event.soundcheck_datetime)}`;
  }
  return null;
}
