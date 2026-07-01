/** Типы личного кросс-командного экрана `GET /me/home`. */

export interface MeEvent {
  event_id: string;
  team_id: string;
  team_name: string;
  title: string;
  type: string | null;
  /** Родительское служение (только для репетиции). */
  service_event_id: string | null;
  service_datetime: string;
  soundcheck_datetime: string | null;
  location: string | null;
  my_status: string;
  my_role_names: string[];
  song_count: number;
}

export interface MePending {
  assignment_id: string;
  event_id: string;
  team_id: string;
  team_name: string;
  title: string;
  type: string | null;
  service_datetime: string;
  soundcheck_datetime: string | null;
  my_role_names: string[];
  status: string;
}

export interface MeToLearn {
  material_id: string;
  song_id: string;
  song_title: string;
  team_id: string;
  team_name: string;
  kind: string;
  title: string;
  role_name: string | null;
  progress: string;
}

export interface MeHome {
  next_event: MeEvent | null;
  pending: MePending[];
  week: MeEvent[];
  to_learn: MeToLearn[];
}
