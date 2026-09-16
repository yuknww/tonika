import { useCallback, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";

import { chordAt, isChordOnlyAt, type ChordTarget } from "@/features/chords/edit/chordOps";
import { diatonicChords } from "@/features/chords/edit/palette";
import { caretHitFromPoint } from "@/features/chords/edit/caretTarget";
import { ChordPaletteBar } from "@/features/chords/edit/ChordPaletteBar";
import { EditableChordProSheet } from "@/features/chords/edit/EditableChordProSheet";
import { EditorActionBar } from "@/features/chords/edit/EditorActionBar";
import { EmptyPaste } from "@/features/chords/edit/EmptyPaste";
import { keyIntent } from "@/features/chords/edit/keymap";
import type { LineTextKind } from "@/features/chords/edit/LineTextField";
import { lineTextAt } from "@/features/chords/edit/textEdit";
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
  const [announceOverride, setAnnounceOverride] = useState<string | null>(null);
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

  const [editingLine, setEditingLine] = useState<number | null>(null);

  /** Строка, на которой стоит фокус или маркер, — цель действий панели. */
  const currentLine = useMemo(() => {
    if (mode.kind === "chord") return mode.selection.lineIndex;
    if (mode.kind === "caret") return mode.lineIndex;
    return null;
  }, [mode]);

  const openTextEditor = useCallback(
    (lineIndex: number) => {
      if (!lineTextAt(content, lineIndex)) {
        setAnnounceOverride("В этой строке нет слов для правки");
        return;
      }
      setAnnounceOverride(null);
      setEditingLine(lineIndex);
    },
    [content],
  );

  const handleKeyDown = useCallback(
    (lineIndex: number, event: KeyboardEvent<HTMLDivElement>) => {
      if (typing !== null) return;

      // Фокус только пришёл, выделения ещё нет — ставим маркер в начало строки, чтобы
      // первая же клавиша сработала, а не пропала. Два dispatch в одном обработчике
      // складываются корректно: хук держит свежее состояние в ref.
      if (mode.kind === "idle") {
        editor.dispatch({ type: "tapText", lineIndex, at: 0 });
      }

      const intent = keyIntent(event, mode, versionKey);
      if (!intent) return;

      event.preventDefault();
      if (intent.kind === "action") {
        editor.dispatch(intent.action);
        return;
      }
      if (intent.kind === "typeChord") {
        setTyping(intent.initial);
        return;
      }
      openTextEditor(lineIndex);
    },
    [editor, mode, openTextEditor, typing, versionKey],
  );

  const commitTyping = useCallback(() => {
    const token = (typing ?? "").trim();
    setTyping(null);
    // Мусор отвергнет сам редьюсер — и объяснит, как исправить. Проверять здесь
    // значило бы съесть ввод молча.
    if (token) editor.dispatch({ type: "pickChord", chord: token });
  }, [editor, typing]);

  const commitText = useCallback(
    (lineIndex: number, kind: LineTextKind, value: string) => {
      const step = editor.dispatch(
        kind === "section"
          ? { type: "setSectionTitle", lineIndex, title: value }
          : { type: "setLineText", lineIndex, text: value },
      );
      // Правку отвергли — поле остаётся открытым с набранным текстом, а причина
      // уже ушла в `aria-live`: закрыть его значило бы молча потерять набранное.
      const applied = step.content !== content;
      if (applied) setEditingLine(null);
      return applied;
    },
    [content, editor],
  );

  const cancelText = useCallback(() => setEditingLine(null), []);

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
                  editingLine={editingLine}
                  onEditLine={openTextEditor}
                  onCommitText={commitText}
                  onCancelText={cancelText}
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

      {tab === "visual" && !empty && (
        <EditorActionBar
          hasChord={Boolean(selection)}
          hasLine={currentLine !== null}
          canUndo={editor.canUndo}
          announce={announceOverride ?? editor.announce}
          onNudge={(delta) => editor.dispatch({ type: "nudge", delta })}
          onRemove={() => editor.dispatch({ type: "remove" })}
          onUndo={editor.undo}
          onAddChordLine={() =>
            editor.dispatch({
              type: "addChordLine",
              chord: diatonicChords(versionKey)[0]?.chord ?? "C",
            })
          }
          onEditText={() => currentLine !== null && openTextEditor(currentLine)}
        />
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
