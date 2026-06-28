import type { PrepViewPreset } from "@/features/prepare/types";

export interface LiveRoleHint {
  team_role_id: string | null;
  title: string;
  note: string | null;
}

export interface LiveSong {
  setlist_item_id: string;
  song_id: string;
  position: number;
  title: string;
  artist: string | null;
  key: string | null;
  bpm: number | null;
  transition: string | null;
  item_notes: string | null;
  content: string | null;
  hints: LiveRoleHint[];
  prep_view_preset: PrepViewPreset;
  section_notes: Array<{
    section_index: number;
    section_title: string;
    note: string;
    updated_at: string;
  }>;
}

export interface LiveResponse {
  event_id: string;
  title: string;
  service_datetime: string;
  setlist_notes: string | null;
  my_role_ids: string[];
  songs: LiveSong[];
}
