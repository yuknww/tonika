import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";

import { ArrowLeft } from "@/design/icons";
import { Eyebrow } from "@/design/ui";
import { teamsApi } from "@/features/teams/api";
import { ApiError } from "@/lib/api";
import { setLastTeamId } from "@/lib/tokens";

export function CreateTeamPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [city, setCity] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const team = await teamsApi.create({
        name: name.trim(),
        city: city.trim() || null,
      });
      await queryClient.invalidateQueries({ queryKey: ["teams"] });
      await queryClient.invalidateQueries({ queryKey: ["me"] });
      setLastTeamId(team.id);
      navigate(`/t/${team.id}/services`, { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Не удалось создать команду");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-md">
      <Link
        to="/teams"
        className="mb-6 inline-flex min-h-11 items-center gap-2 text-[14px] font-semibold text-muted transition hover:text-ink"
      >
        <ArrowLeft width={18} height={18} />
        Назад к командам
      </Link>

      <header className="animate-riseIn">
        <Eyebrow>Новая команда</Eyebrow>
        <h1 className="mt-1 font-display text-3xl text-ink">Создать команду</h1>
        <p className="mt-1.5 text-[15px] text-muted">
          Вы станете владельцем и сможете пригласить участников
        </p>
      </header>

      <form onSubmit={(e) => void handleSubmit(e)} className="animate-riseIn mt-8 space-y-5">
        <label className="block">
          <span className="text-[14px] font-semibold text-ink">Название</span>
          <input
            required
            minLength={1}
            maxLength={120}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Например, Основная команда"
            className="mt-2 w-full rounded-2xl border border-line bg-card px-4 py-3.5 text-[16px] text-ink shadow-warm outline-none transition focus:border-ember focus:ring-2 focus:ring-emberSoft"
          />
        </label>

        <label className="block">
          <span className="text-[14px] font-semibold text-ink">Город</span>
          <input
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder="Необязательно"
            className="mt-2 w-full rounded-2xl border border-line bg-card px-4 py-3.5 text-[16px] text-ink shadow-warm outline-none transition focus:border-ember focus:ring-2 focus:ring-emberSoft"
          />
        </label>

        {error && (
          <p className="rounded-2xl bg-claretSoft px-4 py-3 text-[13px] text-claret">{error}</p>
        )}

        <div className="flex flex-col gap-3 pt-2 sm:flex-row">
          <button
            type="submit"
            disabled={loading || !name.trim()}
            className="min-h-11 flex-1 rounded-2xl bg-ink px-5 py-3.5 text-[15px] font-semibold text-paper shadow-warm transition active:scale-[0.98] disabled:opacity-50"
          >
            {loading ? "Создаём…" : "Создать"}
          </button>
          <Link
            to="/teams"
            className="flex min-h-11 flex-1 items-center justify-center rounded-2xl border border-line bg-card px-5 py-3.5 text-[15px] font-semibold text-ink transition active:scale-[0.98]"
          >
            Отмена
          </Link>
        </div>
      </form>
    </div>
  );
}
