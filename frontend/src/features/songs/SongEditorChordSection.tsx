import { useCallback, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";

import { isValidKey } from "@/features/chords/notes";
import { chordAt, isChordOnlyAt } from "@/features/chords/edit/chordOps";
import { diatonicChords } from "@/features/chords/edit/palette";
import { caretHitFromPoint, caretRectForOffset } from "@/features/chords/edit/caretTarget";
import { ChordPaletteBar } from "@/features/chords/edit/ChordPaletteBar";
import { EditableChordProSheet } from "@/features/chords/edit/EditableChordProSheet";
import { useChordDrag } from "@/features/chords/edit/useChordDrag";
import { useChordEditor } from "@/features/chords/edit/useChordEditor";
import { ChordProHelpTip } from "@/features/songs/ChordProHelpTip";
import { collectChordProWarnings } from "@/features/songs/chordProValidation";

interface SongEditorChordSectionProps {
  content: string;
  versionKey: string;
  onContentChange: (value: string) => void;
  onKeyChange: (value: string) => void;
  error?: string | null;
  /** Внутри мастера импорта поверхность ниже: там уже две вложенные прокрутки. */
  compact?: boolean;
}

type EditorTab = "visual" | "chordpro";

const TAB_PREF_KEY = "tonika:chord-editor-mode";
const VISIBLE_NOTES = 4;

function pluralNotes(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return "замечание";
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return "замечания";
  return "замечаний";
}

function readTabPreference(): EditorTab {
  try {
    return localStorage.getItem(TAB_PREF_KEY) === "chordpro" ? "chordpro" : "visual";
  } catch {
    return "visual";
  }
}

const tabClass = (active: boolean) =>
  `min-h-11 rounded-2xl px-4 text-[13px] font-semibold transition active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember ${
    active ? "bg-ink text-paper" : "border border-line bg-card text-inkSoft"
  }`;

const barButton =
  "inline-flex min-h-11 min-w-11 items-center justify-center rounded-2xl border border-line bg-card px-3 text-[13px] font-semibold text-ink transition active:scale-95 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember";

/** Текст и аккорды: визуальная правка прямо в листе плюс вкладка сырого ChordPro. */
export function SongEditorChordSection({
  content,
  versionKey,
  onContentChange,
  onKeyChange,
  error,
  compact = false,
}: SongEditorChordSectionProps) {
  const [tab, setTab] = useState<EditorTab>(readTabPreference);
  const surfaceRef = useRef<HTMLDivElement>(null);
  const editor = useChordEditor({ content, onContentChange });
  const { mode } = editor.state;

  const selection = mode.kind === "chord" ? mode.selection : null;

  const drag = useChordDrag({
    rootRef: surfaceRef,
    content,
    selection,
    onMove: (target) => editor.dispatch({ type: "moveTo", target }),
    onReorderIntro: (slot) => editor.dispatch({ type: "reorderIntro", slot }),
  });

  const switchTab = useCallback((next: EditorTab) => {
    setTab(next);
    try {
      localStorage.setItem(TAB_PREF_KEY, next);
    } catch {
      // Приватный режим — просто не запоминаем выбор.
    }
  }, []);

  // Тап по слогу целится в конкретную букву: своё измерение по ширине символов
  // на пропорциональном шрифте врало бы, а браузер знает точно.
  const handleTapText = useCallback(
    (lineIndex: number, at: number, event: React.MouseEvent) => {
      let target = at;
      if (event.detail !== 0) {
        const hit = caretHitFromPoint(event.clientX, event.clientY);
        if (hit && hit.lineIndex === lineIndex) target = hit.at;
      }
      editor.dispatch({ type: "tapText", lineIndex, at: target });
    },
    [editor],
  );

  const handleTapChord = useCallback(
    (lineIndex: number, chordIndex: number) => {
      if (drag.isAfterDrag()) return;
      editor.dispatch({ type: "tapChord", selection: { lineIndex, chordIndex } });
    },
    [drag, editor],
  );

  // Латинская нота открывает ввод с этой буквы — на клавиатуре «просто набрать имя
  // аккорда» быстрее любой палитры. Цифра 1–7 ставит соответствующую ступень.
  const [typing, setTyping] = useState<string | null>(null);
  const typingRef = useRef<HTMLInputElement>(null);

  useLayoutEffect(() => {
    if (typing !== null) typingRef.current?.focus();
  }, [typing]);

  const handleFocusLine = useCallback(
    (lineIndex: number) => {
      const current =
        mode.kind === "chord"
          ? mode.selection.lineIndex
          : mode.kind === "caret"
            ? mode.lineIndex
            : null;
      if (current === lineIndex) return;

      // Фокус ушёл на другую строку — выделение идёт за ним, иначе стрелки правили бы
      // аккорд в строке, которой на экране уже не видно.
      if (isChordOnlyAt(content, lineIndex)) {
        editor.dispatch({ type: "tapChord", selection: { lineIndex, chordIndex: 0 } });
      } else {
        editor.dispatch({ type: "tapText", lineIndex, at: 0 });
      }
    },
    [content, editor, mode],
  );

  const handleKeyDown = useCallback(
    (lineIndex: number, event: KeyboardEvent<HTMLDivElement>) => {
      if (typing !== null) return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const key = event.key;

      // Фокус только пришёл, выделения ещё нет — ставим маркер в начало строки, чтобы
      // первая же клавиша сработала, а не пропала. Два dispatch в одном обработчике
      // складываются корректно: хук держит свежее состояние в ref.
      if (mode.kind === "idle") {
        editor.dispatch({ type: "tapText", lineIndex, at: 0 });
      }

      if (key === "Escape") {
        event.preventDefault();
        editor.dispatch({ type: "cancel" });
        return;
      }

      if (key === "ArrowLeft" || key === "ArrowRight") {
        event.preventDefault();
        const delta = key === "ArrowRight" ? 1 : -1;
        if (mode.kind === "chord") {
          editor.dispatch({ type: "nudge", delta, granularity: event.shiftKey ? "word" : "char" });
        } else {
          editor.dispatch({ type: "caretStep", delta });
        }
        return;
      }

      if ((key === "Delete" || key === "Backspace") && mode.kind === "chord") {
        event.preventDefault();
        editor.dispatch({ type: "remove" });
        return;
      }

      if (key === "Enter") {
        event.preventDefault();
        setTyping("");
        return;
      }

      if (/^[1-7]$/.test(key)) {
        const pick = diatonicChords(versionKey)[Number(key) - 1];
        if (pick) {
          event.preventDefault();
          editor.dispatch({ type: "pickChord", chord: pick.chord });
        }
        return;
      }

      if (/^[a-gA-G]$/.test(key)) {
        event.preventDefault();
        setTyping(key.toUpperCase());
      }
    },
    [editor, mode, typing, versionKey],
  );

  const commitTyping = useCallback(() => {
    const token = (typing ?? "").trim();
    setTyping(null);
    // Мусор отвергнет сам редьюсер — и объяснит, как исправить. Проверять здесь
    // значило бы съесть ввод молча.
    if (token) editor.dispatch({ type: "pickChord", chord: token });
  }, [editor, typing]);

  const notes = useMemo(() => {
    const items = collectChordProWarnings(content).map((warning) => ({
      key: `${warning.line}:${warning.message}`,
      text: `Строка ${warning.line}: ${warning.message}`,
    }));
    if (versionKey.trim() && !isValidKey(versionKey)) {
      items.unshift({
        key: "version-key",
        text: `Тональность версии «${versionKey.trim()}» не распознана: нужна латинская нота A–G, например Am или F#`,
      });
    }
    return items;
  }, [content, versionKey]);

  const anchor = useMemo(() => {
    if (mode.kind === "caret") return { lineIndex: mode.lineIndex, at: mode.at };
    if (mode.kind === "chord") {
      const chord = chordAt(content, mode.selection);
      return chord ? { lineIndex: mode.selection.lineIndex, at: chord.at } : null;
    }
    return null;
  }, [mode, content]);

  const anchorBox = useAnchorBox(surfaceRef, anchor, content);
  const empty = !content.trim();

  return (
    <section className="animate-riseIn space-y-4 rounded-4xl border border-line bg-card p-5 shadow-warm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-xl text-ink">Текст и аккорды</h2>
        <div role="tablist" aria-label="Способ правки" className="flex gap-1.5">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "visual"}
            onClick={() => switchTab("visual")}
            className={tabClass(tab === "visual")}
          >
            Аккорды
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "chordpro"}
            onClick={() => switchTab("chordpro")}
            className={tabClass(tab === "chordpro")}
          >
            ChordPro
          </button>
        </div>
      </div>

      {tab === "visual" ? (
        <div className="overflow-hidden rounded-2xl border border-line">
          <div
            ref={surfaceRef}
            className={`relative overflow-y-auto overscroll-contain bg-paper px-4 py-3 ${
              compact ? "max-h-[40vh]" : "max-h-[58vh]"
            }`}
          >
            {empty ? (
              <EmptyPaste onPaste={onContentChange} />
            ) : (
              <>
                <EditableChordProSheet
                  blocks={editor.blocks}
                  selectedLine={selection?.lineIndex ?? (mode.kind === "caret" ? mode.lineIndex : null)}
                  selectedChordIndex={selection?.chordIndex ?? null}
                  draggingLine={drag.dragging?.lineIndex ?? null}
                  draggingChordIndex={drag.dragging?.chordIndex ?? null}
                  caretLine={mode.kind === "caret" ? mode.lineIndex : null}
                  caretAt={mode.kind === "caret" ? mode.at : null}
                  onTapText={handleTapText}
                  onTapChord={handleTapChord}
                  onChordPointerDown={drag.bind}
                  onKeyDown={handleKeyDown}
                  onFocusLine={handleFocusLine}
                />
                {anchorBox && mode.kind === "caret" && typing === null && (
                  <span
                    aria-hidden
                    className="pointer-events-none absolute w-0.5 rounded-full bg-ember"
                    style={{ left: anchorBox.left, top: anchorBox.top, height: anchorBox.height }}
                  />
                )}
                {typing !== null && anchorBox && (
                  <input
                    ref={typingRef}
                    value={typing}
                    onChange={(event) => setTyping(event.target.value)}
                    onBlur={() => setTyping(null)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        event.preventDefault();
                        commitTyping();
                      }
                      if (event.key === "Escape") {
                        event.preventDefault();
                        setTyping(null);
                      }
                    }}
                    aria-label="Имя аккорда"
                    autoCapitalize="off"
                    autoComplete="off"
                    spellCheck={false}
                    className="absolute w-24 rounded-lg border border-ember bg-card px-1.5 py-0.5 font-mono text-[13px] font-bold text-ink outline-none ring-2 ring-emberSoft"
                    style={{ left: anchorBox.left, top: Math.max(0, anchorBox.top - 24) }}
                  />
                )}
              </>
            )}
          </div>

          {!empty && (
            <ChordPaletteBar
              versionKey={versionKey}
              content={content}
              replacing={mode.kind === "chord"}
              selectedChord={
                mode.kind === "chord" ? (chordAt(content, mode.selection)?.chord ?? null) : null
              }
              onPick={(chord) => editor.dispatch({ type: "pickChord", chord })}
            />
          )}
        </div>
      ) : (
        <label className="block">
          <div className="flex items-center gap-1.5">
            <span className="text-[13px] font-semibold text-ink">ChordPro-текст</span>
            <ChordProHelpTip />
          </div>
          <textarea
            required
            value={content}
            onChange={(event) => onContentChange(event.target.value)}
            rows={16}
            spellCheck={false}
            className="mt-1.5 block w-full min-w-0 max-w-full rounded-2xl border border-line bg-paper px-3 py-3 font-mono text-[13px] leading-relaxed text-ink outline-none focus:border-ember focus:ring-2 focus:ring-emberSoft"
            placeholder="{key: G}&#10;# Куплет&#10;[G]Строка с [D]аккордами"
          />
        </label>
      )}

      {tab === "visual" && (
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            aria-label="Сдвинуть аккорд на символ влево"
            disabled={!selection}
            onClick={() => editor.dispatch({ type: "nudge", delta: -1 })}
            className={`${barButton} font-mono text-[17px]`}
          >
            ‹
          </button>
          <button
            type="button"
            aria-label="Сдвинуть аккорд на символ вправо"
            disabled={!selection}
            onClick={() => editor.dispatch({ type: "nudge", delta: 1 })}
            className={`${barButton} font-mono text-[17px]`}
          >
            ›
          </button>
          <button
            type="button"
            disabled={!selection}
            onClick={() => editor.dispatch({ type: "remove" })}
            className={`${barButton} text-claret`}
          >
            Удалить
          </button>
          <button
            type="button"
            disabled={!editor.canUndo}
            onClick={editor.undo}
            className={barButton}
          >
            Отменить
          </button>
          <button
            type="button"
            onClick={() =>
              editor.dispatch({
                type: "addChordLine",
                chord: diatonicChords(versionKey)[0]?.chord ?? "C",
              })
            }
            className={barButton}
          >
            + Проигрыш
          </button>
          <p role="status" aria-live="polite" className="min-h-5 basis-full text-[12px] text-muted">
            {editor.announce}
          </p>
        </div>
      )}

      <label className="block max-w-xs">
        <span className="text-[13px] font-semibold text-ink">Тональность версии</span>
        <input
          value={versionKey}
          onChange={(event) => onKeyChange(event.target.value)}
          placeholder="G"
          className="mt-1.5 block w-full min-w-0 max-w-full rounded-2xl border border-line bg-paper px-3 py-2.5 font-mono text-[15px] text-ink outline-none focus:border-ember focus:ring-2 focus:ring-emberSoft"
        />
      </label>

      {notes.length > 0 && (
        <div className="rounded-2xl bg-emberSoft px-3 py-2.5 text-[13px] text-emberStrong">
          <p className="font-semibold">Песню можно сохранить, но стоит взглянуть:</p>
          <ul className="mt-1 space-y-0.5">
            {notes.slice(0, VISIBLE_NOTES).map((note) => (
              <li key={note.key}>{note.text}</li>
            ))}
          </ul>
          {notes.length > VISIBLE_NOTES && (
            <p className="mt-1">
              …и ещё {notes.length - VISIBLE_NOTES}&nbsp;{pluralNotes(notes.length - VISIBLE_NOTES)}
            </p>
          )}
        </div>
      )}

      {error && (
        <p className="rounded-2xl bg-claretSoft px-3 py-2 text-[13px] text-claret">{error}</p>
      )}
    </section>
  );
}

