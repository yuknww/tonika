import { api } from "@/lib/api";

export interface PublicSetlistItemRead {
  position: number;
  song_title: string;
  song_artist: string | null;
  key: string | null;
  bpm: number | null;
  transition: string | null;
  notes: string | null;
}

export interface PublicSetlistRead {
  team_name: string;
  event_title: string;
  service_datetime: string;
  location: string | null;
  setlist_notes: string | null;
  items: PublicSetlistItemRead[];
}

export const publicSetlistApi = {
  get: (token: string) => api.get<PublicSetlistRead>(`/public/setlists/${token}`),
};

export function publicSetlistUrl(token: string): string {
  return `${window.location.origin}/public/setlists/${token}`;
}
