import { useEffect, useId, useRef, useState } from "react";

import { applyQuality, CHORD_QUALITIES, isValidChord } from "@/features/chords/edit/chordTokens";
import { buildChordPalette, chromaticRoots } from "@/features/chords/edit/palette";

interface ChordPaletteBarProps {
  versionKey: string;
  content: string;
  /** Выбран ли аккорд — тогда палитра заменяет его, а не ставит новый. */
  replacing: boolean;
  /** Имя выбранного аккорда: качества меняют его качество, сохраняя корень и бас. */
  selectedChord: string | null;
  onPick: (chord: string) => void;
}

const chipClass =
  "grid min-h-11 min-w-11 place-items-center gap-px rounded-2xl border border-line bg-card px-2 font-mono text-[14px] font-bold text-emberStrong transition active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember";

const actionClass =
  "inline-flex min-h-11 items-center rounded-2xl border border-line bg-card px-3 text-[13px] font-semibold text-ink transition active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember";

/**
 * Палитра аккордов у подошвы карточки — в потоке, а не приклеенная к вьюпорту.
 *
 * `BottomNav` уже висит `sticky bottom-0 z-20`, а мастер импорта — оверлей
 * `fixed inset-0 z-50`: приклеенная палитра либо столкнулась бы с нижней навигацией,
 * либо отрисовалась под мастером. `env(safe-area-inset-*)` в проекте не используется нигде.
 */
export function ChordPaletteBar({
  versionKey,
  content,
  replacing,
  selectedChord,
  onPick,
}: ChordPaletteBarProps) {
  const groups = buildChordPalette(versionKey, content);
  const [extraOpen, setExtraOpen] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const [manual, setManual] = useState("");
  const [error, setError] = useState<string | null>(null);
  const fieldRef = useRef<HTMLInputElement>(null);
  const errorId = useId();

  useEffect(() => {
    if (manualOpen) fieldRef.current?.focus();
  }, [manualOpen]);

  const submitManual = () => {
    const token = manual.trim();
    if (!token) {
      setError("Введите имя аккорда");
      return;
    }
    if (!isValidChord(token)) {
      setError("Начните с латинской ноты A–G: например Gsus4, F#m7 или C/E");
      return;
    }
    setError(null);
    setManual("");
    setManualOpen(false);
    onPick(token);
  };

  return (
    <div className="border-t border-line bg-paper2 px-5 py-3">
      <p className="mb-2 font-mono text-[10px] uppercase tracking-[0.18em] text-muted">
        {replacing ? "Заменить выбранный аккорд" : "Поставить аккорд"}
      </p>

      <div className="space-y-2">
        {groups.map((group) => (
          <div key={group.id} className="flex items-center gap-2">
            <span className="w-16 shrink-0 font-mono text-[9px] uppercase tracking-[0.16em] text-muted">
              {group.label}
            </span>
            <div className="flex min-w-0 flex-wrap gap-1.5">
              {group.chords.map((item) => (
                <button
                  key={item.chord}
                  type="button"
                  aria-label={`Аккорд ${item.chord}`}
                  onClick={() => onPick(item.chord)}
                  className={chipClass}
                >
                  <span>{item.chord}</span>
                  <span aria-hidden className="font-sans text-[8px] font-normal text-muted">
                    {item.degree}
                  </span>
                </button>
              ))}
            </div>
          </div>
        ))}

        {extraOpen && (
          <>
            <div className="flex items-center gap-2">
              <span className="w-16 shrink-0 font-mono text-[9px] uppercase tracking-[0.16em] text-muted">
                Все ноты
              </span>
              <div className="flex min-w-0 flex-wrap gap-1.5">
                {chromaticRoots(versionKey).map((item) => (
                  <button
                    key={item.chord}
                    type="button"
                    aria-label={`Аккорд ${item.chord}`}
                    onClick={() => onPick(item.chord)}
                    className={chipClass}
                  >
                    <span>{item.chord}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Качества меняют качество выбранного аккорда: корень и бас остаются
                (`C/E` + `m` → `Cm/E`). Без выбранного аккорда менять нечего. */}
            <div className="flex items-center gap-2">
              <span className="w-16 shrink-0 font-mono text-[9px] uppercase tracking-[0.16em] text-muted">
                Качество
              </span>
              <div className="flex min-w-0 flex-wrap gap-1.5">
                {selectedChord ? (
                  CHORD_QUALITIES.map((quality) => {
                    const result = applyQuality(selectedChord, quality.id);
                    return (
                      <button
                        key={quality.id || "major"}
                        type="button"
                        aria-label={`Сделать аккорд ${result}`}
                        onClick={() => onPick(result)}
                        className={chipClass}
                      >
                        <span>{result}</span>
                      </button>
                    );
                  })
                ) : (
                  <p className="text-[12px] text-muted">
                    Выберите аккорд в тексте, чтобы поменять его качество
                  </p>
                )}
              </div>
            </div>
          </>
        )}

        {/* Палитрой не набрать ничего вне тональности. Введённый руками аккорд
            попадает в ряд «В песне» и дальше ставится одним тапом. */}
        <div className="flex items-center gap-2">
          <span className="w-16 shrink-0 font-mono text-[9px] uppercase tracking-[0.16em] text-muted">
            Свой
          </span>
          {manualOpen ? (
            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
              <input
                ref={fieldRef}
                value={manual}
                onChange={(event) => {
                  setManual(event.target.value);
                  setError(null);
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    submitManual();
                  }
                  if (event.key === "Escape") {
                    event.preventDefault();
                    setManualOpen(false);
                    setError(null);
                  }
                }}
                placeholder="Gsus4"
                aria-label="Имя аккорда"
                aria-describedby={error ? errorId : undefined}
                autoCapitalize="off"
                autoComplete="off"
                spellCheck={false}
                className="block min-h-11 w-28 min-w-0 max-w-full rounded-2xl border border-line bg-card px-3 font-mono text-[15px] font-bold text-ink outline-none focus:border-ember focus:ring-2 focus:ring-emberSoft"
              />
              <button type="button" onClick={submitManual} className={`${actionClass} border-ember bg-ember text-onAccent`}>
                Поставить
              </button>
              <button type="button" onClick={() => { setManualOpen(false); setError(null); }} className={actionClass}>
                Отмена
              </button>
              {error && (
                <p id={errorId} className="w-full text-[12px] text-claret">
                  {error}
                </p>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              <button type="button" onClick={() => setManualOpen(true)} className={actionClass}>
                Ввести аккорд
              </button>
              <button
                type="button"
                aria-expanded={extraOpen}
                onClick={() => setExtraOpen((open) => !open)}
                className={actionClass}
              >
                {extraOpen ? "Скрыть ноты" : "Все ноты и качества"}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
