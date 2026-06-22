import { useMemo, useState } from "react";
import { Link } from "react-router-dom";

import { ToastBanner } from "@/components/ToastBanner";
import { useAuth } from "@/features/auth/AuthProvider";
import { useCopySong } from "@/features/songs/hooks";
import { useTeam } from "@/features/teams/TeamProvider";
import { isLeaderPlus, isSongEditorPlus } from "@/lib/accessLevel";
import { ApiError } from "@/lib/api";

interface SongCopyPanelProps {
  teamId: string;
  songId: string;
  songTitle: string;
}

/** Форма копирования песни в другую команду пользователя. */
export function SongCopyPanel({ teamId, songId, songTitle }: SongCopyPanelProps) {
  const { teams } = useTeam();
  const { memberships } = useAuth();
  const copySong = useCopySong(teamId, songId);
  const [open, setOpen] = useState(false);
  const [targetTeamId, setTargetTeamId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const currentAccess = memberships.find((m) => m.team_id === teamId)?.access_level ?? "";
  const canCopy = isLeaderPlus(currentAccess);

  const targetTeams = useMemo(() => {
    return teams.filter((team) => {
      if (team.id === teamId) return false;
      const level = memberships.find((m) => m.team_id === team.id)?.access_level ?? "";
      return isSongEditorPlus(level);
    });
  }, [teams, teamId, memberships]);

  if (!canCopy) {
    return null;
  }

  const handleSubmit = async () => {
    if (!targetTeamId) return;
    setError(null);
    try {
      await copySong.mutateAsync({ target_team_id: targetTeamId });
      const targetName = teams.find((t) => t.id === targetTeamId)?.name ?? "команду";
      setToast(`«${songTitle}» скопирована в ${targetName}`);
      setOpen(false);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Не удалось скопировать песню");
    }
  };

  return (
    <section className="animate-riseIn mt-5 rounded-4xl border border-line bg-card p-5 shadow-warm">
      {toast && <ToastBanner message={toast} onDismiss={() => setToast(null)} />}

      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-muted">
            Перенос
          </p>
          <h2 className="mt-1 font-display text-xl text-ink">В другую команду</h2>
          <p className="mt-1 text-[13px] text-muted">
            Копирует текст, аккорды и источники. Материалы и разборы не переносятся.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          disabled={targetTeams.length === 0}
          className="shrink-0 rounded-2xl border border-line bg-paper px-4 py-2 text-[13px] font-semibold text-ink transition hover:bg-emberSoft disabled:opacity-50"
        >
          {open ? "Свернуть" : "Копировать"}
        </button>
      </div>

      {targetTeams.length === 0 && (
        <p className="mt-3 text-[13px] text-muted">
          Нет других команд, где у вас есть права редактора песен.
        </p>
      )}

      {open && targetTeams.length > 0 && (
        <div className="mt-4 grid gap-3">
          <label className="block">
            <span className="text-[13px] font-semibold text-inkSoft">Целевая команда</span>
            <select
              value={targetTeamId}
              onChange={(e) => setTargetTeamId(e.target.value)}
              className="mt-1.5 flex min-h-11 w-full rounded-2xl border border-line bg-paper px-3 text-[15px] text-ink"
            >
              <option value="">Выберите команду</option>
              {targetTeams.map((team) => (
                <option key={team.id} value={team.id}>
                  {team.name}
                </option>
              ))}
            </select>
          </label>

          {error && (
            <p className="rounded-2xl bg-claretSoft px-3 py-2 text-[13px] text-claret">{error}</p>
          )}

          <button
            type="button"
            disabled={!targetTeamId || copySong.isPending}
            onClick={() => void handleSubmit()}
            className="flex min-h-11 w-full items-center justify-center rounded-2xl bg-ink px-4 py-3 text-[15px] font-semibold text-paper transition active:scale-[0.98] disabled:opacity-60"
          >
            {copySong.isPending ? "Копируем…" : "Скопировать песню"}
          </button>

          {copySong.data && (
            <p className="text-[13px] text-muted">
              Открыть копию:{" "}
              <Link
                to={`/t/${copySong.data.team_id}/songs/${copySong.data.id}`}
                className="font-semibold text-ember underline-offset-2 hover:underline"
              >
                перейти
              </Link>
            </p>
          )}
        </div>
      )}
    </section>
  );
}
