/**
 * Геометрия перетаскивания — вынесена из хука, чтобы её можно было покрыть тестами
 * без DOM: `environment: "node"` в vitest и `.tsx` не матчится.
 *
 * Прототип показал, что именно здесь живут ошибки: палец при перетаскивании идёт
 * по ряду аккордов, а буквы лежат строкой ниже, так что целиться в точку под пальцем
 * просто не во что.
 */

/** Прямоугольник цели во координатах вьюпорта. */
export interface TargetRect {
  left: number;
  right: number;
  top: number;
  height: number;
}

/** Визуальный ряд: одна строка песни может перенестись на несколько. */
export interface TargetRow {
  centerY: number;
  left: number;
  right: number;
  top: number;
  height: number;
}

/** Чип аккорда в проигрыше со своим номером слота. */
export interface SlotRect extends TargetRect {
  slot: number;
}

/** Куда встанет аккорд в проигрыше: номер слота вставки и место маркера. */
export interface SlotDrop {
  slot: number;
  caretX: number;
  top: number;
  height: number;
}

/** Насколько центры должны разойтись, чтобы считаться разными визуальными рядами. */
const ROW_TOLERANCE = 6;

/** Собирает цели в визуальные ряды по вертикали. */
export function groupIntoRows(rects: TargetRect[]): TargetRow[] {
  const rows: TargetRow[] = [];

  for (const rect of rects) {
    const centerY = rect.top + rect.height / 2;
    const row = rows.find((candidate) => Math.abs(candidate.centerY - centerY) < ROW_TOLERANCE);
    if (row) {
      row.left = Math.min(row.left, rect.left);
      row.right = Math.max(row.right, rect.right);
      continue;
    }
    rows.push({
      centerY,
      left: rect.left,
      right: rect.right,
      top: rect.top,
      height: rect.height,
    });
  }

  return rows;
}

/** Ряд, ближайший к вертикали пальца. */
export function pickRow(rows: TargetRow[], y: number): TargetRow | null {
  let best: TargetRow | null = null;
  for (const row of rows) {
    if (!best || Math.abs(row.centerY - y) < Math.abs(best.centerY - y)) best = row;
  }
  return best;
}

/**
 * Прижимает горизонталь к краям ряда.
 *
 * За концом строки палец обязан давать конец строки, а не «мимо» — иначе аккорд
 * на последнюю долю перетащить нечем.
 */
export function clampToRow(row: TargetRow, x: number): number {
  return Math.max(row.left + 1, Math.min(x, row.right - 1));
}

/** Разбирает `data-line` / `data-at` цели, отбрасывая мусор. */
export function parseTargetDataset(
  dataset: { line?: string | undefined; at?: string | undefined } | undefined,
): { lineIndex: number; at: number } | null {
  if (!dataset) return null;

  const lineIndex = Number(dataset.line);
  const at = Number(dataset.at);
  if (!Number.isInteger(lineIndex) || lineIndex < 0) return null;
  if (!Number.isInteger(at) || at < 0) return null;

  return { lineIndex, at };
}

/**
 * Куда встанет перетаскиваемый аккорд в строке без слов.
 *
 * Текста там нет, поэтому целимся в промежутки между чипами: левее середины чипа —
 * перед ним, правее — за ним. Возвращаемый `slot` — позиция вставки в текущем порядке.
 */
export function insertionSlotAt(chips: SlotRect[], x: number, y: number): SlotDrop | null {
  if (chips.length === 0) return null;

  const rows = groupIntoRows(chips);
  const row = pickRow(rows, y);
  if (!row) return null;

  const inRow = chips
    .filter((chip) => Math.abs(chip.top + chip.height / 2 - row.centerY) < ROW_TOLERANCE)
    .sort((a, b) => a.left - b.left);
  if (inRow.length === 0) return null;

  for (let index = 0; index < inRow.length; index += 1) {
    const chip = inRow[index];
    if (!chip) continue;
    if (x >= (chip.left + chip.right) / 2) continue;
    const previous = inRow[index - 1];
    return {
      slot: chip.slot,
      caretX: previous ? (previous.right + chip.left) / 2 : chip.left - 5,
      top: chip.top,
      height: chip.height,
    };
  }

  const last = inRow[inRow.length - 1];
  if (!last) return null;
  return { slot: last.slot + 1, caretX: last.right + 5, top: last.top, height: last.height };
}
