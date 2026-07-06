import { useState } from "react";

import { BottomSheet } from "@/components/BottomSheet";
import { ScreenEmpty, ScreenError, ScreenLoading } from "@/components/ScreenState";
import { AdminUserRow } from "@/features/admin/AdminUserRow";
import { useAdminUsers } from "@/features/admin/hooks";

interface AdminUsersSheetProps {
  open: boolean;
  onClose: () => void;
}

/** Список зарегистрированных пользователей с поиском по имени. */
export function AdminUsersSheet({ open, onClose }: AdminUsersSheetProps) {
  const [search, setSearch] = useState("");
  const { data, isPending, isError, error, refetch } = useAdminUsers(search, open);

  return (
    <BottomSheet open={open} onClose={onClose} title="Пользователи">
      <input
        type="search"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Поиск по имени…"
        className="block min-h-11 w-full min-w-0 max-w-full rounded-2xl border border-line bg-paper px-4 text-[15px] text-ink shadow-warm placeholder:text-muted"
      />

      {isPending && <ScreenLoading label="Загружаем пользователей…" />}

      {isError && (
        <ScreenError
          title="Не удалось загрузить пользователей"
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
        <div className="mt-4">
          <ScreenEmpty
            title={search ? "Никого не нашли" : "Пока нет пользователей"}
            description={search ? "Попробуйте другой запрос." : "Пользователи появятся после регистрации."}
          />
        </div>
      )}

      {data && data.items.length > 0 && (
        <section className="mt-4 max-h-[50vh] overflow-y-auto rounded-4xl border border-line bg-card shadow-warm">
          <ul>
            {data.items.map((user, index) => (
              <AdminUserRow
                key={user.user_id}
                user={user}
                isLast={index === data.items.length - 1}
              />
            ))}
          </ul>
        </section>
      )}
    </BottomSheet>
  );
}
