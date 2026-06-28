import { api } from "@/lib/api";

export interface UsageRead {
  song_count: number;
  member_count: number;
  storage_bytes: number;
  moderator_count: number;
  plan: string;
  limits: Record<string, number | null>;
  features: Record<string, boolean>;
}

export const usageApi = {
  get: (teamId: string) => api.get<UsageRead>(`/teams/${teamId}/usage`),
};
