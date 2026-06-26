import { api } from "@/lib/api";
import type { MeResponse, TokenPair } from "@/features/auth/types";

export const authApi = {
  devLogin: () => api.post<TokenPair>("/auth/dev-login", {}),
  telegramLogin: (initData: string) =>
    api.post<TokenPair>("/auth/telegram", { init_data: initData }),
  telegramConfig: () => api.get<{ bot_username: string | null; bot_id: number | null }>("/auth/telegram-config"),
  logout: (refreshToken: string) => api.post<void>("/auth/logout", { refresh_token: refreshToken }),
  me: () => api.get<MeResponse>("/me"),
};
