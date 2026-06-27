const ACCESS_KEY = "tonika_access_token";
const REFRESH_KEY = "tonika_refresh_token";
const LAST_TEAM_KEY = "tonika_last_team_id";

export function getAccessToken(): string | null {
  return localStorage.getItem(ACCESS_KEY);
}

export function getRefreshToken(): string | null {
  return localStorage.getItem(REFRESH_KEY);
}

export function setTokens(access: string, refresh: string): void {
  localStorage.setItem(ACCESS_KEY, access);
  localStorage.setItem(REFRESH_KEY, refresh);
}

export function clearTokens(): void {
  localStorage.removeItem(ACCESS_KEY);
  localStorage.removeItem(REFRESH_KEY);
}

export function getLastTeamId(): string | null {
  return localStorage.getItem(LAST_TEAM_KEY);
}

export function setLastTeamId(teamId: string): void {
  localStorage.setItem(LAST_TEAM_KEY, teamId);
}

export function clearLastTeamId(): void {
  localStorage.removeItem(LAST_TEAM_KEY);
}
