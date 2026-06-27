/** Тело PATCH /teams/{team_id}/members/{membership_id}. */

export interface MemberRoleUpdate {
  team_role_id: string;
  kind: "primary" | "secondary";
  can_substitute: boolean;
  is_available: boolean;
}

export interface MemberRolesUpdate {
  roles: MemberRoleUpdate[];
}

/** Локальное состояние редактора функций участника. */
export interface MemberRoleEditItem {
  team_role_id: string;
  name: string;
  can_substitute: boolean;
  is_available: boolean;
}
