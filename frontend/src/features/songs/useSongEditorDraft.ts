import { useCallback, useEffect, useMemo, useRef, useState, type SetStateAction } from "react";

import {
  emptySongEditorSnapshot,
  SongEditorDraftSession,
  sameSongEditorSnapshot,
  songEditorSnapshot,
  type SongEditorSnapshot,
} from "@/features/songs/songEditorDraft";
import type { SongDetailRead } from "@/features/songs/types";

interface UseSongEditorDraftOptions {
  userId: string | null;
  teamId: string;
  songId: string;
  song: SongDetailRead | undefined;
}

function browserDraftStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** Однократно загружает форму; сохраняет полный черновик при каждом изменении. */
export function useSongEditorDraft({ userId, teamId, songId, song }: UseSongEditorDraftOptions) {
  const session = useRef<SongEditorDraftSession | null>(null);
  const [values, setValues] = useState(emptySongEditorSnapshot);
  const [ready, setReady] = useState(false);
  const [storageAvailable, setStorageAvailable] = useState(true);
  const [chordError, setChordError] = useState<string | null>(null);

  useEffect(() => {
    if (session.current || !userId || (songId !== "new" && !song)) return;
    const baseline = song ? songEditorSnapshot(song) : emptySongEditorSnapshot();
    session.current = new SongEditorDraftSession({ userId, teamId, songId }, baseline, browserDraftStorage());
    setValues(session.current.values);
    setStorageAvailable(session.current.storageAvailable);
    setReady(true);
  }, [song, songId, teamId, userId]);

  const setField = useCallback(<K extends keyof SongEditorSnapshot>(
    field: K,
    value: SetStateAction<SongEditorSnapshot[K]>,
  ) => {
    const current = session.current;
    if (!current) return;
    const next = typeof value === "function" ? value(current.values[field]) : value;
    current.update({ ...current.values, [field]: next });
    setValues(current.values);
    setStorageAvailable(current.storageAvailable);
  }, []);

  const setters = useMemo(() => {
    const setter = <K extends keyof SongEditorSnapshot>(field: K) =>
      (value: SetStateAction<SongEditorSnapshot[K]>) => setField(field, value);
    return {
      setTitle: setter("title"), setArtist: setter("artist"), setDefaultKey: setter("defaultKey"),
      setOriginalKey: setter("originalKey"), setBpm: setter("bpm"), setMeter: setter("meter"),
      setTags: setter("tags"), setContent: setter("content"), setVersionKey: setter("versionKey"),
      setSources: setter("sources"),
    };
  }, [setField]);

  useEffect(() => {
    const flush = () => {
      session.current?.flush();
      if (session.current) setStorageAvailable(session.current.storageAvailable);
    };
    const beforeUnload = (event: BeforeUnloadEvent) => {
      flush();
      if (session.current?.dirty && !session.current.storageAvailable) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    const visibilityChange = () => {
      if (document.visibilityState === "hidden") flush();
    };
    window.addEventListener("pagehide", flush);
    window.addEventListener("beforeunload", beforeUnload);
    document.addEventListener("visibilitychange", visibilityChange);
    return () => {
      session.current?.flush();
      window.removeEventListener("pagehide", flush);
      window.removeEventListener("beforeunload", beforeUnload);
      document.removeEventListener("visibilitychange", visibilityChange);
    };
  }, []);

  return {
    ...values,
    ...setters,
    chordError,
    setChordError,
    ready,
    dirty: session.current?.dirty ?? false,
    restored: session.current?.restored ?? false,
    storageAvailable,
    serverChanged: song ? session.current?.serverChanged(songEditorSnapshot(song)) ?? false : false,
    initialSnapshot: session.current?.baseline ?? emptySongEditorSnapshot(),
    completeDraft: (discardChanges = false) => {
      const current = session.current;
      if (current && (discardChanges || sameSongEditorSnapshot(current.values, values))) current.complete();
    },
  };
}
