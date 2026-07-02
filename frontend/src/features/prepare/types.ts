import type { MaterialProgressStatus } from "@/features/songs/types";

export type SongPrepStatus = "ready" | "in_progress" | "not_started";
export type PrepViewPreset = "full" | "lyrics" | "chords" | "structure";

export interface PrepareEventRead {
  event_id: string;
  title: string;
  service_datetime: string;
  soundcheck_datetime: string | null;
  rehearsal_datetime: string | null;
  my_role_ids: string[];
  my_role_names: string[];
}

export interface PrepareSummaryRead {
  songs_total: number;
  songs_ready: number;
}

export interface PrepareSongRead {
  song_id: string;
  title: string;
  key: string | null;
  position: number;
  prep_status: SongPrepStatus;
}

export interface PrepareRead {
  event: PrepareEventRead;
  summary: PrepareSummaryRead;
  songs: PrepareSongRead[];
}

export interface PrepareMaterialRead {
  id: string;
  kind: string;
  title: string;
  url: string | null;
  file_id: string | null;
  note: string | null;
  team_role_id: string | null;
  progress: MaterialProgressStatus;
}

export interface SectionNoteRead {
  section_index: number;
  section_title: string;
  note: string;
  updated_at: string;
}

export interface PrepareSongDetailRead {
  song_id: string;
  title: string;
  key: string | null;
  position: number;
  prep_status: SongPrepStatus;
  prep_view_preset: PrepViewPreset;
  materials: PrepareMaterialRead[];
  section_notes: SectionNoteRead[];
}

export interface PrepStatusUpdate {
  status: "ready" | "in_progress";
}

export interface SongPrefsUpdate {
  prep_view_preset: PrepViewPreset;
}

export interface SectionNoteUpsert {
  section_title: string;
  note: string;
}

export interface SongPrepContextActiveEventRead {
  event_id: string;
  title: string;
  service_datetime: string;
  key: string | null;
  prep_status: SongPrepStatus;
  materials: PrepareMaterialRead[];
}

export interface SongPrepContextRead {
  prep_view_preset: PrepViewPreset;
  section_notes: SectionNoteRead[];
  active_event: SongPrepContextActiveEventRead | null;
}
