import { useCallback, useMemo, useState } from "react";

import type { ChordDisplayMode } from "@/features/chords/types";
import { safeKey, shiftKey } from "@/features/chords/notes";

/** Клиентское состояние транспонирования и режима отображения аккордов. */
export function useChordControls(initialKey: string) {
  const [targetKey, setTargetKey] = useState(initialKey);
  const [displayMode, setDisplayMode] = useState<ChordDisplayMode>("letters");

  const transpose = useCallback((direction: 1 | -1) => {
    // Тональность приходит свободным текстом (поле версии, {key:} из импорта, key события),
    // а `shiftKey` бросает на нераспознанной — без safeKey «+1» гасил экран целиком.
    setTargetKey((current) => shiftKey(safeKey(current), direction));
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
