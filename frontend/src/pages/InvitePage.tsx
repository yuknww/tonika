import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { ScreenError, ScreenLoading } from "@/components/ScreenState";
import { Check, Keys, Music, Play, User, Users } from "@/design/icons";
import { Eyebrow, Mark, RoleChip } from "@/design/ui";
import { useAuth } from "@/features/auth/AuthProvider";
import { teamsApi } from "@/features/teams/api";
import { formatAccessLevel } from "@/lib/accessLevel";
import { ApiError } from "@/lib/api";
import { setLastTeamId } from "@/lib/tokens";
import { teamInitial } from "@/lib/teamAvatar";

function MailOpen(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      width={20}
      height={20}
      {...props}
    >
      <path d="M3 9.5 12 4l9 5.5V20a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9.5Z" />
      <path d="M3 9.5 12 15l9-5.5" />
    </svg>
  );
}

const PERKS = [
  { Icon: Music, text: "Сет-листы и расписание служений" },
  { Icon: Users, text: "Состав команды и общий чат" },
  { Icon: Play, text: "Live-режим прямо во время служения" },
] as const;

export function InvitePage() {
  const { token } = useParams<{ token: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { isAuthenticated } = useAuth();
  const [acceptError, setAcceptError] = useState<string | null>(null);
  const [accepting, setAccepting] = useState(false);

  const previewQuery = useQuery({
    queryKey: ["invite", token],
    queryFn: () => teamsApi.invitePreview(token ?? ""),
    enabled: Boolean(token),
    retry: false,
  });

  const handleAccept = async () => {
    if (!token) return;

    if (!isAuthenticated) {
      navigate("/welcome", { state: { from: `/join/${token}` } });
      return;
    }

    setAcceptError(null);
    setAccepting(true);
    try {
      const membership = await teamsApi.acceptInvite(token);
      await queryClient.invalidateQueries({ queryKey: ["me"] });
      await queryClient.invalidateQueries({ queryKey: ["teams"] });
      setLastTeamId(membership.team_id);
      navigate(`/t/${membership.team_id}/services`, { replace: true });
    } catch (err) {
      setAcceptError(err instanceof ApiError ? err.message : "Не удалось принять приглашение");
    } finally {
      setAccepting(false);
    }
  };

  if (!token) {
    return (
      <div className="day-bg flex min-h-screen items-center justify-center px-5">
        <ScreenError title="Неверная ссылка приглашения" />
      </div>
    );
  }

  if (previewQuery.isLoading) {
    return (
      <div className="day-bg flex min-h-screen items-center justify-center">
        <ScreenLoading label="Загружаем приглашение…" />
      </div>
    );
  }

  if (previewQuery.isError) {
    return (
      <div className="day-bg flex min-h-screen items-center justify-center px-5">
        <ScreenError
          title="Приглашение не найдено"
          description={
            previewQuery.error instanceof ApiError
              ? previewQuery.error.message
              : "Ссылка недействительна или срок истёк."
          }
          action={
            <Link to="/teams" className="text-[14px] font-semibold text-emberStrong">
              К моим командам
            </Link>
          }
        />
      </div>
    );
  }

  const preview = previewQuery.data;
  if (!preview) return null;

  const teamName = preview.team.name;
  const role = preview.suggested_team_role;

  return (
    <div className="day-bg flex min-h-screen w-full flex-col items-center px-5 py-10 pb-16">
      <div className="flex w-full max-w-md flex-col items-center gap-7">
        <div className="animate-riseIn flex flex-col items-center gap-3">
          <Mark size={40} />
          <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted">
            Tonika
          </span>
        </div>

        <section className="animate-riseIn w-full rounded-4xl border border-line bg-card p-5 shadow-warm">
          <div className="flex items-center gap-2">
            <MailOpen width={15} height={15} className="text-ember" />
            <Eyebrow>Вас пригласили</Eyebrow>
          </div>

          <div className="mt-5 flex items-center gap-4">
            <div className="grid h-[60px] w-[60px] shrink-0 place-items-center rounded-full bg-ink text-paper shadow-warm">
              <span className="font-display text-[1.6rem] leading-none">
                {teamInitial(teamName)}
              </span>
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="font-display text-2xl leading-tight text-ink">{teamName}</h2>
              <p className="mt-0.5 truncate text-[13px] text-muted">
                {preview.team.city ?? "Город не указан"}
              </p>
            </div>
          </div>

          <div className="mt-5 border-t border-lineSoft" />

          {preview.invited_by && (
            <div className="mt-4 flex items-center gap-3">
              <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-emberSoft text-emberStrong">
                <User width={15} height={15} />
              </div>
              <p className="text-[13px] text-muted">
                Пригласил:{" "}
                <span className="font-semibold text-inkSoft">{preview.invited_by}</span>
              </p>
            </div>
          )}

          <div className="mt-4 rounded-3xl bg-paper p-4">
            <Eyebrow>Доступ</Eyebrow>
            <p className="mt-2 text-[14px] font-semibold text-ink">
              {formatAccessLevel(preview.suggested_access_level)}
            </p>
            {role && (
              <>
                <Eyebrow>Твоя роль</Eyebrow>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  <RoleChip>
                    <Keys width={13} height={13} />
                    {role.name}
                  </RoleChip>
                </div>
              </>
            )}
          </div>
        </section>

        <button
          type="button"
          disabled={accepting}
          onClick={() => void handleAccept()}
          className="flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl bg-ember px-4 py-3.5 text-[15px] font-semibold text-onAccent shadow-glow transition active:scale-[0.98] disabled:opacity-60"
        >
          <Check width={17} height={17} strokeWidth={2.2} />
          {accepting ? "Принимаем…" : "Принять приглашение"}
        </button>

        {acceptError && (
          <p className="w-full rounded-2xl bg-claretSoft px-4 py-3 text-center text-[13px] text-claret">
            {acceptError}
          </p>
        )}

        <Link
          to="/teams"
          className="min-h-11 text-[13px] font-semibold text-muted transition hover:text-inkSoft active:scale-95"
        >
          Это не моя команда
        </Link>

        <section className="animate-riseIn w-full overflow-hidden rounded-4xl bg-gradient-to-b from-stage2 to-stage p-5 text-stageText shadow-warmLg">
          <div className="flex items-center gap-2 opacity-70">
            <span className="h-1.5 w-1.5 rounded-full bg-glow" />
            <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-stageDim">
              После принятия
            </p>
          </div>

          <ul className="mt-4 space-y-3">
            {PERKS.map(({ Icon, text }) => (
              <li key={text} className="flex items-center gap-3">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white/10 text-glow">
                  <Icon width={17} height={17} />
                </span>
                <p className="text-[14px] text-stageText/80">{text}</p>
              </li>
            ))}
          </ul>

          <div className="mt-5 rounded-2xl bg-white/5 px-4 py-3">
            <p className="text-[12px] leading-relaxed text-stageDim">
              Участие в команде бесплатно. Управляет подпиской владелец команды.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
