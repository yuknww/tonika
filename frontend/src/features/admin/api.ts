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

export const adminApi = {
  listAccounts: (search?: string) => {
    const query = search ? `?search=${encodeURIComponent(search)}` : "";
    return api.get<AdminAccountList>(`/admin/accounts${query}`);
  },
  getAccount: (ownerUserId: string) =>
    api.get<AdminAccountDetail>(`/admin/accounts/${ownerUserId}`),
  grantPlan: (ownerUserId: string, body: AdminGrantPlanRequest) =>
    api.patch<AdminAccountDetail>(`/admin/accounts/${ownerUserId}/plan`, body),
};
