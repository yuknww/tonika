import { useMemo } from "react";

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

  const currentPlan = usageQuery.data?.plan ?? null;
  const canManage = isOwner(activeTeam?.access_level ?? "");

  return <SubscriptionContent currentPlan={currentPlan} canManage={canManage} />;
}
