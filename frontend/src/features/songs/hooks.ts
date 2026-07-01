import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useMemo } from "react";

import { songsApi } from "@/features/songs/api";
import type {
  MaterialCreate,
  MaterialProgressStatus,
  MaterialUpdate,
  MaterialWithProgressRead,
  ProgressUpdate,
  SongCopyCreate,
  SongCreate,
  SongRead,
  SongUpdate,
  SongVersionCreate,
  SongVersionRead,
  SongsLibraryScope,
} from "@/features/songs/types";
import { useMeHome } from "@/features/me/hooks";

export const songKeys = {
  list: (teamId: string) => ["teams", teamId, "songs"] as const,
  detail: (teamId: string, songId: string) => ["teams", teamId, "songs", songId] as const,
  materials: (teamId: string, songId: string) =>
    ["teams", teamId, "songs", songId, "materials"] as const,
  myMaterials: (teamId: string, songId: string) =>
    ["teams", teamId, "songs", songId, "materials", "mine"] as const,
  roles: (teamId: string) => ["teams", teamId, "roles"] as const,
};

/** Сбрасывает кэш списка и (опционально) деталей песни после сохранения. */
export function invalidateSongCaches(
  queryClient: QueryClient,
  teamId: string,
  songId?: string,
): void {
  void queryClient.invalidateQueries({ queryKey: ["teams", teamId, "songs"] });
  if (!songId) return;
  void queryClient.invalidateQueries({ queryKey: songKeys.detail(teamId, songId) });
  void queryClient.invalidateQueries({ queryKey: songKeys.materials(teamId, songId) });
  void queryClient.invalidateQueries({ queryKey: songKeys.myMaterials(teamId, songId) });
}

export function useSongList(teamId: string | null) {
  return useQuery({
    queryKey: songKeys.list(teamId ?? ""),
    queryFn: () => songsApi.list(teamId!),
    enabled: Boolean(teamId),
  });
}

export function useSongDetail(teamId: string | null, songId: string | null) {
  return useQuery({
    queryKey: songKeys.detail(teamId ?? "", songId ?? ""),
    queryFn: () => songsApi.detail(teamId!, songId!),
    enabled: Boolean(teamId && songId && songId !== "new"),
  });
}

export function useSongMaterials(
  teamId: string | null,
  songId: string | null,
  canViewAll: boolean,
) {
  return useQuery({
    queryKey: canViewAll
      ? songKeys.materials(teamId ?? "", songId ?? "")
      : songKeys.myMaterials(teamId ?? "", songId ?? ""),
    queryFn: () =>
      canViewAll
        ? songsApi.materials(teamId!, songId!)
        : songsApi.myMaterials(teamId!, songId!),
    enabled: Boolean(teamId && songId && songId !== "new"),
  });
}

export function useTeamRoles(teamId: string | null) {
  return useQuery({
    queryKey: songKeys.roles(teamId ?? ""),
    queryFn: () => songsApi.roles(teamId!),
    enabled: Boolean(teamId),
  });
}

export function useMySongIds(teamId: string | null): Set<string> {
  const homeQuery = useMeHome();
  return useMemo(() => {
    const ids = new Set<string>();
    if (!teamId || !homeQuery.data) return ids;
    for (const item of homeQuery.data.to_learn) {
      if (item.team_id === teamId) {
        ids.add(item.song_id);
      }
    }
    return ids;
  }, [teamId, homeQuery.data]);
}

/** Счётчики разборов по песням команды (из блока to_learn на Главной). */
export function useToLearnCountsBySong(
  teamId: string | null,
): Map<string, { total: number; unopened: number }> {
  const homeQuery = useMeHome();
  return useMemo(() => {
    const map = new Map<string, { total: number; unopened: number }>();
    if (!teamId || !homeQuery.data) return map;

    for (const item of homeQuery.data.to_learn) {
      if (item.team_id !== teamId) continue;
      const current = map.get(item.song_id) ?? { total: 0, unopened: 0 };
      current.total += 1;
      if (item.progress === "not_opened") {
        current.unopened += 1;
      }
      map.set(item.song_id, current);
    }
    return map;
  }, [teamId, homeQuery.data]);
}

export function useCreateSong(teamId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: SongCreate) => songsApi.create(teamId, data),
    onSuccess: () => {
      invalidateSongCaches(queryClient, teamId);
    },
  });
}

export function useUpdateSong(teamId: string, songId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: SongUpdate) => songsApi.update(teamId, songId, data),
    onSuccess: () => {
      invalidateSongCaches(queryClient, teamId, songId);
    },
  });
}

export function useDeleteSong(teamId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (songId: string) => songsApi.delete(teamId, songId),
    onSuccess: () => {
      invalidateSongCaches(queryClient, teamId);
    },
  });
}

