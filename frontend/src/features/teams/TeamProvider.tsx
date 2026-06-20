import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  type ReactNode,
} from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";

import { useAuth } from "@/features/auth/AuthProvider";
import { teamsApi } from "@/features/teams/api";
import type { TeamSummary } from "@/features/teams/types";
import { getLastTeamId, setLastTeamId } from "@/lib/tokens";

interface TeamContextValue {
  teamId: string | null;
  currentTeam: TeamSummary | null;
  teams: TeamSummary[];
  isLoading: boolean;
  isError: boolean;
  hasMembership: boolean;
  switchTeam: (id: string) => void;
  refetchTeams: () => void;
}

const TeamContext = createContext<TeamContextValue | null>(null);

export function TeamProvider({ children }: { children: ReactNode }) {
  const { teamId: routeTeamId } = useParams<{ teamId?: string }>();
  const navigate = useNavigate();
  const { memberships, isAuthenticated, isLoading: authLoading } = useAuth();

  const teamsQuery = useQuery({
    queryKey: ["teams"],
    queryFn: teamsApi.list,
    enabled: isAuthenticated,
  });

  const {
    data: teamsData,
    isPending: teamsPending,
    isError: teamsError,
    refetch: refetchTeams,
  } = teamsQuery;

  const teams = teamsData ?? [];

  const currentTeam = useMemo(() => {
    if (!routeTeamId) return null;
    return teams.find((t) => t.id === routeTeamId) ?? null;
  }, [routeTeamId, teams]);

  const hasMembership = useMemo(() => {
    if (!routeTeamId) return true;
    return memberships.some((m) => m.team_id === routeTeamId);
  }, [routeTeamId, memberships]);

  useEffect(() => {
    if (routeTeamId && hasMembership) {
      setLastTeamId(routeTeamId);
    }
  }, [routeTeamId, hasMembership]);

  const switchTeam = useCallback(
    (id: string) => {
      setLastTeamId(id);
      navigate(`/t/${id}/services`);
    },
    [navigate],
  );

  const value = useMemo<TeamContextValue>(
    () => ({
      teamId: routeTeamId ?? null,
      currentTeam,
      teams,
      isLoading: authLoading || (isAuthenticated && routeTeamId !== undefined && teamsPending),
      isError: teamsError,
      hasMembership,
      switchTeam,
      refetchTeams: () => {
        void refetchTeams();
      },
    }),
    [
      routeTeamId,
      currentTeam,
      teams,
      teamsPending,
      authLoading,
      teamsError,
      hasMembership,
      switchTeam,
      refetchTeams,
    ],
  );

  return <TeamContext.Provider value={value}>{children}</TeamContext.Provider>;
}

export function useTeam(): TeamContextValue {
  const ctx = useContext(TeamContext);
  if (!ctx) {
    throw new Error("useTeam должен вызываться внутри TeamProvider");
  }
  return ctx;
}

/** Первый доступный teamId: последняя команда или первая из списка. */
export function resolveDefaultTeamId(
  teams: TeamSummary[],
  memberships: { team_id: string }[],
): string | null {
  const last = getLastTeamId();
  if (last && memberships.some((m) => m.team_id === last)) {
    return last;
  }
  if (teams.length > 0) {
    return teams[0]?.id ?? null;
  }
  if (memberships.length > 0) {
    return memberships[0]?.team_id ?? null;
  }
  return null;
}
