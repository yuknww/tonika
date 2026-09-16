import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { parseChordPro } from "@/features/chords/parseChordPro";
import type { ChordProBlock } from "@/features/chords/types";
import {
  editorStep,
  initialEditorState,
  type EditorAction,
  type EditorState,
  type EditorStep,
} from "@/features/chords/edit/editorState";
import { useContentHistory } from "@/features/chords/edit/useContentHistory";

interface UseChordEditorOptions {
  content: string;
  onContentChange: (next: string) => void;
}

export interface ChordEditor {
  blocks: ChordProBlock[];
  state: EditorState;
  announce: string | null;
  canUndo: boolean;
  /** Возвращает шаг, чтобы вызывающий отличил применённую правку от отказа. */
  dispatch: (action: EditorAction) => EditorStep;
  undo: () => void;
}

/**
 * Склейка чистого редьюсера с состоянием React.
 *
 * Своего состояния сверх `content` здесь нет — в этом и смысл: визуальный режим и
 * вкладка ChordPro правят одну и ту же строку, поэтому рассинхрона не бывает,
 * а переключение режимов бесплатно.
 */
export function useChordEditor({ content, onContentChange }: UseChordEditorOptions): ChordEditor {
  const [state, setState] = useState<EditorState>(initialEditorState);
  const [announce, setAnnounce] = useState<string | null>(null);
  const { canUndo, push, undo: popHistory, reset } = useContentHistory();

  // Свежие значения на случай двух действий внутри одного тика.
  const latest = useRef({ state, content });
  latest.current = { state, content };

  /** Последнее, что редактор сам отдал наружу, — чтобы отличить чужую правку от своей. */
  const emitted = useRef(content);

  useEffect(() => {
    if (content === emitted.current) return;
    // Текст изменили мимо редактора: вкладка ChordPro, вставка слов в пустую песню,
    // подгрузка версии. Наш стек описывает уже не эту песню, и «Отменить» вернул бы
    // текст без чужой правки — то есть стёр бы набранное в textarea без возврата.
    emitted.current = content;
    reset();
    setState(initialEditorState);
  }, [content, reset]);

  const dispatch = useCallback(
    (action: EditorAction) => {
      const current = latest.current;
      const step = editorStep(current.state, current.content, action);

      if (step.content !== current.content) {
        push(current.content);
        emitted.current = step.content;
        onContentChange(step.content);
      }
      latest.current = { state: step.state, content: step.content };
      setState(step.state);
      setAnnounce(step.announce);
      return step;
    },
    [push, onContentChange],
  );

  const undo = useCallback(() => {
    const previous = popHistory();
    if (previous === null) return;
    emitted.current = previous;
    onContentChange(previous);
    latest.current = { state: initialEditorState, content: previous };
    setState(initialEditorState);
    setAnnounce("Отменено");
  }, [popHistory, onContentChange]);

  const blocks = useMemo(() => parseChordPro(content).blocks, [content]);

  // Объект собираем через `useMemo`: иначе он меняет идентичность каждый рендер,
  // за ним — все обработчики, которые от него зависят, и `memo` на строках песни
  // не срабатывает ни разу. На песне в сотню строк это заметный лаг при каждом тапе.
  return useMemo(
    () => ({ blocks, state, announce, canUndo, dispatch, undo }),
    [blocks, state, announce, canUndo, dispatch, undo],
  );
}
