import { useState } from "react";

import { BottomSheet } from "@/components/BottomSheet";
import { useCreateEvent } from "@/features/events/hooks";
import type { EventCreate } from "@/features/events/types";
import { ApiError } from "@/lib/api";
import { defaultServiceDatetimeLocal, datetimeLocalToIso } from "@/lib/datetimeLocal";

interface RehearsalCreateSheetProps {
  teamId: string;
  /** Служение, к которому привязывается репетиция. */
  serviceEventId: string;
  /** Место по умолчанию (обычно берётся у служения). */
  defaultLocation?: string | null;
  open: boolean;
  onClose: () => void;
  onSuccess?: (rehearsalId: string) => void;
}

const inputCls =
  "mt-1.5 block min-h-11 w-full min-w-0 max-w-full rounded-2xl border border-line bg-paper px-3 text-[15px] text-ink shadow-warm";

/** Создание репетиции как отдельного события, связанного со служением. */
export function RehearsalCreateSheet({
  teamId,
  serviceEventId,
  defaultLocation,
  open,
  onClose,
  onSuccess,
}: RehearsalCreateSheetProps) {
  const createMutation = useCreateEvent(teamId);
  const [rehearsalAt, setRehearsalAt] = useState(defaultServiceDatetimeLocal);
  const [location, setLocation] = useState(defaultLocation ?? "");
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async () => {
    setError(null);
    const payload: EventCreate = {
      title: "Репетиция",
      type: "rehearsal",
      service_event_id: serviceEventId,
      service_datetime: datetimeLocalToIso(rehearsalAt),
      location: location.trim() || null,
    };
    try {
      const created = await createMutation.mutateAsync(payload);
      onSuccess?.(created.id);
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Не удалось создать репетицию");
    }
  };

  return (
    <BottomSheet open={open} onClose={onClose} title="Добавить репетицию">
      <div className="grid min-w-0 gap-4">
        <label className="block min-w-0">
          <span className="text-[13px] font-semibold text-inkSoft">Дата и время репетиции</span>
          <input
            type="datetime-local"
            value={rehearsalAt}
            onChange={(e) => setRehearsalAt(e.target.value)}
            className={inputCls}
          />
        </label>

        <label className="block min-w-0">
          <span className="text-[13px] font-semibold text-inkSoft">Место (необязательно)</span>
          <input
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            className={inputCls}
          />
        </label>

        {error && (
          <p className="rounded-2xl bg-claretSoft px-3 py-2 text-[13px] text-claret">{error}</p>
        )}

        <button
          type="button"
          disabled={createMutation.isPending}
          onClick={() => void handleSubmit()}
          className="flex min-h-11 items-center justify-center rounded-2xl bg-ember px-4 py-3 text-[15px] font-semibold text-onAccent shadow-glow transition active:scale-[0.98] disabled:opacity-60"
        >
          {createMutation.isPending ? "Создаём…" : "Создать репетицию"}
        </button>
      </div>
    </BottomSheet>
  );
}
