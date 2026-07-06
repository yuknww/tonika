import { useState, type ReactNode } from "react";

import { ScreenError } from "@/components/ScreenState";
import { ChevronGo } from "@/design/ui";
import { Calendar, Home, Music, User } from "@/design/icons";
import type { AdminPlatformStats } from "@/features/admin/api";
import { AdminUsersSheet } from "@/features/admin/AdminUsersSheet";
import { useAdminStats } from "@/features/admin/hooks";

interface StatCardProps {
  label: string;
  value: number;
  icon: ReactNode;
  onClick?: () => void;
}

function StatCard({ label, value, icon, onClick }: StatCardProps) {
  const content = (
    <>
      <div className="flex items-start justify-between gap-2">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-paper text-inkSoft">
          {icon}
        </span>
        {onClick && <ChevronGo />}
      </div>
      <p className="mt-3 font-display text-3xl text-ink">{value}</p>
      <p className="mt-1 text-[13px] text-muted">{label}</p>
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="rounded-4xl border border-line bg-card p-4 text-left shadow-warm transition hover:bg-paper active:scale-[0.99]"
      >
        {content}
      </button>
    );
  }

  return (
    <div className="rounded-4xl border border-line bg-card p-4 shadow-warm">
      {content}
    </div>
  );
}

function StatsSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-3">
      {Array.from({ length: 4 }).map((_, index) => (
        <div
          key={index}
          className="animate-pulse rounded-4xl border border-line bg-card p-4 shadow-warm"
        >
          <div className="h-10 w-10 rounded-2xl bg-paper" />
          <div className="mt-3 h-8 w-16 rounded-lg bg-paper" />
          <div className="mt-2 h-4 w-24 rounded-lg bg-paper" />
        </div>
      ))}
    </div>
  );
}

function StatsContent({ stats, onUsersClick }: { stats: AdminPlatformStats; onUsersClick: () => void }) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <StatCard
        label="Пользователи"
        value={stats.users_total}
        icon={<User width={20} height={20} />}
        onClick={onUsersClick}
      />
      <StatCard
        label="Команды"
        value={stats.teams_total}
        icon={<Home width={20} height={20} />}
      />
      <StatCard
        label="Песни"
        value={stats.songs_total}
        icon={<Music width={20} height={20} />}
      />
      <StatCard
        label="Служения"
        value={stats.events_total}
        icon={<Calendar width={20} height={20} />}
      />
    </div>
  );
}

/** Сетка сводных счётчиков платформы для admin-панели. */
export function AdminStatsGrid() {
  const [usersOpen, setUsersOpen] = useState(false);
  const { data, isPending, isError, error, refetch } = useAdminStats();

  return (
    <section className="animate-riseIn mt-5">
      {isPending && <StatsSkeleton />}

      {isError && (
        <ScreenError
          title="Не удалось загрузить сводку"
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

      {data && <StatsContent stats={data} onUsersClick={() => setUsersOpen(true)} />}

      <AdminUsersSheet open={usersOpen} onClose={() => setUsersOpen(false)} />
    </section>
  );
}
