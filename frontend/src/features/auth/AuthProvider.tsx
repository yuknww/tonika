import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { authApi } from "@/features/auth/api";
import type { MeResponse, TokenPair, User } from "@/features/auth/types";
import {
  clearTokens,
  getAccessToken,
  getRefreshToken,
  setTokens,
} from "@/lib/tokens";

interface AuthContextValue {
  user: User | null;
  memberships: MeResponse["memberships"];
  isPlatformAdmin: boolean;
  isAuthenticated: boolean;
  isLoading: boolean;
  isError: boolean;
  login: (tokens: TokenPair) => Promise<void>;
  telegramLogin: (initData: string) => Promise<void>;
  devLogin: () => Promise<void>;
  demoLogin: () => Promise<void>;
  logout: () => Promise<void>;
  refetchMe: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [hasToken, setHasToken] = useState(() => Boolean(getAccessToken()));

  const meQuery = useQuery({
    queryKey: ["me"],
    queryFn: authApi.me,
    enabled: hasToken,
    retry: false,
  });

  useEffect(() => {
    if (meQuery.isError) {
      clearTokens();
      setHasToken(false);
    }
  }, [meQuery.isError]);

  const login = useCallback(
    async (tokens: TokenPair) => {
      setTokens(tokens.access_token, tokens.refresh_token);
      setHasToken(true);
      await queryClient.invalidateQueries({ queryKey: ["me"] });
    },
    [queryClient],
  );

  const devLogin = useCallback(async () => {
    const tokens = await authApi.devLogin();
    await login(tokens);
  }, [login]);

  const demoLogin = useCallback(async () => {
    const tokens = await authApi.demoLogin();
    await login(tokens);
  }, [login]);

  const telegramLogin = useCallback(
    async (initData: string) => {
      const tokens = await authApi.telegramLogin(initData);
      await login(tokens);
    },
    [login],
  );

  const logout = useCallback(async () => {
    const refresh = getRefreshToken();
    if (refresh) {
      try {
        await authApi.logout(refresh);
      } catch {
        // Выходим локально даже при ошибке сети.
      }
    }
    clearTokens();
    setHasToken(false);
    queryClient.clear();
  }, [queryClient]);

  const refetchMe = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: ["me"] });
  }, [queryClient]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user: meQuery.data?.user ?? null,
      memberships: meQuery.data?.memberships ?? [],
      isPlatformAdmin: meQuery.data?.is_platform_admin ?? false,
      isAuthenticated: hasToken && Boolean(meQuery.data),
      // Ждём /me: isLoading в v5 не покрывает pending без fetch — смотрим на отсутствие data
      isLoading: hasToken && !meQuery.data && !meQuery.isError,
      isError: meQuery.isError,
      login,
      telegramLogin,
      devLogin,
      demoLogin,
      logout,
      refetchMe,
    }),
    [
      hasToken,
      login,
      telegramLogin,
      devLogin,
      demoLogin,
      logout,
      refetchMe,
      meQuery.data,
      meQuery.isError,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth должен вызываться внутри AuthProvider");
  }
  return ctx;
}
