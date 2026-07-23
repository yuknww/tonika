export interface TeamSummary {
  id: string;
  name: string;
  city: string | null;
  access_level: string;
}

export interface TeamCreate {
  name: string;
  city?: string | null;
  type?: string | null;
}

export interface TeamUpdate {
  name?: string;
}

export interface TeamRead {
  id: string;
  name: string;
  city: string | null;
  type: string | null;
  created_at: string;
}

export interface InvitePreview {
  team: { name: string; city: string | null };
  suggested_access_level: string;
  suggested_team_role: { id: string; name: string } | null;
  invited_by: string | null;
}

export interface MembershipRead {
  id: string;
  team_id: string;
  user_id: string;
  access_level: string;
  is_active: boolean;
  joined_at: string;
}
