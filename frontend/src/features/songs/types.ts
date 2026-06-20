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

export interface SongDetailRead {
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
  versions: SongVersionRead[];
  sources: SongSourceRead[];
}
