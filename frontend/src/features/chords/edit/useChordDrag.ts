import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEventHandler,
  type RefObject,
} from "react";

import { isChordOnlyAt, type ChordSelection, type ChordTarget } from "@/features/chords/edit/chordOps";
import { dropHitForLine, introSlotForLine } from "@/features/chords/edit/caretTarget";

interface UseChordDragOptions {
  rootRef: RefObject<HTMLElement>;
  content: string;
  /** Тащить можно только уже выбранный аккорд — см. ниже про touch-action. */
  selection: ChordSelection | null;
  onMove: (target: ChordTarget) => void;
  onReorderIntro: (slot: number) => void;
}

/** Порог, ниже которого жест считается тапом, а не перетаскиванием. */
const THRESHOLD = 8;
/** Насколько призрак поднят над пальцем, чтобы палец его не закрывал. */
const GHOST_LIFT = 22;

interface DragSession {
  selection: ChordSelection;
  chord: string;
  element: HTMLElement;
  pointerId: number;
  startX: number;
  startY: number;
  chordOnly: boolean;
  active: boolean;
  frame: number;
  hoverAt: number | null;
  hoverSlot: number | null;
  ghost: HTMLElement | null;
  caret: HTMLElement | null;
}

/**
 * Перетаскивание аккорда на Pointer Events, без библиотек и одинаково для пальца и мыши.
 *
 * Тащить разрешено только уже выбранный чип. `touch-action` читается композитором
 * в начале жеста, поэтому переключить его посреди жеста на iOS поздно — а если снять
 * его у всех чипов сразу, плотный ряд проигрыша станет мёртвой зоной прокрутки.
 * При выборе-затем-драге `touch-action: none` висит ровно на одном элементе за раз.
 *
 * Во время жеста React ничего не перерисовывает: перерисовка удалила бы из DOM элемент,
 * который держит pointer capture, и жест оборвался бы на середине. Поэтому призрак и
 * маркер сброса — обычные узлы в `body`, а состояние применяется только на `pointerup`.
 */
export function useChordDrag({
  rootRef,
  content,
  selection,
  onMove,
  onReorderIntro,
}: UseChordDragOptions): {
  dragging: ChordSelection | null;
  bind: (lineIndex: number, chordIndex: number, chord: string) => PointerEventHandler;
  /** Был ли только что драг: клик по чипу после него помнит устаревший индекс. */
  isAfterDrag: () => boolean;
} {
  const session = useRef<DragSession | null>(null);
  const [dragging, setDragging] = useState<ChordSelection | null>(null);
  const suppressClickUntil = useRef(0);

  const teardown = useCallback(() => {
    const current = session.current;
    if (!current) return;
    session.current = null;

    if (current.frame) cancelAnimationFrame(current.frame);
    current.ghost?.remove();
    current.caret?.remove();
    setDragging(null);
  }, []);

  const bind = useCallback(
    (lineIndex: number, chordIndex: number, chord: string): PointerEventHandler =>
      (event) => {
        const selected =
          selection?.lineIndex === lineIndex && selection?.chordIndex === chordIndex;
        if (!selected) return;
        if (event.pointerType === "mouse" && event.button !== 0) return;
        // Второй палец на том же чипе завёл бы вторую сессию поверх первой: обработчики
        // от обеих остались бы висеть на элементе, а отрыв любого пальца применил бы
        // перенос по координатам другого.
        if (session.current) return;

        const element = event.currentTarget as HTMLElement;
        try {
          element.setPointerCapture(event.pointerId);
        } catch {
          return;
        }
        if (event.pointerType !== "touch") event.preventDefault();

        session.current = {
          selection: { lineIndex, chordIndex },
          chord,
          element,
          pointerId: event.pointerId,
          startX: event.clientX,
          startY: event.clientY,
          chordOnly: isChordOnlyAt(content, lineIndex),
          active: false,
          frame: 0,
          hoverAt: null,
          hoverSlot: null,
          ghost: null,
          caret: null,
        };

        const onPointerMove = (moveEvent: PointerEvent) => {
          const current = session.current;
          if (!current || moveEvent.pointerId !== current.pointerId) return;

          const dx = moveEvent.clientX - current.startX;
          const dy = moveEvent.clientY - current.startY;
          if (!current.active && Math.hypot(dx, dy) < THRESHOLD) return;
          if (!current.active) {
            current.active = true;
            current.ghost = createGhost(current.chord);
            current.caret = createCaret();
            setDragging(current.selection);
          }

          const { clientX: x, clientY: y } = moveEvent;
          if (current.ghost) {
            current.ghost.style.left = `${x}px`;
            current.ghost.style.top = `${y - GHOST_LIFT}px`;
          }

          if (current.frame) return;
          current.frame = requestAnimationFrame(() => {
            const live = session.current;
            if (!live || !live.caret) return;
            live.frame = 0;
            updateHover(live, rootRef.current, x, y);
          });
        };

        const finish = () => {
          // Снимаем до проверки: иначе на прерванном жесте обработчики этой сессии
          // остались бы на элементе до размонтирования.
          element.removeEventListener("pointermove", onPointerMove);
          element.removeEventListener("pointerup", finish);
          element.removeEventListener("pointercancel", finish);
          element.removeEventListener("lostpointercapture", finish);

          const current = session.current;
          if (!current) return;

          const wasActive = current.active;
          const { chordOnly, hoverAt, hoverSlot, selection: dragged } = current;
          teardown();

          if (!wasActive) return;
          // После драга индекс аккорда в массиве другой, а обработчик клика на чипе
          // помнит старый — иначе следом выделился бы соседний аккорд.
          suppressClickUntil.current = Date.now() + 300;

          if (chordOnly && hoverSlot !== null) {
            onReorderIntro(hoverSlot);
          } else if (!chordOnly && hoverAt !== null) {
            onMove({ lineIndex: dragged.lineIndex, at: hoverAt });
          }
        };

        element.addEventListener("pointermove", onPointerMove);
        element.addEventListener("pointerup", finish);
        element.addEventListener("pointercancel", finish);
        element.addEventListener("lostpointercapture", finish);
      },
    [content, onMove, onReorderIntro, rootRef, selection, teardown],
  );

  // Уход со страницы посреди жеста иначе оставил бы призрак и маркер висеть в `body`.
  useEffect(() => teardown, [teardown]);

  const isAfterDrag = useCallback(() => Date.now() < suppressClickUntil.current, []);

  return useMemo(() => ({ dragging, bind, isAfterDrag }), [dragging, bind, isAfterDrag]);
}

