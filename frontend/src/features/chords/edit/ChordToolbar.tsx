import type { PointerEvent, ReactNode } from "react";

import { AddPartMenu, type AddPartChoice } from "@/features/chords/edit/AddPartMenu";
import { ChordPaletteBar } from "@/features/chords/edit/ChordPaletteBar";

interface ChordToolbarProps {
  versionKey: string;
  content: string;
  /** Выбран ли аккорд — сдвиг и удаление работают только по нему. */
  hasChord: boolean;
  /** Имя выбранного аккорда: палитра тогда заменяет его, а не ставит новый. */
  selectedChord: string | null;
  /** Стоит ли маркер в тексте — только туда можно поставить аккорд. */
  hasCaret: boolean;
  canUndo: boolean;
  announce: string | null;
  /** Строка, после которой вставляем часть песни; `null` — в конец. */
  afterLine: number | null;
  onNudge: (delta: 1 | -1) => void;
  onRemove: () => void;
  onUndo: () => void;
  onPick: (chord: string) => void;
  onAddPart: (choice: AddPartChoice) => void;
}

const button =
  "inline-flex min-h-11 min-w-11 items-center justify-center rounded-2xl border border-line bg-card px-3 text-[13px] font-semibold text-ink transition active:scale-95 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember";

/**
 * Забирает нажатие у поля ввода, не забирая фокус.
 *
 * Каждая кнопка панели обязана это делать: без `preventDefault` тап по чипу палитры
 * уводит фокус из строки, экранная клавиатура на телефоне схлопывается, и после
 * каждого поставленного аккорда приходится заново тапать по слову.
 */
function keepFocus(event: PointerEvent) {
  event.preventDefault();
}

/**
 * Панель инструментов редактора: состояние, действия, «+ Добавить» и палитра.
 *
 * Раньше это были два блока под листом. На телефоне до них приходилось листать, а
 * экранная клавиатура накрывала палитру целиком — из-за чего печатать прямо в строке
 * было нельзя. Теперь панель стоит над листом (телефон) или справа от него (широкий
 * экран), и клавиатура ей не мешает.
 *
 * В потоке, а не `fixed`: нижняя навигация приложения уже `sticky z-20`, а мастер
 * импорта — оверлей `z-50`, так что закреплённая к вьюпорту панель либо столкнулась
 * бы с одним, либо отрисовалась под другим.
 */
export function ChordToolbar({
  versionKey,
  content,
  hasChord,
  selectedChord,
  hasCaret,
  canUndo,
  announce,
  afterLine,
  onNudge,
  onRemove,
  onUndo,
  onPick,
  onAddPart,
}: ChordToolbarProps) {
  return (
    <div className="space-y-2 rounded-2xl border border-line bg-paper2 px-3 py-2.5">
      {/* Сдвиг и удаление показываем только на выбранном аккорде. Постоянный ряд
          серых кнопок съедал на телефоне лишние полсотни пикселей панели, которая
          и без того закрывает треть экрана. */}
      <div className="flex flex-wrap items-center gap-1.5" onPointerDown={keepFocus}>
        {hasChord && (
          <>
            <Action
              label="‹"
              title="Сдвинуть аккорд на символ влево"
              onClick={() => onNudge(-1)}
              mono
            />
            <Action
              label="›"
              title="Сдвинуть аккорд на символ вправо"
              onClick={() => onNudge(1)}
              mono
            />
            <Action label="Удалить" onClick={onRemove} tone="text-claret" />
          </>
        )}
        <Action label="Отменить" disabled={!canUndo} onClick={onUndo} />
        <AddPartMenu afterLine={afterLine} canAddChord={hasCaret} onPick={onAddPart} />
      </div>

      {/* Подпись палитры и голос `aria-live` — одна строка: отдельный статус стоил
          высоты, а говорят они об одном и том же месте. */}
      <p role="status" aria-live="polite" className="min-h-4 text-[12px] text-muted">
        {announce ?? (hasChord ? "Заменить выбранный аккорд" : "Поставить аккорд")}
      </p>

      <ChordPaletteBar
        versionKey={versionKey}
        content={content}
        selectedChord={selectedChord}
        onPick={onPick}
      />
    </div>
  );
}

interface ActionProps {
  label: ReactNode;
  title?: string;
  disabled?: boolean;
  mono?: boolean;
  tone?: string;
  onClick: () => void;
}

function Action({ label, title, disabled, mono, tone, onClick }: ActionProps) {
  return (
    <button
      type="button"
      aria-label={title}
      disabled={disabled}
      onClick={onClick}
      className={`${button} ${mono ? "font-mono text-[17px]" : ""} ${tone ?? ""}`}
    >
      {label}
    </button>
  );
}
