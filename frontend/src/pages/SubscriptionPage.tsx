import { useMemo } from "react";

import { ScreenError, ScreenLoading } from "@/components/ScreenState";
import { SubscriptionContent } from "@/features/subscription/SubscriptionContent";
import { useTeam } from "@/features/teams/TeamProvider";
import { useTeamUsage } from "@/features/usage/hooks";
import { isOwner } from "@/lib/accessLevel";
import { getLastTeamId } from "@/lib/tokens";

export function SubscriptionPage() {
  const { teams } = useTeam();

  const activeTeamId = useMemo(() => {
    const last = getLastTeamId();
    if (last && teams.some((t) => t.id === last)) return last;
    return teams[0]?.id ?? null;
  }, [teams]);

  const activeTeam = teams.find((t) => t.id === activeTeamId);
  const usageQuery = useTeamUsage(activeTeamId);
  const canManage = isOwner(activeTeam?.access_level ?? "");

  if (activeTeamId && usageQuery.isPending) {
    return <ScreenLoading label="Загружаем тариф…" />;
  }

  if (activeTeamId && usageQuery.isError) {
    return (
      <ScreenError
        title="Не удалось загрузить тариф"
        description={usageQuery.error?.message}
        action={
          <button
            type="button"
            onClick={() => void usageQuery.refetch()}
            className="rounded-2xl bg-ink px-5 py-2.5 text-[14px] font-semibold text-paper"
          >
            Повторить
          </button>
        }
      />
    );
  }

  return (
    <SubscriptionContent usage={usageQuery.data ?? null} canManage={canManage} />
  );
}
