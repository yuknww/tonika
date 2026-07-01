import { api } from "@/lib/api";
import type { MeResponse, TokenPair } from "@/features/auth/types";

export interface AuthConfig {
  bot_username: string | null;
  bot_id: number | null;
  demo_enabled: boolean;
}

export const authApi = {
  devLogin: () => api.post<TokenPair>("/auth/dev-login", {}),
  demoLogin: () => api.post<TokenPair>("/auth/demo-login", {}),
  telegramLogin: (initData: string) =>
    api.post<TokenPair>("/auth/telegram", { init_data: initData }),
  telegramConfig: () => api.get<AuthConfig>("/auth/telegram-config"),
  logout: (refreshToken: string) => api.post<void>("/auth/logout", { refresh_token: refreshToken }),
  me: () => api.get<MeResponse>("/me"),
};
