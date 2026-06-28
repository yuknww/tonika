// Типизированный API-клиент с авторизацией и авто-refresh на 401.
// Формат ошибки совпадает с docs/architecture/api.md.

import {
  clearTokens,
  getAccessToken,
  getRefreshToken,
  setTokens,
} from "@/lib/tokens";

const API_BASE = import.meta.env.VITE_API_BASE ?? "/api/v1";

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details: unknown;
  };
}

export class ApiError extends Error {
  readonly code: string;
  readonly status: number;
  readonly details: unknown;

  constructor(status: number, body: ApiErrorBody) {
    super(body.error.message);
    this.name = "ApiError";
    this.status = status;
    this.code = body.error.code;
    this.details = body.error.details;
  }
}

interface TokenPairResponse {
  access_token: string;
  refresh_token: string;
}

let refreshPromise: Promise<boolean> | null = null;

function redirectToWelcome(): void {
  if (typeof window !== "undefined" && window.location.pathname !== "/welcome") {
    window.location.href = "/welcome";
  }
}

export async function refreshAccessToken(): Promise<boolean> {
  const refreshToken = getRefreshToken();
  if (!refreshToken) {
    clearTokens();
    redirectToWelcome();
    return false;
  }

  try {
    const response = await fetch(`${API_BASE}/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: refreshToken }),
    });

    if (!response.ok) {
      clearTokens();
      redirectToWelcome();
      return false;
    }

    const data = (await response.json()) as TokenPairResponse;
    setTokens(data.access_token, data.refresh_token);
    return true;
  } catch {
    clearTokens();
    redirectToWelcome();
    return false;
  }
}

async function ensureRefreshed(): Promise<boolean> {
  if (!refreshPromise) {
    refreshPromise = refreshAccessToken().finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
}

async function parseError(response: Response): Promise<ApiError> {
  let body: ApiErrorBody;
  try {
    body = (await response.json()) as ApiErrorBody;
  } catch {
    body = { error: { code: "unknown", message: response.statusText, details: null } };
  }
  return new ApiError(response.status, body);
}

async function request<T>(path: string, init?: RequestInit, retry = true): Promise<T> {
  const accessToken = getAccessToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(init?.headers as Record<string, string> | undefined),
  };

  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }

  const response = await fetch(`${API_BASE}${path}`, { ...init, headers });

  if (response.status === 401 && retry && getRefreshToken()) {
    const refreshed = await ensureRefreshed();
    if (refreshed) {
      return request<T>(path, init, false);
    }
    throw new ApiError(401, {
      error: { code: "unauthorized", message: "Сессия истекла", details: null },
    });
  }

  if (!response.ok) {
    throw await parseError(response);
  }

  if (response.status === 204) {
    return undefined as T;
  }
  return (await response.json()) as T;
}

export const api = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, data: unknown) =>
    request<T>(path, { method: "POST", body: JSON.stringify(data) }),
  patch: <T>(path: string, data: unknown) =>
    request<T>(path, { method: "PATCH", body: JSON.stringify(data) }),
  put: <T>(path: string, data: unknown) =>
    request<T>(path, { method: "PUT", body: JSON.stringify(data) }),
  delete: <T>(path: string) => request<T>(path, { method: "DELETE" }),
};
