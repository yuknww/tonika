import { useCallback, useEffect, useLayoutEffect, useState, type RefObject } from "react";

import { startAutoScroll } from "@/features/live/autoScroll";
import type { LiveAutoScrollSpeed } from "@/features/live/useLivePrefs";

const SPEED_PX_PER_SEC: Record<LiveAutoScrollSpeed, number> = {
  slow: 18,
  medium: 32,
  fast: 50,
};

interface UseAutoScrollOptions {
  containerRef: RefObject<HTMLDivElement>;
  speed: LiveAutoScrollSpeed;
  /** Сброс позиции и остановка при смене песни (например, currentIndex). */
  resetKey: unknown;
}

/**
 * Плавный автоскролл на requestAnimationFrame: пауза при ручном скролле/касании
 * с автовозобновлением, и автостоп у конца текста.
 */
export function useAutoScroll({ containerRef, speed, resetKey }: UseAutoScrollOptions) {
  const [enabled, setEnabled] = useState(false);
  const toggle = useCallback(() => setEnabled((value) => !value), []);

  useLayoutEffect(() => {
    setEnabled(false);
    if (containerRef.current) containerRef.current.scrollTop = 0;
  }, [resetKey, containerRef]);

  useEffect(() => {
    if (!enabled) return undefined;
    const container = containerRef.current;
    if (!container) return undefined;

    return startAutoScroll(container, SPEED_PX_PER_SEC[speed], () => setEnabled(false));
  }, [enabled, speed, containerRef, resetKey]);

  return { enabled, toggle };
}
