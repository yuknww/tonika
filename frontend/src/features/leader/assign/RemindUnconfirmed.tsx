import { useCallback, useState } from "react";

import { ToastBanner } from "@/components/ToastBanner";
import { Bell } from "@/design/icons";
import { useRemindUnconfirmed } from "@/features/leader/hooks";
import type { CoverageRead } from "@/features/leader/types";

interface RemindUnconfirmedProps {
  teamId: string;
  eventId: string;
  coverage: CoverageRead;
}

/** Блок «Не ответили» с кнопкой напоминания (без счётчиков явки). */
export function RemindUnconfirmed({ teamId, eventId, coverage }: RemindUnconfirmedProps) {
  const remindMutation = useRemindUnconfirmed();
  const [toast, setToast] = useState<string | null>(null);

  const dismissToast = useCallback(() => setToast(null), []);

  if (coverage.unconfirmed.length === 0) {
    return null;
  }

  const handleRemind = () => {
    remindMutation.mutate(
      { teamId, eventId },
      { onSuccess: () => setToast("Поставлено в очередь") },
    );
  };

  return (
    <section className="mt-6 rounded-4xl border border-line bg-card p-5 shadow-warm">
      {toast && <ToastBanner message={toast} onDismiss={dismissToast} />}

      <div className="flex items-center justify-between gap-3">
        <h2 className="inline-flex items-center gap-2 font-display text-xl text-ink">
          <Bell width={18} height={18} className="text-emberStrong" />
          Не ответили
        </h2>
        <span className="rounded-full bg-emberSoft px-2 py-0.5 text-[12px] font-bold text-emberStrong">
          {coverage.unconfirmed.length}
        </span>
      </div>
      <ul className="mt-3 space-y-1">
        {coverage.unconfirmed.map((name) => (
          <li
            key={name}
            className="rounded-2xl bg-paper px-3 py-2.5 text-[14px] font-semibold text-ink"
          >
            {name}
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={handleRemind}
        disabled={remindMutation.isPending}
        className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-ember px-4 py-3.5 text-[15px] font-semibold text-onAccent shadow-glow transition active:scale-[0.98] disabled:opacity-60"
      >
        <Bell width={17} height={17} />
        {remindMutation.isPending ? "Отправляем…" : "Напомнить не ответившим"}
      </button>
    </section>
  );
}