function updateHover(
  session: DragSession,
  root: HTMLElement | null,
  x: number,
  y: number,
): void {
  const caret = session.caret;
  if (!caret || !root) return;

  if (session.chordOnly) {
    const drop = introSlotForLine(root, session.selection.lineIndex, x, y);
    if (!drop) {
      // Цель сбрасываем вместе с маркером: иначе отпускание пальца в стороне
      // применило бы последнюю удачную позицию, которой человек уже не видит.
      session.hoverSlot = null;
      caret.style.display = "none";
      return;
    }
    session.hoverSlot = drop.slot;
    placeCaret(caret, drop.caretX, drop.top, drop.height);
    return;
  }

  const hit = dropHitForLine(root, session.selection.lineIndex, x, y);
  if (!hit) {
    session.hoverAt = null;
    caret.style.display = "none";
    return;
  }
  session.hoverAt = hit.at;
  placeCaret(caret, hit.left, hit.top, hit.height);
}

function placeCaret(caret: HTMLElement, left: number, top: number, height: number): void {
  caret.style.display = "block";
  caret.style.left = `${left}px`;
  caret.style.top = `${top}px`;
  caret.style.height = `${height}px`;
}

/**
 * Призрак под пальцем.
 *
 * `pointer-events: none` обязателен: иначе `elementFromPoint` и текстовый хит-тест
 * возвращают сам призрак, и целиться становится некуда.
 */
function createGhost(chord: string): HTMLElement {
  const ghost = document.createElement("div");
  ghost.className =
    "pointer-events-none fixed z-50 -translate-x-1/2 -translate-y-1/2 rounded-lg bg-ember px-2 py-0.5 font-mono text-[14px] font-bold text-onAccent shadow-warmLg";
  ghost.textContent = chord;
  document.body.appendChild(ghost);
  return ghost;
}

function createCaret(): HTMLElement {
  const caret = document.createElement("div");
  caret.className = "pointer-events-none fixed z-40 w-0.5 rounded-full bg-ember";
  document.body.appendChild(caret);
  return caret;
}
