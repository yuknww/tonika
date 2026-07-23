/** Типы событий, назначений и сет-листа. */

export interface EventRead {
  id: string;
  team_id: string;
  series_id: string | null;
  /** Родительское служение (только для репетиции). */
  service_event_id: string | null;
  title: string;
  type: string | null;
  service_datetime: string;
  soundcheck_datetime: string | null;
  location: string | null;
  notes: string | null;
  created_at: string;
}

export interface AssignmentRoleRead {
  id: string;
  team_role_id: string;
}

export interface AssignmentRead {
  id: string;
  event_id: string;
  membership_id: string;
  status: string;
  comment: string | null;
  responded_at: string | null;
  roles: AssignmentRoleRead[];
}

export interface EventDetailRead extends EventRead {
  assignments: AssignmentRead[];
}

export interface SetlistItemRead {
  id: string;
  setlist_id: string;
  song_id: string;
  position: number;
  key: string | null;
  bpm: number | null;
  transition: string | null;
  notes: string | null;
}

export interface SetlistRead {
  id: string;
  event_id: string;
  notes: string | null;
  is_published: boolean;
  public_token: string | null;
  updated_at: string;
  items: SetlistItemRead[];
}

export interface TeamRoleRead {
  id: string;
  name: string;
  is_default: boolean;
  sort_order: number;
}

export interface MemberRead {
  membership_id: string;
  user_id: string;
  display_name: string;
  avatar_url: string | null;
  access_level: string;
  is_active: boolean;
  last_served_at: string | null;
  roles: { team_role_id: string; name: string; kind: string; can_substitute: boolean; is_available: boolean }[];
}

export interface SongRead {
  id: string;
  team_id: string;
  title: string;
  artist: string | null;
  default_key: string | null;
  /** Дата последнего прошедшего служения, где песня была в сет-листе. */
  last_sung_at?: string | null;
}

export type ServicesScope = "all" | "mine" | "rehearsals";

/** Фильтр по времени на экране «Служения». */
export type ServicesTimeRange = "upcoming" | "past";

/** Тело POST /teams/:id/events */
export interface EventCreate {
  title: string;
  type?: string | null;
  /** Родительское служение — обязательно для репетиции. */
  service_event_id?: string | null;
  service_datetime: string;
  soundcheck_datetime?: string | null;
  location?: string | null;
  notes?: string | null;
}

/** Тело PATCH /teams/:id/events/:eventId */
export type EventUpdate = Partial<EventCreate>;

/** Тело POST /teams/:id/events/series */
export interface SeriesCreate {
  title: string;
  type?: string | null;
  first_service_datetime: string;
  interval_days?: number;
  count: number;
  location?: string | null;
  soundcheck_offset_minutes?: number | null;
}
