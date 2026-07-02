import { useCallback, useState } from "react";

export type LiveTextSize = "md" | "lg" | "xl";
export type LiveAutoScrollSpeed = "slow" | "medium" | "fast";

interface LivePrefs {
  textSize: LiveTextSize;
  autoScrollSpeed: LiveAutoScrollSpeed;
}

const STORAGE_KEY = "tonika:live-prefs";
const DEFAULT_PREFS: LivePrefs = { textSize: "lg", autoScrollSpeed: "medium" };

function readPrefs(): LivePrefs {
  if (typeof window === "undefined") return DEFAULT_PREFS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<LivePrefs>;
    return {
      textSize: parsed.textSize ?? DEFAULT_PREFS.textSize,
      autoScrollSpeed: parsed.autoScrollSpeed ?? DEFAULT_PREFS.autoScrollSpeed,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

function writePrefs(prefs: LivePrefs): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // localStorage недоступен (приватный режим/квота) — настройки просто не переживут сессию
  }
}

/** Локальные настройки live mode (размер шрифта, скорость автоскролла) — не на сервере, см. chords.md. */
export function useLivePrefs() {
  const [prefs, setPrefs] = useState<LivePrefs>(readPrefs);

  const setTextSize = useCallback((textSize: LiveTextSize) => {
    setPrefs((current) => {
      const next = { ...current, textSize };
      writePrefs(next);
      return next;
    });
  }, []);

  const setAutoScrollSpeed = useCallback((autoScrollSpeed: LiveAutoScrollSpeed) => {
    setPrefs((current) => {
      const next = { ...current, autoScrollSpeed };
      writePrefs(next);
      return next;
    });
  }, []);

  return { textSize: prefs.textSize, autoScrollSpeed: prefs.autoScrollSpeed, setTextSize, setAutoScrollSpeed };
}
