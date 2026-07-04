import { Navigate, Outlet, useLocation } from "react-router-dom";

import { ScreenLoading, ScreenNoAccess } from "@/components/ScreenState";
import { useAuth } from "@/features/auth/AuthProvider";
import { useTeam } from "@/features/teams/TeamProvider";
import { isLeaderPlus, isSongEditorPlus } from "@/lib/accessLevel";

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

/** Требует song_editor+ в текущей команде. */
export function RequireSongEditor() {
  const { isLoading: authLoading } = useAuth();
  const { currentTeam, isLoading: teamLoading } = useTeam();

  if (authLoading || teamLoading) {
    return (
      <div className="day-bg flex min-h-screen items-center justify-center">
        <ScreenLoading label="Проверяем доступ…" />
      </div>
    );
  }

  if (!isSongEditorPlus(currentTeam?.access_level ?? "")) {
    return (
      <div className="day-bg flex min-h-screen items-center justify-center px-5">
        <ScreenNoAccess />
      </div>
    );
  }

  return <Outlet />;
}

/** Требует платформенного админа (межкомандный доступ к /admin/*); иначе — заглушка. */
export function RequirePlatformAdmin() {
  const { isLoading, isPlatformAdmin } = useAuth();

  if (isLoading) {
    return (
      <div className="day-bg flex min-h-screen items-center justify-center">
        <ScreenLoading label="Проверяем доступ…" />
      </div>
    );
  }

  if (!isPlatformAdmin) {
    return (
      <div className="day-bg flex min-h-screen items-center justify-center px-5">
        <ScreenNoAccess />
      </div>
    );
  }

  return <Outlet />;
}

/** Требует leader+ в текущей команде. */
export function RequireLeader() {
  const { isLoading: authLoading } = useAuth();
  const { currentTeam, isLoading: teamLoading } = useTeam();

  if (authLoading || teamLoading) {
    return (
      <div className="day-bg flex min-h-screen items-center justify-center">
        <ScreenLoading label="Проверяем доступ…" />
      </div>
    );
  }

  if (!isLeaderPlus(currentTeam?.access_level ?? "")) {
    return (
      <div className="day-bg flex min-h-screen items-center justify-center px-5">
        <ScreenNoAccess />
      </div>
    );
  }

  return <Outlet />;
}
