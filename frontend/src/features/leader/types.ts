/** Типы экрана лидера: явка, замены, leader-home, состав служения. */

import type { EventRead } from "@/features/events/types";

export interface CoverageAssignmentRead {
  assignment_id: string;
  membership_id: string;
  display_name: string;
  status: string;
  comment: string | null;
  role_ids: string[];
  role_names: string[];
}

export interface RoleCoverageRead {
  team_role_id: string;
  name: string;
  assigned_count: number;
  confirmed_count: number;
  required_count: number;
  is_closed: boolean;
}

export interface CoverageRead {
  event_id: string;
  counts: Record<string, number>;
  assignments: CoverageAssignmentRead[];
  roles: RoleCoverageRead[];
  unconfirmed: string[];
}

export interface LeaderHomeRead {
  event: EventRead | null;
  coverage: CoverageRead | null;
}

export interface SubstituteRead {
  membership_id: string;
  display_name: string;
  last_served_at: string | null;
  role_names: string[];
}

export interface CompositionRoleRead {
  team_role_id: string;
  name: string;
  required_count: number;
}

export interface EventCompositionRead {
  event_id: string;
  is_custom: boolean;
  roles: CompositionRoleRead[];
}

export interface CompositionRoleUpdate {
  team_role_id: string;
  required_count: number;
}

export interface EventCompositionUpdate {
  roles: CompositionRoleUpdate[];
}
