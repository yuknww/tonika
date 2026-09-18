import { useCallback, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";

import { chordAt, type ChordTarget } from "@/features/chords/edit/chordOps";
import { diatonicChords } from "@/features/chords/edit/palette";
import type { AddPartChoice } from "@/features/chords/edit/AddPartMenu";
import { ChordToolbar } from "@/features/chords/edit/ChordToolbar";
import { EditableChordProSheet } from "@/features/chords/edit/EditableChordProSheet";
import { EmptyPaste } from "@/features/chords/edit/EmptyPaste";
import { keyIntent } from "@/features/chords/edit/keymap";
import { useAnchorBox } from "@/features/chords/edit/useAnchorBox";
import { useChordDrag } from "@/features/chords/edit/useChordDrag";
import { useChordEditor } from "@/features/chords/edit/useChordEditor";
import { ChordProHelpTip } from "@/features/songs/ChordProHelpTip";
import { ChordProNotes } from "@/features/songs/ChordProNotes";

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

  // Инлайн-стрелки здесь пересоздавали бы `bind` на каждый рендер, а за ним —
  // пропсы всех строк песни, и `memo` на строке не давал бы ничего.
  const handleMove = useCallback(
    (target: ChordTarget) => editor.dispatch({ type: "moveTo", target }),
    [editor],
  );
  const handleReorderIntro = useCallback(
    (slot: number) => editor.dispatch({ type: "reorderIntro", slot }),
    [editor],
  );

  const drag = useChordDrag({
    rootRef: surfaceRef,
    content,
    selection,
    onMove: handleMove,
    onReorderIntro: handleReorderIntro,
  });

  const switchTab = useCallback((next: EditorTab) => {
    setTab(next);
    try {
      localStorage.setItem(TAB_PREF_KEY, next);
    } catch {
      // Приватный режим — просто не запоминаем выбор.
    }
  }, []);

  const handleTapText = useCallback(
    (lineIndex: number, at: number) => editor.dispatch({ type: "tapText", lineIndex, at }),
    [editor],
  );

  const handleTapChord = useCallback(
    (lineIndex: number, chordIndex: number) => {
      if (drag.isAfterDrag()) return;
      editor.dispatch({ type: "tapChord", selection: { lineIndex, chordIndex } });
    },
    [drag, editor],
  );

  // Возвращаем «приняли ли правку»: при отказе поле само вернёт себе прежнее значение.
  const handleTypeText = useCallback(
    (lineIndex: number, text: string, caretAt: number) =>
      !editor.dispatch({ type: "setLineText", lineIndex, text, caretAt }).rejected,
    [editor],
  );

  const handleTypeTitle = useCallback(
    (lineIndex: number, title: string, caretAt: number) =>
      !editor.dispatch({ type: "setSectionTitle", lineIndex, title, caretAt }).rejected,
    [editor],
  );

  const handleLeaveText = useCallback(() => editor.dispatch({ type: "cancel" }), [editor]);

  // Ручной ввод имени аккорда прямо на маркере — пункт «Аккорд» в меню «+ Добавить».
  const [typing, setTyping] = useState<string | null>(null);
  const typingRef = useRef<HTMLInputElement>(null);

  useLayoutEffect(() => {
    if (typing !== null) typingRef.current?.focus();
  }, [typing]);

  const handleKeyDown = useCallback(
    (_lineIndex: number, event: KeyboardEvent<HTMLDivElement>) => {
      if (typing !== null) return;

      const intent = keyIntent(event, mode);
      if (!intent) return;

      event.preventDefault();
      editor.dispatch(intent.action);
    },
    [editor, mode, typing],
  );

  const commitTyping = useCallback(() => {
    const token = (typing ?? "").trim();
    setTyping(null);
    // Мусор отвергнет сам редьюсер — и объяснит, как исправить. Проверять здесь
    // значило бы съесть ввод молча.
    if (token) editor.dispatch({ type: "pickChord", chord: token });
  }, [editor, typing]);

  /** Строка, на которой стоит фокус или маркер, — точка вставки новых частей. */
  const currentLine = useMemo(() => {
    if (mode.kind === "chord") return mode.selection.lineIndex;
    if (mode.kind === "caret") return mode.lineIndex;
    return null;
  }, [mode]);

  const handleAddPart = useCallback(
    (choice: AddPartChoice) => {
      if (choice.kind === "chord") {
        setTyping("");
        return;
      }
      if (choice.kind === "chords") {
        editor.dispatch({
          type: "addChordLine",
          chord: diatonicChords(versionKey)[0]?.chord ?? "C",
        });
        return;
      }
      editor.dispatch({ type: "insertPart", part: choice.kind, title: choice.title });
    },
    [editor, versionKey],
  );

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
        <div
          className={
            // Рельс справа включаем по `compact`, а не только по `lg:`: мастер импорта —
            // оверлей `max-w-2xl`, внутри его карточки 592px при любом вьюпорте, и
            // брейкпоинт схлопнул бы лист песни до нечитаемой колонки.
            compact ? "space-y-2" : "space-y-2 lg:grid lg:grid-cols-[minmax(0,1fr)_17rem] lg:items-start lg:gap-4 lg:space-y-0"
          }
        >
          {/* Панель липнет под шапкой, а не поверх неё: перекрыть шапку не выйдет —
              `animate-riseIn` оставляет карточке `transform`, то есть собственный
              контекст наложения, и z-index изнутри него шапку не побеждает. Высоту
              шапка публикует сама (`--app-header-h`): на телефоне она зависит от
              переноса вкладок команды, и константа прятала бы половину панели.
              Без `overflow-hidden`: меню «+ Добавить» — выпадающая панель, и обрезка
              на липкой обёртке срезала бы ей половину пунктов. */}
          <div
            style={compact ? undefined : { top: "var(--app-header-h, 0px)" }}
            className="sticky top-0 z-[5] order-1 lg:order-2"
          >
            {!empty && (
              <ChordToolbar
                versionKey={versionKey}
                content={content}
                hasChord={mode.kind === "chord"}
                selectedChord={
                  mode.kind === "chord" ? (chordAt(content, mode.selection)?.chord ?? null) : null
                }
                hasCaret={mode.kind === "caret"}
                canUndo={editor.canUndo}
                announce={editor.announce}
                afterLine={currentLine}
                onNudge={(delta) => editor.dispatch({ type: "nudge", delta })}
                onRemove={() => editor.dispatch({ type: "remove" })}
                onUndo={editor.undo}
                onPick={(chord) => editor.dispatch({ type: "pickChord", chord })}
                onAddPart={handleAddPart}
              />
            )}
          </div>

          <div className="order-2 overflow-hidden rounded-2xl border border-line lg:order-1">
            <div
              ref={surfaceRef}
              className={`relative overflow-y-auto overscroll-contain bg-paper px-4 py-3 ${
                compact ? "max-h-[40vh]" : "max-h-[58vh]"
              }`}
            >
              {empty ? (
                <EmptyPaste onPaste={onContentChange} onAddPart={handleAddPart} />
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
                    onTypeText={handleTypeText}
                    onTypeTitle={handleTypeTitle}
                    onLeaveText={handleLeaveText}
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
                      className="absolute w-24 rounded-lg border border-ember bg-card px-1.5 py-0.5 font-mono text-[16px] font-bold text-ink outline-none ring-2 ring-emberSoft"
                      style={{ left: anchorBox.left, top: Math.max(0, anchorBox.top - 26) }}
                    />
                  )}
                </>
              )}
            </div>
          </div>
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

      <label className="block max-w-xs">
        <span className="text-[13px] font-semibold text-ink">Тональность версии</span>
        <input
          value={versionKey}
          onChange={(event) => onKeyChange(event.target.value)}
          placeholder="G"
          className="mt-1.5 block w-full min-w-0 max-w-full rounded-2xl border border-line bg-paper px-3 py-2.5 font-mono text-[15px] text-ink outline-none focus:border-ember focus:ring-2 focus:ring-emberSoft"
        />
      </label>

      <ChordProNotes content={content} versionKey={versionKey} />

      {error && (
        <p className="rounded-2xl bg-claretSoft px-3 py-2 text-[13px] text-claret">{error}</p>
      )}
    </section>
  );
}