export function useCopySong(teamId: string, songId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: SongCopyCreate) => songsApi.copy(teamId, songId, data),
    onSuccess: (created) => {
      void queryClient.invalidateQueries({ queryKey: ["teams", teamId, "songs"] });
      void queryClient.invalidateQueries({ queryKey: ["teams", created.team_id, "songs"] });
      void queryClient.invalidateQueries({ queryKey: ["teams", created.team_id, "usage"] });
    },
  });
}

export function useAddSongVersion(teamId: string, songId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: SongVersionCreate) => songsApi.addVersion(teamId, songId, data),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: songKeys.detail(teamId, songId) });
    },
  });
}

export function useCreateMaterial(teamId: string, songId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: MaterialCreate) => songsApi.createMaterial(teamId, songId, data),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: songKeys.materials(teamId, songId) });
      void queryClient.invalidateQueries({ queryKey: songKeys.myMaterials(teamId, songId) });
      void queryClient.invalidateQueries({ queryKey: ["me", "home"] });
      void queryClient.invalidateQueries({ queryKey: ["teams", teamId, "usage"] });
    },
  });
}

export function useDeleteMaterial(teamId: string, songId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (materialId: string) => songsApi.deleteMaterial(teamId, songId, materialId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: songKeys.materials(teamId, songId) });
      void queryClient.invalidateQueries({ queryKey: songKeys.myMaterials(teamId, songId) });
      void queryClient.invalidateQueries({ queryKey: ["me", "home"] });
    },
  });
}

export function useUpdateMaterial(teamId: string, songId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      materialId,
      data,
    }: {
      materialId: string;
      data: MaterialUpdate;
    }) => songsApi.updateMaterial(teamId, songId, materialId, data),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: songKeys.materials(teamId, songId) });
      void queryClient.invalidateQueries({ queryKey: songKeys.myMaterials(teamId, songId) });
      void queryClient.invalidateQueries({ queryKey: ["me", "home"] });
    },
  });
}

export function useSetMaterialProgress(teamId: string, songId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      materialId,
      status,
    }: {
      materialId: string;
      status: MaterialProgressStatus;
    }) => songsApi.setProgress(teamId, songId, materialId, { status } satisfies ProgressUpdate),
    onMutate: async ({ materialId, status }) => {
      const key = songKeys.myMaterials(teamId, songId);
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<Awaited<ReturnType<typeof songsApi.myMaterials>>>(key);
      queryClient.setQueryData<MaterialWithProgressRead[]>(key, (old) =>
        old?.map((item) => (item.id === materialId ? { ...item, progress: status } : item)),
      );
      return { previous, key };
    },
    onError: (_err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(context.key, context.previous);
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: songKeys.myMaterials(teamId, songId) });
      void queryClient.invalidateQueries({ queryKey: songKeys.materials(teamId, songId) });
      void queryClient.invalidateQueries({ queryKey: ["me", "home"] });
    },
  });
}

/** Основная ChordPro-версия песни или первая доступная. */
export function pickPrimaryVersion(versions: SongVersionRead[]): SongVersionRead | null {
  if (versions.length === 0) return null;
  return versions.find((v) => v.is_primary) ?? versions[0] ?? null;
}

export function filterSongsLibrary(
  songs: SongRead[],
  scope: SongsLibraryScope,
  mySongIds: Set<string>,
  tagFilter: string | null,
  keyFilter: string | null,
  searchQuery = "",
) {
  let result = songs;

  const q = searchQuery.trim().toLowerCase();
  if (q) {
    result = result.filter(
      (song) =>
        song.title.toLowerCase().includes(q) ||
        (song.artist?.toLowerCase().includes(q) ?? false),
    );
  }

  if (scope === "mine") {
    result = result.filter((song) => mySongIds.has(song.id));
  }

  if (tagFilter) {
    result = result.filter((song) => song.tags.includes(tagFilter));
  }

  if (keyFilter) {
    result = result.filter(
      (song) => song.default_key === keyFilter || song.original_key === keyFilter,
    );
  }

  return result.sort((a, b) => a.title.localeCompare(b.title, "ru"));
}

export function collectSongTags(songs: SongRead[]): string[] {
  const tags = new Set<string>();
  for (const song of songs) {
    for (const tag of song.tags) {
      tags.add(tag);
    }
  }
  return [...tags].sort((a, b) => a.localeCompare(b, "ru"));
}

export function collectSongKeys(songs: SongRead[]): string[] {
  const keys = new Set<string>();
  for (const song of songs) {
    if (song.default_key) keys.add(song.default_key);
    if (song.original_key) keys.add(song.original_key);
  }
  return [...keys].sort((a, b) => a.localeCompare(b));
}
