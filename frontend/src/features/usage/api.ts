import { api } from "@/lib/api";

export interface UsageRead {
  song_count: number;
  member_count: number;
  storage_bytes: number;
  moderator_count: number;
  plan: string;
  plan_status: string;
  plan_valid_until: string | null;
  limits: Record<string, number | null>;
  features: Record<string, boolean>;
}

export const usageApi = {
  get: (teamId: string) => api.get<UsageRead>(`/teams/${teamId}/usage`),
};
