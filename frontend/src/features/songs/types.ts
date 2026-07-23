/** Типы песен, версий, источников и материалов (api.md §8–9). */

export interface SongRead {
  id: string;
  team_id: string;
  title: string;
  artist: string | null;
  language: string | null;
  original_key: string | null;
  default_key: string | null;
  bpm: number | null;
  meter: string | null;
  tags: string[];
  created_at: string;
  /** Песня заблокирована лимитом тарифа (доступны только N самых ранних). */
  locked?: boolean;
  /** Дата последнего прошедшего служения, где песня была в сет-листе. */
  last_sung_at?: string | null;
}

export interface SongVersionRead {
  id: string;
  song_id: string;
  key: string | null;
  content: string;
  notes: string | null;
  is_primary: boolean;
  created_at: string;
}

export interface SongSourceRead {
  id: string;
  song_id: string;
  type: string;
  url: string | null;
  title: string | null;
  artist: string | null;
  original_key: string | null;
  team_key: string | null;
  notes: string | null;
}

export interface SongDetailRead extends SongRead {
  versions: SongVersionRead[];
  sources: SongSourceRead[];
}

export interface SongCopyCreate {
  target_team_id: string;
}

export interface SongCreate {
  title: string;
  artist?: string | null;
  language?: string | null;
  original_key?: string | null;
  default_key?: string | null;
  bpm?: number | null;
  meter?: string | null;
  tags?: string[];
}

export interface SongUpdate {
  title?: string;
  artist?: string | null;
  language?: string | null;
  original_key?: string | null;
  default_key?: string | null;
  bpm?: number | null;
  meter?: string | null;
  tags?: string[] | null;
}

export interface SongVersionCreate {
  content: string;
  key?: string | null;
  notes?: string | null;
  is_primary?: boolean;
}

export interface SongSourceCreate {
  type?: string;
  url?: string | null;
  title?: string | null;
  artist?: string | null;
  original_key?: string | null;
  team_key?: string | null;
  notes?: string | null;
}

export interface SongSourceUpdate {
  type?: string;
  url?: string | null;
  title?: string | null;
  artist?: string | null;
  original_key?: string | null;
  team_key?: string | null;
  notes?: string | null;
}

export type MaterialProgressStatus = "not_opened" | "opened" | "viewed" | "done";

export interface MaterialRead {
  id: string;
  song_id: string;
  team_role_id: string | null;
  kind: string;
  url: string | null;
  file_id: string | null;
  title: string;
  note: string | null;
  created_at: string;
}

export interface MaterialWithProgressRead extends MaterialRead {
  progress: MaterialProgressStatus;
}

export interface MaterialCreate {
  kind: string;
  title: string;
  team_role_id?: string | null;
  url?: string | null;
  file_id?: string | null;
  note?: string | null;
}

export interface MaterialUpdate {
  title?: string;
  team_role_id?: string | null;
  url?: string | null;
  note?: string | null;
}

export interface ProgressUpdate {
  status: MaterialProgressStatus;
}

export interface ProgressRead {
  material_id: string;
  status: MaterialProgressStatus;
  updated_at: string;
}

export interface TeamRoleRead {
  id: string;
  name: string;
  is_default: boolean;
  sort_order: number;
}

export type SongsLibraryScope = "all" | "mine";
