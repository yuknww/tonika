import { Navigate } from "react-router-dom";

import { ScreenLoading } from "@/components/ScreenState";
import { useAuth } from "@/features/auth/AuthProvider";
import { resolveDefaultTeamId, useTeam } from "@/features/teams/TeamProvider";

/** Корневой редирект: последняя/первая команда или список команд. */
export function RootRedirect() {
  const { memberships, isLoading: authLoading } = useAuth();
  const { teams, isLoading: teamsLoading } = useTeam();

  if (authLoading || teamsLoading) {
    return (
      <div className="day-bg flex min-h-screen items-center justify-center">
        <ScreenLoading />
      </div>
    );
  }

  const teamId = resolveDefaultTeamId(teams, memberships);
  if (teamId) {
    return <Navigate to={`/t/${teamId}`} replace />;
  }

  return <Navigate to="/teams" replace />;
}
