import type {
  PrepareRead,
  PrepareSongDetailRead,
  PrepareSongRead,
  PrepStatusUpdate,
  SectionNoteRead,
  SectionNoteUpsert,
  SongPrefsUpdate,
  SongPrepContextRead,
} from "@/features/prepare/types";
import { api } from "@/lib/api";

export const prepareApi = {
  getEventPrepare: (teamId: string, eventId: string) =>
    api.get<PrepareRead>(`/teams/${teamId}/events/${eventId}/prepare`),

  getPrepareSong: (teamId: string, eventId: string, songId: string) =>
    api.get<PrepareSongDetailRead>(
      `/teams/${teamId}/events/${eventId}/prepare/songs/${songId}`,
    ),

  getSongPrepContext: (teamId: string, songId: string) =>
    api.get<SongPrepContextRead>(`/teams/${teamId}/songs/${songId}/prep-context`),

  listSectionNotes: (teamId: string, songId: string) =>
    api.get<SectionNoteRead[]>(`/teams/${teamId}/songs/${songId}/section-notes`),

  setSongStatus: (
    teamId: string,
    eventId: string,
    songId: string,
    data: PrepStatusUpdate,
  ) =>
    api.put<PrepareSongRead>(
      `/teams/${teamId}/events/${eventId}/prepare/songs/${songId}/status`,
      data,
    ),

  updatePrefs: (teamId: string, songId: string, data: SongPrefsUpdate) =>
    api.put<{ prep_view_preset: string }>(`/teams/${teamId}/songs/${songId}/prefs`, data),

  upsertSectionNote: (
    teamId: string,
    songId: string,
    sectionIndex: number,
    data: SectionNoteUpsert,
  ) =>
    api.put<SectionNoteRead | null>(
      `/teams/${teamId}/songs/${songId}/section-notes/${sectionIndex}`,
      data,
    ),
};
