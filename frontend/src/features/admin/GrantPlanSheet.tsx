import { useEffect, useState } from "react";

import { BottomSheet } from "@/components/BottomSheet";
import type { AdminAccountSummary } from "@/features/admin/api";
import { useGrantPlan } from "@/features/admin/hooks";
import { PLAN_META, PLANS, type PlanId } from "@/features/subscription/plans";
import { formatFullDate } from "@/lib/dates";

const DEFAULT_DAYS = 60;
const MAX_DAYS = 3650;

interface GrantPlanSheetProps {
  account: AdminAccountSummary | null;
  onClose: () => void;
}

/** Панель выдачи тарифа: выбор плана + срок в днях, минимум шагов. */
export function GrantPlanSheet({ account, onClose }: GrantPlanSheetProps) {
  const [plan, setPlan] = useState<PlanId>("team");
  const [days, setDays] = useState(String(DEFAULT_DAYS));
  const mutation = useGrantPlan();

  const ownerUserId = account?.owner_user_id;
  useEffect(() => {
    if (account) {
      setPlan((account.plan as PlanId) ?? "free");
      setDays(String(DEFAULT_DAYS));
      mutation.reset();
    }
    // Пересоздаём форму только при смене выбранного аккаунта, не при каждом рефетче.
  }, [ownerUserId]);

  if (!account) return null;

  const isFree = plan === "free";
  const trimmedDays = days.trim();
  // Пустое поле — без ограничения по сроку (valid_until = null на backend).
  const daysNumber = trimmedDays === "" ? null : Number(trimmedDays);
  const daysValid =
    isFree ||
    daysNumber === null ||
    (Number.isFinite(daysNumber) && daysNumber > 0 && daysNumber <= MAX_DAYS);

  const handleSave = () => {
    mutation.mutate(
      {
        ownerUserId: account.owner_user_id,
        body: { plan, days: isFree ? null : daysNumber },
      },
      { onSuccess: onClose },
    );
  };

  return (
    <BottomSheet open onClose={onClose} title={`Тариф — ${account.display_name}`}>
      <p className="text-[13px] text-muted">
        Сейчас: {PLAN_META[account.plan as PlanId]?.name ?? account.plan}
        {account.valid_until && ` · до ${formatFullDate(account.valid_until)}`}
      </p>

      <div className="mt-4 grid grid-cols-3 gap-2">
        {PLANS.map((option) => {
          const active = plan === option.id;
          return (
            <button
              key={option.id}
              type="button"
              onClick={() => setPlan(option.id)}
              className={`min-h-11 rounded-2xl border px-2 py-2.5 text-[14px] font-semibold transition active:scale-95 ${
                active
                  ? "border-ink bg-ink text-paper shadow-warm"
                  : "border-line bg-paper text-inkSoft hover:bg-card"
              }`}
            >
              {option.name}
            </button>
          );
        })}
      </div>

      {!isFree && (
        <label className="mt-4 block min-w-0">
          <span className="text-[13px] font-semibold text-inkSoft">Срок (дней)</span>
          <input
            type="number"
            min={1}
            max={MAX_DAYS}
            value={days}
            onChange={(e) => setDays(e.target.value)}
            className="mt-1.5 block min-h-11 w-full min-w-0 max-w-full rounded-2xl border border-line bg-paper px-3 text-[15px] text-ink"
          />
          <span className="mt-1 block text-[12px] text-muted">Пусто — без ограничения по сроку</span>
        </label>
      )}

      {mutation.isError && (
        <p className="mt-3 text-[13px] text-claret">
          Не удалось сохранить: {mutation.error?.message}
        </p>
      )}

      <div className="mt-5 flex gap-2">
        <button
          type="button"
          onClick={onClose}
          className="min-h-11 flex-1 rounded-2xl border border-line px-4 text-[15px] font-semibold text-inkSoft transition active:scale-[0.98]"
        >
          Отмена
        </button>
        <button
          type="button"
          disabled={!daysValid || mutation.isPending}
          onClick={handleSave}
          className="min-h-11 flex-1 rounded-2xl bg-ember px-4 text-[15px] font-semibold text-onAccent shadow-glow transition active:scale-[0.98] disabled:opacity-50"
        >
          {mutation.isPending ? "Сохраняем…" : "Сохранить"}
        </button>
      </div>
    </BottomSheet>
  );
}
