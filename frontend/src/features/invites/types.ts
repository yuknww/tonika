/** Типы приглашений в команду. */

export interface InviteRead {
  id: string;
  token: string;
  access_level: string;
  suggested_team_role_id: string | null;
  is_multi_use: boolean;
  expires_at: string | null;
  created_at: string;
}

export interface InviteCreate {
  access_level?: string;
  suggested_team_role_id?: string | null;
  is_multi_use?: boolean;
  expires_at?: string | null;
  email?: string | null;
}
