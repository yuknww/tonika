import { useState } from "react";

import { ScreenEmpty, ScreenError, ScreenLoading } from "@/components/ScreenState";
import { Eyebrow } from "@/design/ui";
import { AccountRow } from "@/features/admin/AccountRow";
import { AdminStatsGrid } from "@/features/admin/AdminStatsGrid";
import type { AdminAccountSummary } from "@/features/admin/api";
import { useAdminAccounts } from "@/features/admin/hooks";
import { GrantPlanSheet } from "@/features/admin/GrantPlanSheet";

/** Admin-панель: сводка платформы и список аккаунтов → клик → выдача тарифа. */
export function AdminAccountsContent() {
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<AdminAccountSummary | null>(null);
  const { data, isPending, isError, error, refetch } = useAdminAccounts(search);

  return (
    <>
      <header className="animate-riseIn">
        <Eyebrow>Admin-панель</Eyebrow>
        <h1 className="mt-1 font-display text-3xl text-ink md:text-4xl">Обзор</h1>
        <p className="mt-1 text-[14px] text-muted">Сводка платформы и управление тарифами</p>
      </header>

      <AdminStatsGrid />

      <div className="animate-riseIn mt-8">
        <Eyebrow>Аккаунты</Eyebrow>
        <p className="mt-1 text-[14px] text-muted">Тариф и срок действия по владельцам команд</p>
      </div>

      <div className="animate-riseIn mt-5">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Поиск по имени…"
          className="block min-h-11 w-full min-w-0 max-w-full rounded-2xl border border-line bg-card px-4 text-[15px] text-ink shadow-warm placeholder:text-muted"
        />
      </div>

      {isPending && <ScreenLoading label="Загружаем аккаунты…" />}

      {isError && (
        <ScreenError
          title="Не удалось загрузить аккаунты"
          description={error?.message}
          action={
            <button
              type="button"
              onClick={() => void refetch()}
              className="rounded-2xl bg-ink px-5 py-2.5 text-[14px] font-semibold text-paper"
            >
              Повторить
            </button>
          }
        />
      )}

      {data && data.items.length === 0 && (
        <div className="mt-6">
          <ScreenEmpty
            title={search ? "Никого не нашли" : "Пока нет аккаунтов"}
            description={search ? "Попробуйте другой запрос." : "Аккаунты появятся, когда кто-то создаст команду."}
          />
        </div>
      )}

      {data && data.items.length > 0 && (
        <section className="animate-riseIn mt-5 overflow-hidden rounded-4xl border border-line bg-card shadow-warm">
          <ul>
            {data.items.map((account, index) => (
              <AccountRow
                key={account.owner_user_id}
                account={account}
                isLast={index === data.items.length - 1}
                onSelect={() => setSelected(account)}
              />
            ))}
          </ul>
        </section>
      )}

      <GrantPlanSheet account={selected} onClose={() => setSelected(null)} />
    </>
  );
}
