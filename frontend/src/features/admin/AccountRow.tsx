import type { AdminAccountSummary } from "@/features/admin/api";
import { PLAN_META, type PlanId } from "@/features/subscription/plans";
import { formatFullDate } from "@/lib/dates";

const PLAN_BADGE_STYLES: Record<string, string> = {
  free: "bg-paper text-muted",
  team: "bg-emberSoft text-emberStrong",
  pro: "bg-ink text-paper",
};

function planLabel(plan: string): string {
  return PLAN_META[plan as PlanId]?.name ?? plan;
}

interface AccountRowProps {
  account: AdminAccountSummary;
  isLast: boolean;
  onSelect: () => void;
}

/** Строка аккаунта в admin-панели: имя, команды, текущий тариф и срок. */
export function AccountRow({ account, isLast, onSelect }: AccountRowProps) {
  return (
    <li className={isLast ? "" : "border-b border-lineSoft"}>
      <button
        type="button"
        onClick={onSelect}
        className="flex min-h-[4.5rem] w-full items-center gap-4 p-4 text-left transition hover:bg-paper active:scale-[0.995]"
      >
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-paper font-display text-lg text-inkSoft">
          {account.display_name.charAt(0).toUpperCase()}
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="truncate font-semibold text-ink">{account.display_name}</p>
            <span
              className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                PLAN_BADGE_STYLES[account.plan] ?? "bg-paper text-muted"
              }`}
            >
              {planLabel(account.plan)}
            </span>
          </div>

          <p className="mt-1 truncate text-[13px] text-muted">
            {account.team_count === 0
              ? "Без команд"
              : account.team_names.join(", ") +
                (account.team_count > account.team_names.length
                  ? ` +${account.team_count - account.team_names.length}`
                  : "")}
          </p>

          {account.valid_until && (
            <p className="mt-1 text-[12px] text-muted">
              До {formatFullDate(account.valid_until)}
            </p>
          )}
        </div>
      </button>
    </li>
  );
}
