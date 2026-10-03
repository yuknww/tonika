import { useCallback, useMemo, useRef, type KeyboardEvent } from "react";

import { chordAt } from "@/features/chords/edit/chordOps";
import { diatonicChords } from "@/features/chords/edit/palette";
import { ChordToolbar } from "@/features/chords/edit/ChordToolbar";
import { EditableChordProSheet } from "@/features/chords/edit/EditableChordProSheet";
import { EmptyPaste } from "@/features/chords/edit/EmptyPaste";
import { keyIntent } from "@/features/chords/edit/keymap";
import { useAnchorBox } from "@/features/chords/edit/useAnchorBox";
import { useChordDrag } from "@/features/chords/edit/useChordDrag";
import type { ChordEditor } from "@/features/chords/edit/useChordEditor";
import type { AddPartChoice } from "@/features/chords/edit/AddPartMenu";

export type ChordInteraction = "chords" | "words";

interface ChordEditorWorkspaceProps {
  content: string;
  versionKey: string;
  editor: ChordEditor;
  interaction: ChordInteraction;
  onInteractionChange: (mode: ChordInteraction) => void;
  onContentChange: (content: string) => void;
  fullscreen?: boolean;
  compact?: boolean;
}

/** Визуальная правка: аккорды ставятся без клавиатуры, слова редактируются явно. */
export function ChordEditorWorkspace({
  content, versionKey, editor, interaction, onInteractionChange, onContentChange,
  fullscreen = false, compact = false,
}: ChordEditorWorkspaceProps) {
  const surfaceRef = useRef<HTMLDivElement>(null);
  const { mode } = editor.state;
  const selection = mode.kind === "chord" ? mode.selection : null;
  const drag = useChordDrag({
    rootRef: surfaceRef,
    content,
    selection,
    onMove: useCallback((target) => editor.dispatch({ type: "moveTo", target }), [editor]),
    onReorderIntro: useCallback((slot) => editor.dispatch({ type: "reorderIntro", slot }), [editor]),
  });
  const anchor = useMemo(() => {
    if (mode.kind === "caret") return { lineIndex: mode.lineIndex, at: mode.at };
    if (mode.kind !== "chord") return null;
    const chord = chordAt(content, mode.selection);
    return chord ? { lineIndex: mode.selection.lineIndex, at: chord.at } : null;
  }, [mode, content]);
  const anchorBox = useAnchorBox(surfaceRef, anchor, content);
  const empty = !content.trim();
  const editingText = interaction === "words";
  const currentLine = mode.kind === "chord" ? mode.selection.lineIndex : mode.kind === "caret" ? mode.lineIndex : null;
  const handleAddPart = useCallback((choice: AddPartChoice) => {
    if (choice.kind === "chord") return;
    if (choice.kind === "chords") {
      editor.dispatch({ type: "addChordLine", chord: diatonicChords(versionKey)[0]?.chord ?? "C" });
      return;
    }
    if (choice.kind === "lyric" || choice.kind === "section") onInteractionChange("words");
    editor.dispatch({ type: "insertPart", part: choice.kind, title: choice.title });
  }, [editor, versionKey, onInteractionChange]);
  const handleTapText = useCallback((lineIndex: number, at: number) => editor.dispatch({ type: "tapText", lineIndex, at }), [editor]);
  const handleTapChord = useCallback((lineIndex: number, chordIndex: number) => {
    if (!drag.isAfterDrag()) editor.dispatch({ type: "tapChord", selection: { lineIndex, chordIndex } });
  }, [drag, editor]);
  const handleTypeText = useCallback((lineIndex: number, text: string, caretAt: number) =>
    !editor.dispatch({ type: "setLineText", lineIndex, text, caretAt }).rejected, [editor]);
  const handleTypeTitle = useCallback((lineIndex: number, title: string, caretAt: number) =>
    !editor.dispatch({ type: "setSectionTitle", lineIndex, title, caretAt }).rejected, [editor]);
  const handleLeaveText = useCallback(() => editor.dispatch({ type: "cancel" }), [editor]);
  const handleKeyDown = useCallback((_line: number, event: KeyboardEvent<HTMLDivElement>) => {
    const intent = keyIntent(event, mode);
    if (!intent) return;
    event.preventDefault();
    editor.dispatch(intent.action);
  }, [editor, mode]);

  const toolbar = (
    <ChordToolbar
      versionKey={versionKey}
      content={content}
      hasChord={mode.kind === "chord"}
      selectedChord={selection ? chordAt(content, selection)?.chord ?? null : null}
      hasCaret={mode.kind === "caret"}
      canUndo={editor.canUndo}
      announce={editor.announce}
      afterLine={currentLine}
      editingText={editingText}
      above={fullscreen}
      onNudge={(delta) => editor.dispatch({ type: "nudge", delta })}
      onRemove={() => editor.dispatch({ type: "remove" })}
      onUndo={editor.undo}
      onPick={(chord) => editor.dispatch({ type: "pickChord", chord })}
      onAddPart={handleAddPart}
    />
  );

  return (
    <div className={fullscreen
      ? "flex min-h-0 flex-1 flex-col"
      : compact ? "space-y-3" : "space-y-3 lg:grid lg:grid-cols-[minmax(0,1fr)_17rem] lg:items-start lg:gap-4 lg:space-y-0"}>
      <div className={fullscreen ? "min-h-0 min-w-0 flex-1" : "min-w-0 overflow-hidden rounded-2xl border border-line"}>
        <div
          ref={surfaceRef}
          className={`relative min-w-0 overflow-x-hidden overflow-y-auto overscroll-contain bg-paper px-3 py-4 ${fullscreen ? "h-full" : compact ? "max-h-[45dvh]" : "max-h-[65dvh]"}`}
        >
          {empty ? <EmptyPaste onPaste={onContentChange} onAddPart={handleAddPart} /> : (
            <>
              <EditableChordProSheet
                blocks={editor.blocks}
                selectedLine={selection?.lineIndex ?? (mode.kind === "caret" ? mode.lineIndex : null)}
                selectedChordIndex={selection?.chordIndex ?? null}
                draggingLine={drag.dragging?.lineIndex ?? null}
                draggingChordIndex={drag.dragging?.chordIndex ?? null}
                caretLine={mode.kind === "caret" ? mode.lineIndex : null}
                caretAt={mode.kind === "caret" ? mode.at : null}
                editingText={editingText}
                onTapText={handleTapText}
                onTapChord={handleTapChord}
                onChordPointerDown={drag.bind}
                onKeyDown={handleKeyDown}
                onTypeText={handleTypeText}
                onTypeTitle={handleTypeTitle}
                onLeaveText={handleLeaveText}
              />
              {anchorBox && mode.kind === "caret" && (
                <span aria-hidden className="pointer-events-none absolute w-0.5 rounded-full bg-ember" style={{ left: anchorBox.left, top: anchorBox.top, height: anchorBox.height }} />
              )}
            </>
          )}
        </div>
      </div>
      {!empty && <div className={fullscreen
        ? "relative shrink-0 border-t border-line bg-paper2 px-3 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2"
        : "relative lg:sticky lg:top-[var(--app-header-h,0px)]"}>{toolbar}</div>}
    </div>
  );
}
