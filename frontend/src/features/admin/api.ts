import { api } from "@/lib/api";

export interface AdminTeamBrief {
  team_id: string;
  name: string;
}

export interface AdminAccountSummary {
  owner_user_id: string;
  display_name: string;
  avatar_url: string | null;
  plan: string;
  status: string;
  valid_until: string | null;
  team_count: number;
  team_names: string[];
}

export interface AdminAccountList {
  items: AdminAccountSummary[];
  total: number;
}

export interface AdminAccountDetail extends AdminAccountSummary {
  teams: AdminTeamBrief[];
}

export interface AdminGrantPlanRequest {
  plan: string;
  days?: number | null;
}

export interface AdminPlatformStats {
  users_total: number;
  teams_total: number;
  songs_total: number;
  events_total: number;
}

export interface AdminUserSummary {
  user_id: string;
  display_name: string;
  avatar_url: string | null;
  membership_count: number;
  created_at: string;
}

export interface AdminUserList {
  items: AdminUserSummary[];
  total: number;
}

export const adminApi = {
  getStats: () => api.get<AdminPlatformStats>("/admin/stats"),
  listUsers: (search?: string) => {
    const query = search ? `?search=${encodeURIComponent(search)}` : "";
    return api.get<AdminUserList>(`/admin/users${query}`);
  },
  listAccounts: (search?: string) => {
    const query = search ? `?search=${encodeURIComponent(search)}` : "";
    return api.get<AdminAccountList>(`/admin/accounts${query}`);
  },
  getAccount: (ownerUserId: string) =>
    api.get<AdminAccountDetail>(`/admin/accounts/${ownerUserId}`),
  grantPlan: (ownerUserId: string, body: AdminGrantPlanRequest) =>
    api.patch<AdminAccountDetail>(`/admin/accounts/${ownerUserId}/plan`, body),
};
