/** Типы запросов редактора сет-листа. */

export interface SetlistItemCreate {
  song_id: string;
  key?: string | null;
  bpm?: number | null;
  leader_membership_id?: string | null;
  transition?: string | null;
  notes?: string | null;
}

export interface SetlistItemUpdate {
  key?: string | null;
  bpm?: number | null;
  leader_membership_id?: string | null;
  transition?: string | null;
  notes?: string | null;
}

export interface SetlistUpdate {
  notes?: string | null;
  is_published?: boolean;
}

export type MoveDirection = "up" | "down";
