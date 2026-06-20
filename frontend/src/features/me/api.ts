import type { MeHome } from "@/features/me/types";
import { api } from "@/lib/api";

export const meApi = {
  home: () => api.get<MeHome>("/me/home"),
};
