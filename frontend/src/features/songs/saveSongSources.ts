import { songsApi } from "@/features/songs/api";
import type { DraftSource } from "@/features/songs/SongEditorSections";
import { inferSourceType } from "@/features/songs/SongEditorSections";

interface SaveSourcesContext {
  teamId: string;
  songId: string;
  songTitle: string;
  songArtist: string | null;
  songOriginalKey: string | null;
  songDefaultKey: string | null;
  initialSourceIds: string[];
  sources: DraftSource[];
}

/** Синхронизирует источники песни: создаёт, обновляет и удаляет по diff с исходным списком. */
export async function saveSongSources(ctx: SaveSourcesContext): Promise<void> {
  const currentIds = new Set(
    ctx.sources.map((source) => source.id).filter((id): id is string => Boolean(id)),
  );

  for (const id of ctx.initialSourceIds) {
    if (!currentIds.has(id)) {
      await songsApi.deleteSource(ctx.teamId, ctx.songId, id);
    }
  }

  for (const source of ctx.sources) {
    const url = source.url.trim();
    if (!url) {
      if (source.id) {
        await songsApi.deleteSource(ctx.teamId, ctx.songId, source.id);
      }
      continue;
    }

    const payload = {
      type: inferSourceType(url),
      url,
      title: source.title.trim() || ctx.songTitle,
      artist: source.artist.trim() || ctx.songArtist,
      original_key: source.originalKey.trim() || ctx.songOriginalKey,
      team_key: ctx.songDefaultKey,
    };

    if (source.id) {
      await songsApi.updateSource(ctx.teamId, ctx.songId, source.id, payload);
    } else {
      await songsApi.addSource(ctx.teamId, ctx.songId, payload);
    }
  }
}
