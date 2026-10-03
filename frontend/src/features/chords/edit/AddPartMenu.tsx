import { useEffect, useRef, useState } from "react";

import {
  SECTION_PRESETS,
  type PartKind,
} from "@/features/chords/edit/insertParts";

/** Что человек выбрал в меню. */
export type AddPartChoice =
  { kind: PartKind; title?: string } | { kind: "chords" } | { kind: "chord" };

interface AddPartMenuProps {
  /** Индекс строки, после которой вставим, либо `null` — в конец песни. */
  afterLine: number | null;
  /** Ставить ли пункт «Аккорд»: без маркера в тексте ему некуда встать. */
  canAddChord: boolean;
  onPick: (choice: AddPartChoice) => void;
  /** Панель действий внизу полноэкранного редактора — меню раскрывается вверх. */
  above?: boolean;
}

const triggerClass =
  "inline-flex min-h-11 items-center rounded-2xl border border-ember bg-emberSoft px-3 text-[13px] font-semibold text-emberStrong transition active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember";

const itemClass =
  "flex min-h-11 w-full items-center gap-2 rounded-xl px-3 text-left text-[14px] text-ink transition hover:bg-emberSoft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember";

const presetClass =
  "inline-flex min-h-11 items-center rounded-xl border border-line bg-card px-3 text-[13px] font-semibold text-ink transition active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember";

/**
 * Меню «+ Добавить»: секция, строка слов, проигрыш, отступ, аккорд.
 *
 * Меню живёт внутри поверхности редактора: отдельная модалка нарушила бы его
 * прокрутку и обработку Esc. Роли `menu`/`menuitem` обозначают команды.
 *
 * Ручное имя аккорда доступно в палитре, а здесь добавляется структура песни.
 */
export function AddPartMenu({
  afterLine,
  canAddChord,
  onPick,
  above = false,
}: AddPartMenuProps) {
  const [open, setOpen] = useState(false);
  const [sections, setSections] = useState(false);
  const wrapper = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const first = useRef<HTMLButtonElement>(null);

  // Первый пункт получает фокус для клавиатурной навигации.
  useEffect(() => {
    if (open) first.current?.focus();
  }, [open, sections]);

  useEffect(() => {
    if (!open) return;

    const onOutside = (event: MouseEvent) => {
      if (!wrapper.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, [open]);

  const close = () => {
    setOpen(false);
    setSections(false);
    trigger.current?.focus();
  };

  const pick = (choice: AddPartChoice) => {
    close();
    onPick(choice);
  };

  const where = afterLine === null ? "В конец песни" : `После строки ${afterLine + 1}`;

  // Куда вставляем — в подписи самого меню, а не отдельным абзацем внутри него:
  // прямой текстовый потомок `role="menu"` спецификацией не предусмотрен, и он же
  // остался бы непрочитанным. Видимая строка — рядом, `aria-hidden`.
  const body = sections ? (
    <>
      <p aria-hidden className="pb-1 text-[12px] text-muted">
        {where}
      </p>
      <div role="menu" aria-label={`Название секции. ${where}`} className="space-y-2">
        <div className="flex flex-wrap gap-1.5">
          {SECTION_PRESETS.map((preset, index) => (
            <button
              key={preset}
              ref={index === 0 ? first : undefined}
              type="button"
              role="menuitem"
              onClick={() => pick({ kind: "section", title: preset })}
              className={presetClass}
            >
              {preset}
            </button>
          ))}
        </div>
        <button
          type="button"
          role="menuitem"
          onClick={() => pick({ kind: "section", title: "Своё название" })}
          className={itemClass}
        >
          Своё название — правка в режиме «Слова»
        </button>
      </div>
    </>
  ) : (
    <>
      <p aria-hidden className="px-3 pb-1 text-[12px] text-muted">
        {where}
      </p>
      <div role="menu" aria-label={`Что добавить. ${where}`} className="space-y-0.5">
        <button
          ref={first}
          type="button"
          role="menuitem"
          onClick={() => setSections(true)}
          className={itemClass}
        >
          Секция — «Куплет», «Припев», «Бридж»…
        </button>
        <button
          type="button"
          role="menuitem"
          onClick={() => pick({ kind: "lyric" })}
          className={itemClass}
        >
          Строка слов
        </button>
        <button
          type="button"
          role="menuitem"
          onClick={() => pick({ kind: "chords" })}
          className={itemClass}
        >
          Строка аккордов — проигрыш или вступление
        </button>
        <button
          type="button"
          role="menuitem"
          onClick={() => pick({ kind: "blank" })}
          className={itemClass}
        >
          Пустая строка — отступ между блоками
        </button>
        {canAddChord && (
          <button
            type="button"
            role="menuitem"
            onClick={() => pick({ kind: "chord" })}
            className={itemClass}
          >
            Аккорд — ввести имя на текущем месте
          </button>
        )}
      </div>
    </>
  );

  return (
    <div ref={wrapper} className="relative">
      <button
        ref={trigger}
        type="button"
        aria-label="Добавить часть песни"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => (open ? close() : setOpen(true))}
        className={triggerClass}
      >
        + Часть
      </button>

      {open && (
        <div
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              event.stopPropagation();
              close();
            }
          }}
          // Якорь справа: кнопка стоит у правого края панели, и панель, растущая
          // вправо, уезжала бы за карточку и за край экрана.
          className={`absolute right-0 ${above ? "bottom-[calc(100%+0.5rem)]" : "top-[calc(100%+0.5rem)]"} z-20 max-h-[60dvh] w-[min(18rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl border border-line bg-card p-2 shadow-warmLg`}
        >
          {body}
        </div>
      )}
    </div>
  );
}
