import {
  clampToRow,
  groupIntoRows,
  insertionSlotAt,
  parseTargetDataset,
  pickRow,
  type SlotDrop,
  type SlotRect,
} from "@/features/chords/edit/dragGeometry";

/** Точное место в строке плюс где нарисовать маркер. */
export interface CaretHit {
  lineIndex: number;
  at: number;
  left: number;
  top: number;
  height: number;
}

/** Атрибуты, по которым редактор находит свои цели в DOM. */
export const SLOT_ROLE = "slot";
export const CHIP_ROLE = "chip";
export const INTRO_SLOT_ROLE = "intro";

const SLOT_SELECTOR = `[data-chord-role="${SLOT_ROLE}"]`;
const INTRO_SELECTOR = `[data-chord-role="${INTRO_SLOT_ROLE}"]`;

/**
 * Точная буква под точкой — через собственный текстовый хит-тест браузера.
 *
 * Своё измерение по ширине символов на пропорциональном шрифте врало бы, а
 * `caretRangeFromPoint` отдаёт текстовый узел и смещение в нём. Прибавляем `at` ячейки —
 * получаем абсолютное смещение в строке. Отсюда точность до буквы и в тапе, и в драге.
 */
export function caretHitFromPoint(x: number, y: number): CaretHit | null {
  const range = rangeFromPoint(x, y);
  if (!range || range.startContainer.nodeType !== Node.TEXT_NODE) return null;

  const parent = range.startContainer.parentElement;
  const slot = parent?.closest(SLOT_SELECTOR);
  if (!(slot instanceof HTMLElement)) return null;

  const base = parseTargetDataset(slot.dataset);
  if (!base) return null;

  range.collapse(true);
  const rect = range.getBoundingClientRect();
  const box = rect.height > 0 ? rect : slot.getBoundingClientRect();

  return {
    lineIndex: base.lineIndex,
    at: base.at + range.startOffset,
    left: box.left,
    top: box.top,
    height: box.height,
  };
}

function rangeFromPoint(x: number, y: number): Range | null {
  const doc = document as Document & {
    caretRangeFromPoint?: (x: number, y: number) => Range | null;
    caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null;
  };

  if (doc.caretRangeFromPoint) return doc.caretRangeFromPoint(x, y);

  const position = doc.caretPositionFromPoint?.(x, y);
  if (!position) return null;
  const range = document.createRange();
  range.setStart(position.offsetNode, position.offset);
  return range;
}

function slotsOfLine(root: HTMLElement, lineIndex: number, selector: string): HTMLElement[] {
  return [...root.querySelectorAll(`${selector}[data-line="${lineIndex}"]`)].filter(
    (element): element is HTMLElement => element instanceof HTMLElement,
  );
}

/**
 * Куда встанет перетаскиваемый аккорд в строке со словами.
 *
 * Палец идёт по ряду аккордов, а буквы лежат строкой ниже — целиться в точку под
 * пальцем нечем. Поэтому жест проецируется на ближайший визуальный ряд текста этой же
 * строки песни (строка бывает перенесена), а горизонталь прижимается к его краям.
 */
export function dropHitForLine(
  root: HTMLElement,
  lineIndex: number,
  x: number,
  y: number,
): CaretHit | null {
  const slots = slotsOfLine(root, lineIndex, SLOT_SELECTOR);
  if (slots.length === 0) return null;

  const rows = groupIntoRows(slots.map((slot) => slot.getBoundingClientRect()));
  const row = pickRow(rows, y);
  if (!row) return null;

  const hit = caretHitFromPoint(clampToRow(row, x), row.centerY);
  return hit && hit.lineIndex === lineIndex ? hit : null;
}

/** Куда встанет аккорд в проигрыше: промежуток между чипами. */
export function introSlotForLine(
  root: HTMLElement,
  lineIndex: number,
  x: number,
  y: number,
): SlotDrop | null {
  const chips: SlotRect[] = slotsOfLine(root, lineIndex, INTRO_SELECTOR).map((chip) => {
    const rect = chip.getBoundingClientRect();
    return {
      slot: Number(chip.dataset.slot),
      left: rect.left,
      right: rect.right,
      top: rect.top,
      height: rect.height,
    };
  });

  return insertionSlotAt(
    chips.filter((chip) => Number.isInteger(chip.slot)),
    x,
    y,
  );
}

/** Где на экране стоит буква с этим смещением — для маркера вставки. */
export function caretRectForOffset(
  root: HTMLElement,
  lineIndex: number,
  at: number,
): DOMRect | null {
  const slots = slotsOfLine(root, lineIndex, SLOT_SELECTOR);

  for (const slot of slots) {
    const base = Number(slot.dataset.at);
    const node = slot.firstElementChild?.firstChild;
    if (!Number.isInteger(base) || !node || node.nodeType !== Node.TEXT_NODE) continue;

    const length = node.textContent?.length ?? 0;
    if (at < base || at > base + length) continue;

    const range = document.createRange();
    range.setStart(node, at - base);
    range.collapse(true);
    const rect = range.getBoundingClientRect();
    return rect.height > 0 ? rect : slot.getBoundingClientRect();
  }

  // Никакого «похожего места»: маркер не на своём смещении врёт о том, куда встанет
  // аккорд, а это дороже, чем его отсутствие.
  return null;
}
