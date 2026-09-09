import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import { ScreenError, ScreenLoading } from "@/components/ScreenState";
import { ArrowLeft } from "@/design/icons";
import { Eyebrow, RoleChip } from "@/design/ui";
import { useAuth } from "@/features/auth/AuthProvider";
import { MemberAccessEditor } from "@/features/members/MemberAccessEditor";
import { MemberRolesEditor } from "@/features/members/MemberRolesEditor";
import { PrimaryRoleBadge } from "@/features/members/PrimaryRoleBadge";
import { sortRolesPrimaryFirst } from "@/features/members/memberRolesDisplay";
import { TransferOwnershipSection } from "@/features/members/TransferOwnershipSection";
import { canEditMemberRoles, canRemoveMember } from "@/features/members/memberRolesAccess";
import { useMember, useRemoveMember } from "@/features/members/hooks";
import { useTeam } from "@/features/teams/TeamProvider";
import {
  formatAccessLevel,
  isOwner,
} from "@/lib/accessLevel";
import { formatEventEyebrow } from "@/lib/dates";
import { ApiError } from "@/lib/api";

interface MemberDetailContentProps {
  teamId: string;
  membershipId: string;
}

/** Карточка участника: функции, доступность, last_served_at. */
export function MemberDetailContent({ teamId, membershipId }: MemberDetailContentProps) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { currentTeam } = useTeam();
  const { data: member, isPending, isError, error, refetch } = useMember(
    teamId,
    membershipId,
  );
  const removeMutation = useRemoveMember(teamId);
  const owner = isOwner(currentTeam?.access_level ?? "");
  const [editing, setEditing] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);

  if (isPending) {
    return <ScreenLoading label="Загружаем участника…" />;
  }

  if (isError || !member) {
    return (
      <ScreenError
        title="Участник не найден"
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

  const isSelf = member.user_id === user?.id;
  const canEditRoles = canEditMemberRoles(
    currentTeam?.access_level ?? "",
    member,
    isSelf,
  );
  const canRemove = canRemoveMember(
    currentTeam?.access_level ?? "",
    member,
    isSelf,
  );
  const canManageAccess =
    owner && !isSelf && member.access_level !== "owner";
  const canTransferOwnership =
    owner && !isSelf && member.access_level !== "owner";
  const servedLabel = member.last_served_at
    ? formatEventEyebrow(member.last_served_at)
    : "Ещё не служил";

  return (
    <>
      <Link
        to={`/t/${teamId}/members`}
        className="inline-flex min-h-11 items-center gap-2 text-[14px] font-semibold text-muted transition hover:text-ink"
      >
        <ArrowLeft width={18} height={18} />
        К списку
      </Link>

      <header className="animate-riseIn mt-4">
        <div className="flex items-start gap-4">
          <span className="grid h-16 w-16 shrink-0 place-items-center rounded-full bg-ink font-display text-2xl text-paper shadow-warm">
            {member.display_name.charAt(0).toUpperCase()}
          </span>
          <div className="min-w-0 flex-1">
            <Eyebrow>{isSelf ? "Твоя карточка" : "Участник команды"}</Eyebrow>
            <h1 className="mt-1 font-display text-3xl text-ink">{member.display_name}</h1>
            <p className="mt-1 text-[14px] text-muted">
              {formatAccessLevel(member.access_level)}
              {!member.is_active && " · неактивен"}
            </p>
          </div>
        </div>
      </header>

      {isSelf && member.roles.length === 0 && !editing && (
        <div className="animate-riseIn mt-5 rounded-4xl border border-ember/30 bg-emberSoft/40 p-4">
          <p className="text-[14px] font-semibold text-ink">Укажи свои функции</p>
          <p className="mt-1 text-[13px] text-muted">
            Без функций не видно персональных разборов и подсказок в live mode.
          </p>
          {canEditRoles && (
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="mt-3 flex min-h-11 items-center rounded-2xl bg-ember px-4 py-2.5 text-[14px] font-semibold text-onAccent shadow-glow active:scale-[0.98]"
            >
              Указать функции
            </button>
          )}
        </div>
      )}

      <section className="animate-riseIn mt-6 rounded-4xl border border-line bg-card p-5 shadow-warm">
        <h2 className="font-display text-xl text-ink">Последнее служение</h2>
        <p className="mt-2 font-mono text-[14px] text-inkSoft">{servedLabel}</p>
      </section>

      <section className="animate-riseIn mt-5 rounded-4xl border border-line bg-card p-5 shadow-warm">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-xl text-ink">Функции</h2>
          {canEditRoles && !editing && (
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="min-h-11 rounded-2xl border border-line bg-paper px-4 py-2 text-[13px] font-semibold text-inkSoft transition active:scale-95"
            >
              Изменить
            </button>
          )}
        </div>

        {editing && canEditRoles ? (
          <div className="mt-4">
            <MemberRolesEditor
              teamId={teamId}
              membershipId={membershipId}
              initialRoles={member.roles}
              onSaved={() => setEditing(false)}
              onCancel={() => setEditing(false)}
            />
          </div>
        ) : member.roles.length === 0 ? (
          <p className="mt-3 text-[14px] text-muted">Функции не назначены.</p>
        ) : (
          <ul className="mt-4 space-y-3">
            {sortRolesPrimaryFirst(member.roles).map((role) => (
              <li
                key={role.team_role_id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-paper px-4 py-3"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <RoleChip>{role.name}</RoleChip>
                  {role.kind === "primary" && <PrimaryRoleBadge />}
                </div>
                <span
                  className={`text-[13px] font-semibold ${
                    role.is_available ? "text-sage" : "text-muted"
                  }`}
                >
                  {role.is_available ? "Доступен" : "Недоступен"}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {canManageAccess && (
        <section className="animate-riseIn mt-5 rounded-4xl border border-line bg-card p-5 shadow-warm">
          <h2 className="font-display text-xl text-ink">Уровень доступа</h2>
          <p className="mt-1 text-[13px] text-muted">
            Определяет, что участник может делать в команде
          </p>
          <MemberAccessEditor
            teamId={teamId}
            membershipId={membershipId}
            member={member}
            onSaved={() => void refetch()}
          />
        </section>
      )}

      {canTransferOwnership && (
        <TransferOwnershipSection teamId={teamId} member={member} />
      )}

      {canRemove && (
        <section className="animate-riseIn mt-5 rounded-4xl border border-claretSoft bg-claretSoft/20 p-5">
          <h2 className="font-display text-xl text-claret">Удалить из команды</h2>
          <p className="mt-2 text-[13px] text-muted">
            Участник потеряет доступ к команде. Назначения на будущие служения будут сняты.
          </p>
          {removeError && (
            <p className="mt-3 rounded-2xl bg-claretSoft px-3 py-2 text-[13px] text-claret">
              {removeError}
            </p>
          )}
          <button
            type="button"
            disabled={removeMutation.isPending}
            onClick={() => {
              if (
                !window.confirm(
                  `Удалить ${member.display_name} из команды? Назначения на будущие служения будут сняты.`,
                )
              ) {
                return;
              }
              setRemoveError(null);
              removeMutation.mutate(membershipId, {
                onSuccess: () => {
                  navigate(`/t/${teamId}/members`, { replace: true });
                },
                onError: (err) => {
                  setRemoveError(
                    err instanceof ApiError
                      ? err.message
                      : "Не удалось удалить участника",
                  );
                },
              });
            }}
            className="mt-4 flex min-h-11 w-full items-center justify-center rounded-2xl border border-claret/30 bg-card px-4 py-3 text-[14px] font-semibold text-claret transition active:scale-[0.98] disabled:opacity-60"
          >
            {removeMutation.isPending ? "Удаляем…" : "Удалить участника"}
          </button>
        </section>
      )}
    </>
  );
}
