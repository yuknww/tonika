import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";

/** Индекс текущей песни в сет-листе, синхронизированный с `?song=` в URL. */
export function useLiveSongNavigation(songsLength: number) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [currentIndex, setCurrentIndex] = useState(() =>
    parseSongIndex(searchParams.get("song"), songsLength),
  );

  useEffect(() => {
    setCurrentIndex(parseSongIndex(searchParams.get("song"), songsLength));
  }, [searchParams, songsLength]);

  const goToSong = useCallback(
    (index: number) => {
      const clamped = Math.max(0, Math.min(index, songsLength - 1));
      setCurrentIndex(clamped);
      setSearchParams({ song: String(clamped) }, { replace: true });
    },
    [songsLength, setSearchParams],
  );

  return { currentIndex, goToSong };
}

function parseSongIndex(value: string | null, length: number): number {
  if (!value || length === 0) return 0;
  const parsed = Number.parseInt(value, 10);
  if (Number.isNaN(parsed)) return 0;
  return Math.max(0, Math.min(parsed, length - 1));
}
