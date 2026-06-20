import { useQuery } from "@tanstack/react-query";

import { songsApi } from "@/features/songs/api";
import type { SongVersionRead } from "@/features/songs/types";

export function useSongDetail(teamId: string | null, songId: string | null) {
  return useQuery({
    queryKey: ["teams", teamId, "songs", songId],
    queryFn: () => songsApi.detail(teamId!, songId!),
    enabled: Boolean(teamId && songId),
    staleTime: 1000 * 60 * 30,
  });
}

/** Основная ChordPro-версия песни или первая доступная. */
export function pickPrimaryVersion(versions: SongVersionRead[]): SongVersionRead | null {
  if (versions.length === 0) return null;
  return versions.find((v) => v.is_primary) ?? versions[0] ?? null;
}
