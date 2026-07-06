import type { AdminUserSummary } from "@/features/admin/api";
import { formatFullDate } from "@/lib/dates";

function pluralTeams(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod100 >= 11 && mod100 <= 14) return `${count} команд`;
  if (mod10 === 1) return `${count} команда`;
  if (mod10 >= 2 && mod10 <= 4) return `${count} команды`;
  return `${count} команд`;
}

interface AdminUserRowProps {
  user: AdminUserSummary;
  isLast: boolean;
}

/** Строка пользователя в списке admin-панели. */
export function AdminUserRow({ user, isLast }: AdminUserRowProps) {
  return (
    <li className={isLast ? "" : "border-b border-lineSoft"}>
      <div className="flex min-h-[4.5rem] items-center gap-4 p-4">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-paper font-display text-lg text-inkSoft">
          {user.display_name.charAt(0).toUpperCase()}
        </span>

        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold text-ink">{user.display_name}</p>
          <p className="mt-1 text-[13px] text-muted">
            {user.membership_count === 0
              ? "Без команд"
              : pluralTeams(user.membership_count)}
          </p>
          <p className="mt-1 text-[12px] text-muted">
            С {formatFullDate(user.created_at)}
          </p>
        </div>
      </div>
    </li>
  );
}
