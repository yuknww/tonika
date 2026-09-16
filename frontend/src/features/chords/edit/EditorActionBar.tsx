interface EditorActionBarProps {
  /** Выбран ли аккорд — сдвиг и удаление работают только по нему. */
  hasChord: boolean;
  /** Есть ли строка, на которой стоит фокус или маркер. */
  hasLine: boolean;
  canUndo: boolean;
  announce: string | null;
  onNudge: (delta: 1 | -1) => void;
  onRemove: () => void;
  onUndo: () => void;
  onAddChordLine: () => void;
  onEditText: () => void;
}

const button =
  "inline-flex min-h-11 min-w-11 items-center justify-center rounded-2xl border border-line bg-card px-3 text-[13px] font-semibold text-ink transition active:scale-95 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember";

/**
 * Панель действий под листом.
 *
 * В потоке, а не `fixed`: нижняя навигация приложения уже `sticky`, а мастер импорта —
 * оверлей `z-50`, так что закреплённая к вьюпорту панель либо столкнулась бы с одним,
 * либо отрисовалась под другим.
 */
export function EditorActionBar({
  hasChord,
  hasLine,
  canUndo,
  announce,
  onNudge,
  onRemove,
  onUndo,
  onAddChordLine,
  onEditText,
}: EditorActionBarProps) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <button
        type="button"
        aria-label="Сдвинуть аккорд на символ влево"
        disabled={!hasChord}
        onClick={() => onNudge(-1)}
        className={`${button} font-mono text-[17px]`}
      >
        ‹
      </button>
      <button
        type="button"
        aria-label="Сдвинуть аккорд на символ вправо"
        disabled={!hasChord}
        onClick={() => onNudge(1)}
        className={`${button} font-mono text-[17px]`}
      >
        ›
      </button>
      <button
        type="button"
        disabled={!hasChord}
        onClick={onRemove}
        className={`${button} text-claret`}
      >
        Удалить
      </button>
      <button type="button" disabled={!hasLine} onClick={onEditText} className={button}>
        Править слова
      </button>
      <button type="button" disabled={!canUndo} onClick={onUndo} className={button}>
        Отменить
      </button>
      <button type="button" onClick={onAddChordLine} className={button}>
        + Проигрыш
      </button>
      <p role="status" aria-live="polite" className="min-h-5 basis-full text-[12px] text-muted">
        {announce}
      </p>
    </div>
  );
}
