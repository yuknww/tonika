import type {
  MaterialCreate,
  MaterialRead,
  MaterialUpdate,
  MaterialWithProgressRead,
  ProgressRead,
  ProgressUpdate,
  SongCopyCreate,
  SongCreate,
  SongDetailRead,
  SongRead,
  SongSourceCreate,
  SongSourceRead,
  SongSourceUpdate,
  SongUpdate,
  SongVersionCreate,
  SongVersionRead,
  TeamRoleRead,
} from "@/features/songs/types";
import { api } from "@/lib/api";

export const songsApi = {
  list: (teamId: string, q?: string) => {
    const params = q?.trim() ? `?q=${encodeURIComponent(q.trim())}` : "";
    return api.get<SongRead[]>(`/teams/${teamId}/songs${params}`);
  },

  detail: (teamId: string, songId: string) =>
    api.get<SongDetailRead>(`/teams/${teamId}/songs/${songId}`),

  create: (teamId: string, data: SongCreate) =>
    api.post<SongRead>(`/teams/${teamId}/songs`, data),

  update: (teamId: string, songId: string, data: SongUpdate) =>
    api.patch<SongRead>(`/teams/${teamId}/songs/${songId}`, data),

  copy: (teamId: string, songId: string, data: SongCopyCreate) =>
    api.post<SongRead>(`/teams/${teamId}/songs/${songId}/copy`, data),

  delete: (teamId: string, songId: string) =>
    api.delete<void>(`/teams/${teamId}/songs/${songId}`),

  addVersion: (teamId: string, songId: string, data: SongVersionCreate) =>
    api.post<SongVersionRead>(`/teams/${teamId}/songs/${songId}/versions`, data),

  addSource: (teamId: string, songId: string, data: SongSourceCreate) =>
    api.post<SongSourceRead>(`/teams/${teamId}/songs/${songId}/sources`, data),

  updateSource: (
    teamId: string,
    songId: string,
    sourceId: string,
    data: SongSourceUpdate,
  ) => api.patch<SongSourceRead>(`/teams/${teamId}/songs/${songId}/sources/${sourceId}`, data),

  deleteSource: (teamId: string, songId: string, sourceId: string) =>
    api.delete<void>(`/teams/${teamId}/songs/${songId}/sources/${sourceId}`),

  materials: (teamId: string, songId: string) =>
    api.get<MaterialRead[]>(`/teams/${teamId}/songs/${songId}/materials`),

  myMaterials: (teamId: string, songId: string) =>
    api.get<MaterialWithProgressRead[]>(`/teams/${teamId}/songs/${songId}/materials/mine`),

  createMaterial: (teamId: string, songId: string, data: MaterialCreate) =>
    api.post<MaterialRead>(`/teams/${teamId}/songs/${songId}/materials`, data),

  deleteMaterial: (teamId: string, songId: string, materialId: string) =>
    api.delete<void>(`/teams/${teamId}/songs/${songId}/materials/${materialId}`),

  updateMaterial: (teamId: string, songId: string, materialId: string, data: MaterialUpdate) =>
    api.patch<MaterialRead>(
      `/teams/${teamId}/songs/${songId}/materials/${materialId}`,
      data,
    ),

  setProgress: (
    teamId: string,
    songId: string,
    materialId: string,
    data: ProgressUpdate,
  ) =>
    api.put<ProgressRead>(
      `/teams/${teamId}/songs/${songId}/materials/${materialId}/progress`,
      data,
    ),

  roles: (teamId: string) => api.get<TeamRoleRead[]>(`/teams/${teamId}/roles`),
};
