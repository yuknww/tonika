export interface User {
  id: string;
  display_name: string;
  avatar_url: string | null;
  is_demo?: boolean;
}

export interface MembershipBrief {
  team_id: string;
  team_name: string;
  access_level: string;
  access_level_changed_at?: string | null;
}

export interface MeResponse {
  user: User;
  memberships: MembershipBrief[];
  is_platform_admin: boolean;
}

export interface TokenPair {
  access_token: string;
  refresh_token: string;
  token_type?: string;
  user: User;
}
