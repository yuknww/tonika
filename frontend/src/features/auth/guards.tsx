import { Navigate, Outlet, useLocation } from "react-router-dom";

import { ScreenLoading } from "@/components/ScreenState";
import { useAuth } from "@/features/auth/AuthProvider";
import { useTeam } from "@/features/teams/TeamProvider";

/** Требует авторизацию; иначе → /welcome. */
export function RequireAuth() {
  const { isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="day-bg flex min-h-screen items-center justify-center">
        <ScreenLoading label="Проверяем вход…" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/welcome" replace state={{ from: location.pathname }} />;
  }

  return <Outlet />;
}

/** Требует валидное членство в команде из URL; иначе → /teams. */
export function RequireTeamMembership() {
  const { isLoading: authLoading } = useAuth();
  const { teamId, hasMembership, isLoading: teamLoading } = useTeam();

  if (authLoading || teamLoading) {
    return (
      <div className="day-bg flex min-h-screen items-center justify-center">
        <ScreenLoading label="Загружаем команду…" />
      </div>
    );
  }

  if (teamId && !hasMembership) {
    return <Navigate to="/teams" replace />;
  }

  return <Outlet />;
}
