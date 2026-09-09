import { useCallback, useEffect, useRef, useState, type RefObject } from "react";

import type { LiveAutoScrollSpeed } from "@/features/live/useLivePrefs";

const SPEED_PX_PER_SEC: Record<LiveAutoScrollSpeed, number> = {
  slow: 18,
  medium: 32,
  fast: 50,
};

/** Сколько мс ставим автоскролл на паузу после ручного скролла/касания, прежде чем продолжить. */
const RESUME_DELAY_MS = 2000;

interface UseAutoScrollOptions {
  containerRef: RefObject<HTMLDivElement>;
  speed: LiveAutoScrollSpeed;
  /** Сброс/остановка при смене песни или пресета (например, currentIndex). */
  resetKey: unknown;
}

/**
 * Плавный автоскролл на requestAnimationFrame: пауза при ручном скролле/касании
 * с автовозобновлением, и автостоп у конца текста.
 */
export function useAutoScroll({ containerRef, speed, resetKey }: UseAutoScrollOptions) {
  const [enabled, setEnabled] = useState(false);
  const pausedRef = useRef(false);
  const resumeTimeoutRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastTsRef = useRef<number | null>(null);

  const toggle = useCallback(() => setEnabled((value) => !value), []);

  useEffect(() => {
    setEnabled(false);
  }, [resetKey]);

  useEffect(() => {
    if (!enabled) return undefined;
    const container = containerRef.current;
    if (!container) return undefined;

    lastTsRef.current = null;

    const step = (ts: number) => {
      if (lastTsRef.current === null) {
        lastTsRef.current = ts;
      }
      const deltaMs = ts - lastTsRef.current;
      lastTsRef.current = ts;

      if (!pausedRef.current) {
        container.scrollTop += (SPEED_PX_PER_SEC[speed] / 1000) * deltaMs;
        const atBottom = container.scrollTop + container.clientHeight >= container.scrollHeight - 2;
        if (atBottom) {
          setEnabled(false);
          return;
        }
      }
      rafRef.current = window.requestAnimationFrame(step);
    };

    rafRef.current = window.requestAnimationFrame(step);
    return () => {
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
    };
  }, [enabled, speed, containerRef]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || !enabled) return undefined;

    const pauseTemporarily = () => {
      pausedRef.current = true;
      if (resumeTimeoutRef.current !== null) window.clearTimeout(resumeTimeoutRef.current);
      resumeTimeoutRef.current = window.setTimeout(() => {
        pausedRef.current = false;
        resumeTimeoutRef.current = null;
      }, RESUME_DELAY_MS);
    };

    container.addEventListener("touchstart", pauseTemporarily, { passive: true });
    container.addEventListener("wheel", pauseTemporarily, { passive: true });
    return () => {
      container.removeEventListener("touchstart", pauseTemporarily);
      container.removeEventListener("wheel", pauseTemporarily);
      if (resumeTimeoutRef.current !== null) window.clearTimeout(resumeTimeoutRef.current);
      // Иначе отложенный resume не сработает, и следующий запуск автоскролла
      // может навсегда остаться «на паузе» без нового касания.
      pausedRef.current = false;
    };
  }, [enabled, containerRef]);

  return { enabled, toggle };
}
