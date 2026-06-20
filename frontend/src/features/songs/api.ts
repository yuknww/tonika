import type { SongDetailRead } from "@/features/songs/types";
import { api } from "@/lib/api";

export const songsApi = {
  detail: (teamId: string, songId: string) =>
    api.get<SongDetailRead>(`/teams/${teamId}/songs/${songId}`),
};