/** Место якоря, измеренное по факту: маркер и инлайн-ввод встают на границу буквы. */
function useAnchorBox(
  surfaceRef: React.RefObject<HTMLDivElement>,
  anchor: { lineIndex: number; at: number } | null,
  content: string,
) {
  const [box, setBox] = useState<{ left: number; top: number; height: number } | null>(null);

  useLayoutEffect(() => {
    const surface = surfaceRef.current;
    if (!surface || !anchor) {
      setBox(null);
      return;
    }

    const rect = caretRectForOffset(surface, anchor.lineIndex, anchor.at);
    if (!rect) {
      setBox(null);
      return;
    }

    const host = surface.getBoundingClientRect();
    setBox({
      left: rect.left - host.left + surface.scrollLeft,
      top: rect.top - host.top + surface.scrollTop,
      height: rect.height,
    });
  }, [surfaceRef, anchor, content]);

  return box;
}

/**
 * Пустое состояние: вставить слова, потом натапать аккорды.
 *
 * Вероятно самый быстрый путь из бумажной папки, который есть в продукте: чистый текст
 * набирается или диктуется куда легче, чем ChordPro со скобками, а аккорды дальше
 * ставятся тапом по слогам.
 */
function EmptyPaste({ onPaste }: { onPaste: (content: string) => void }) {
  const [draft, setDraft] = useState("");

  return (
    <div className="space-y-3 py-3">
      <label className="block">
        <span className="text-[13px] font-semibold text-ink">Вставьте текст песни</span>
        <p className="mt-0.5 text-[12px] text-muted">
          Без аккордов — просто слова. Аккорды поставите тапом по слогам.
        </p>
        <textarea
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          rows={6}
          spellCheck={false}
          placeholder={"Куплет\nМы входим в Божии врата"}
          className="mt-1.5 block w-full min-w-0 max-w-full rounded-2xl border border-line bg-card px-3 py-2.5 text-[14px] leading-relaxed text-ink outline-none focus:border-ember focus:ring-2 focus:ring-emberSoft"
        />
      </label>
      <button
        type="button"
        disabled={!draft.trim()}
        onClick={() => onPaste(draft.trimEnd())}
        className="inline-flex min-h-11 items-center rounded-2xl bg-ember px-4 text-[15px] font-semibold text-onAccent shadow-glow transition active:scale-[0.98] disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember"
      >
        Разместить текст
      </button>
    </div>
  );
}
