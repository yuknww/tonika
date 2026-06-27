import { Link } from "react-router-dom";

import { ScreenEmpty, ScreenError, ScreenLoading } from "@/components/ScreenState";
import { ChevronGo, Eyebrow, RoleChip } from "@/design/ui";
import { useAuth } from "@/features/auth/AuthProvider";
import type { MemberRead } from "@/features/events/types";
import { useMembers } from "@/features/members/hooks";
import { useTeam } from "@/features/teams/TeamProvider";
import { formatAccessLevel, isLeaderPlus } from "@/lib/accessLevel";
import { formatRelativeDays } from "@/lib/dates";

interface MembersListContentProps {
  teamId: string;
}

/** Список участников команды с функциями и last_served_at. */
export function MembersListContent({ teamId }: MembersListContentProps) {
  const { user } = useAuth();
  const { currentTeam } = useTeam();
  const { data, isPending, isError, error, refetch } = useMembers(teamId);
  const leaderPlus = isLeaderPlus(currentTeam?.access_level ?? "");

  if (isPending) {
    return <ScreenLoading label="Загружаем участников…" />;
  }

  if (isError) {
    return (
      <ScreenError
        title="Не удалось загрузить участников"
        description={error?.message}
        action={
          <button
            type="button"
            onClick={() => void refetch()}
            className="rounded-2xl bg-ink px-5 py-2.5 text-[14px] font-semibold text-paper"
          >
            Повторить
          </button>
        }
      />
    );
  }

  const members = [...(data ?? [])].sort((a, b) =>
    a.display_name.localeCompare(b.display_name, "ru"),
  );

  return (
    <>
      <header className="animate-riseIn">
        <Eyebrow>{members.length} в команде</Eyebrow>
        <h1 className="mt-1 font-display text-3xl text-ink md:text-4xl">Участники</h1>
        <p className="mt-1 text-[14px] text-muted">
          Функции, доступность и когда человек последний раз служил
        </p>
      </header>

      {members.length === 0 ? (
        <div className="mt-8">
          <ScreenEmpty
            title="Пока никого нет"
            description="Пригласите людей в команду — они появятся здесь."
            action={
              leaderPlus ? (
                <Link
                  to={`/t/${teamId}/invites`}
                  className="inline-flex min-h-11 items-center rounded-2xl bg-ember px-5 py-3 text-[15px] font-semibold text-white shadow-glow"
                >
                  Создать приглашение
                </Link>
              ) : undefined
            }
          />
        </div>
      ) : (
        <section className="animate-riseIn mt-6 overflow-hidden rounded-4xl border border-line bg-card shadow-warm">
          <ul>
            {members.map((member, index) => (
              <MemberRow
                key={member.membership_id}
                member={member}
                teamId={teamId}
                isLast={index === members.length - 1}
                isSelf={member.user_id === user?.id}
              />
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

function MemberRow({
  member,
  teamId,
  isLast,
  isSelf,
}: {
  member: MemberRead;
  teamId: string;
  isLast: boolean;
  isSelf: boolean;
}) {
  const availableRoles = member.roles.filter((r) => r.is_available);
  const servedLabel = member.last_served_at
    ? formatRelativeDays(member.last_served_at)
    : "ещё не служил";

  return (
    <li className={isLast ? "" : "border-b border-lineSoft"}>
      <Link
        to={`/t/${teamId}/members/${member.membership_id}`}
        className="flex min-h-[4.5rem] w-full items-center gap-4 p-4 text-left transition hover:bg-paper active:scale-[0.995]"
      >
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-paper font-display text-lg text-inkSoft">
          {member.display_name.charAt(0).toUpperCase()}
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="truncate font-semibold text-ink">{member.display_name}</p>
            <AccessBadge level={member.access_level} />
          </div>

          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            {member.roles.length === 0 ? (
              <>
                <span className="text-[13px] text-muted">Без функций</span>
                {isSelf && (
                  <span className="rounded-full bg-emberSoft px-2 py-0.5 text-[11px] font-semibold text-emberStrong">
                    Указать функции
                  </span>
                )}
              </>
            ) : (
              member.roles.slice(0, 3).map((role) => (
                <RoleChip key={role.team_role_id}>{role.name}</RoleChip>
              ))
            )}
            {member.roles.length > 3 && (
              <span className="text-[12px] text-muted">+{member.roles.length - 3}</span>
            )}
          </div>

          <p className="mt-1 text-[12px] text-muted">
            {availableRoles.length > 0
              ? `Доступен: ${availableRoles.map((r) => r.name).join(", ")}`
              : member.roles.length > 0
                ? "Сейчас недоступен"
                : null}
            {member.roles.length > 0 && " · "}
            Служил: {servedLabel}
          </p>
        </div>

        <ChevronGo />
      </Link>
    </li>
  );
}

function AccessBadge({ level }: { level: string }) {
  const isElevated = level === "owner" || level === "leader";
  return (
    <span
      className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
        isElevated ? "bg-emberSoft text-emberStrong" : "bg-paper text-muted"
      }`}
    >
      {formatAccessLevel(level)}
    </span>
  );
}
