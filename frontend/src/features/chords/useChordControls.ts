import { useCallback, useMemo, useState } from "react";

import type { ChordDisplayMode } from "@/features/chords/types";
import { shiftKey } from "@/features/chords/notes";

/** Клиентское состояние транспонирования и режима отображения аккордов. */
export function useChordControls(initialKey: string) {
  const [targetKey, setTargetKey] = useState(initialKey);
  const [displayMode, setDisplayMode] = useState<ChordDisplayMode>("letters");

  const transpose = useCallback((direction: 1 | -1) => {
    setTargetKey((current) => shiftKey(current, direction));
  }, []);

  const toggleNashville = useCallback(() => {
    setDisplayMode((mode) => (mode === "letters" ? "nashville" : "letters"));
  }, []);

  const resetKey = useCallback((key: string) => {
    setTargetKey(key);
  }, []);

  return useMemo(
    () => ({
      targetKey,
      displayMode,
      transpose,
      toggleNashville,
      setDisplayMode,
      resetKey,
    }),
    [targetKey, displayMode, transpose, toggleNashville, resetKey],
  );
}
