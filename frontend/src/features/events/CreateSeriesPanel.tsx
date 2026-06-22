import { useState } from "react";

import { ToastBanner } from "@/components/ToastBanner";
import { Eyebrow } from "@/design/ui";
import { useCreateEventSeries } from "@/features/events/hooks";
import type { SeriesCreate } from "@/features/events/types";
import { ApiError } from "@/lib/api";

interface CreateSeriesPanelProps {
  teamId: string;
}

const defaultDatetimeLocal = (): string => {
  const d = new Date();
  d.setMinutes(0, 0, 0);
  d.setHours(d.getHours() + 1);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:00`;
};

/** Форма создания серии служений (leader+). */
export function CreateSeriesPanel({ teamId }: CreateSeriesPanelProps) {
  const createSeries = useCreateEventSeries(teamId);
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("Воскресное служение");
  const [firstAt, setFirstAt] = useState(defaultDatetimeLocal);
  const [intervalDays, setIntervalDays] = useState(7);
  const [count, setCount] = useState(4);
  const [location, setLocation] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const handleSubmit = async () => {
    setError(null);
    const payload: SeriesCreate = {
      title: title.trim(),
      type: "service",
      first_service_datetime: new Date(firstAt).toISOString(),
      interval_days: intervalDays,
      count,
      location: location.trim() || null,
      soundcheck_offset_minutes: -80,
      rehearsal_offset_minutes: -2880,
    };

    try {
      const created = await createSeries.mutateAsync(payload);
      setToast(`Создано ${created.length} служений`);
      setOpen(false);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Не удалось создать серию");
    }
  };

  return (
    <section className="animate-riseIn mt-6 rounded-4xl border border-line bg-card p-5 shadow-warm">
      {toast && <ToastBanner message={toast} onDismiss={() => setToast(null)} />}

      <div className="flex items-start justify-between gap-3">
        <div>
          <Eyebrow>Серия служений</Eyebrow>
          <h2 className="mt-1 font-display text-xl text-ink">Повтор по расписанию</h2>
          <p className="mt-1 text-[13px] text-muted">
            Создаёт несколько служений с шагом в днях (без RRULE).
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="shrink-0 rounded-2xl border border-line bg-paper px-4 py-2 text-[13px] font-semibold text-ink transition hover:bg-emberSoft"
        >
          {open ? "Свернуть" : "Создать серию"}
        </button>
      </div>

      {open && (
        <div className="mt-5 grid gap-4">
          <label className="block">
            <span className="text-[13px] font-semibold text-inkSoft">Название</span>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1.5 flex min-h-11 w-full rounded-2xl border border-line bg-paper px-3 text-[15px] text-ink"
            />
          </label>

          <label className="block">
            <span className="text-[13px] font-semibold text-inkSoft">Первое служение</span>
            <input
              type="datetime-local"
              value={firstAt}
              onChange={(e) => setFirstAt(e.target.value)}
              className="mt-1.5 flex min-h-11 w-full rounded-2xl border border-line bg-paper px-3 text-[15px] text-ink"
            />
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="text-[13px] font-semibold text-inkSoft">Интервал (дней)</span>
              <input
                type="number"
                min={1}
                max={366}
                value={intervalDays}
                onChange={(e) => setIntervalDays(Number(e.target.value))}
                className="mt-1.5 flex min-h-11 w-full rounded-2xl border border-line bg-paper px-3 text-[15px] text-ink"
              />
            </label>
            <label className="block">
              <span className="text-[13px] font-semibold text-inkSoft">Количество</span>
              <input
                type="number"
                min={1}
                max={52}
                value={count}
                onChange={(e) => setCount(Number(e.target.value))}
                className="mt-1.5 flex min-h-11 w-full rounded-2xl border border-line bg-paper px-3 text-[15px] text-ink"
              />
            </label>
          </div>

          <label className="block">
            <span className="text-[13px] font-semibold text-inkSoft">Место (необязательно)</span>
            <input
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className="mt-1.5 flex min-h-11 w-full rounded-2xl border border-line bg-paper px-3 text-[15px] text-ink"
            />
          </label>

          {error && (
            <p className="rounded-2xl bg-claretSoft px-3 py-2 text-[13px] text-claret">{error}</p>
          )}

          <button
            type="button"
            disabled={createSeries.isPending || !title.trim()}
            onClick={() => void handleSubmit()}
            className="flex min-h-11 w-full items-center justify-center rounded-2xl bg-ember px-4 py-3 text-[15px] font-semibold text-white shadow-glow transition active:scale-[0.98] disabled:opacity-60"
          >
            {createSeries.isPending ? "Создаём…" : `Создать ${count} служений`}
          </button>
        </div>
      )}
    </section>
  );
}
