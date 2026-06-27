import { useState } from "react";

import { useCreateEventSeries } from "@/features/events/hooks";
import type { SeriesCreate } from "@/features/events/types";
import { ApiError } from "@/lib/api";
import { defaultServiceDatetimeLocal, datetimeLocalToIso } from "@/lib/datetimeLocal";

interface CreateSeriesFormProps {
  teamId: string;
  onSuccess?: (count: number) => void;
  onCancel?: () => void;
}

const inputCls =
  "mt-1.5 block min-h-11 w-full min-w-0 max-w-full rounded-2xl border border-line bg-paper px-3 text-[15px] text-ink";

/** Форма создания серии служений (leader+). */
export function CreateSeriesForm({ teamId, onSuccess, onCancel }: CreateSeriesFormProps) {
  const createSeries = useCreateEventSeries(teamId);
  const [title, setTitle] = useState("Воскресное служение");
  const [firstAt, setFirstAt] = useState(defaultServiceDatetimeLocal);
  const [intervalDays, setIntervalDays] = useState(7);
  const [count, setCount] = useState(4);
  const [location, setLocation] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async () => {
    setError(null);
    const payload: SeriesCreate = {
      title: title.trim(),
      type: "service",
      first_service_datetime: datetimeLocalToIso(firstAt),
      interval_days: intervalDays,
      count,
      location: location.trim() || null,
      soundcheck_offset_minutes: -80,
      rehearsal_offset_minutes: -2880,
    };

    try {
      const created = await createSeries.mutateAsync(payload);
      onSuccess?.(created.length);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Не удалось создать серию");
    }
  };

  return (
    <div className="grid min-w-0 gap-4">
      <p className="text-[13px] text-muted">
        Создаёт несколько служений с шагом в днях (без RRULE).
      </p>

      <label className="block">
        <span className="text-[13px] font-semibold text-inkSoft">Название</span>
        <input value={title} onChange={(e) => setTitle(e.target.value)} className={inputCls} />
      </label>

      <label className="block">
        <span className="text-[13px] font-semibold text-inkSoft">Первое служение</span>
        <input
          type="datetime-local"
          value={firstAt}
          onChange={(e) => setFirstAt(e.target.value)}
          className={inputCls}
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
            className={inputCls}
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
            className={inputCls}
          />
        </label>
      </div>

      <label className="block">
        <span className="text-[13px] font-semibold text-inkSoft">Место (необязательно)</span>
        <input value={location} onChange={(e) => setLocation(e.target.value)} className={inputCls} />
      </label>

      {error && (
        <p className="rounded-2xl bg-claretSoft px-3 py-2 text-[13px] text-claret">{error}</p>
      )}

      <div className="grid gap-2 sm:grid-cols-2">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="flex min-h-11 items-center justify-center rounded-2xl border border-line bg-card px-4 py-3 text-[15px] font-semibold text-inkSoft"
          >
            Назад
          </button>
        )}
        <button
          type="button"
          disabled={createSeries.isPending || !title.trim()}
          onClick={() => void handleSubmit()}
          className="flex min-h-11 items-center justify-center rounded-2xl bg-ember px-4 py-3 text-[15px] font-semibold text-white shadow-glow transition active:scale-[0.98] disabled:opacity-60 sm:col-span-1"
        >
          {createSeries.isPending ? "Создаём…" : `Создать ${count} служений`}
        </button>
      </div>
    </div>
  );
}
