import { useState } from "react";

import { AddPartMenu, type AddPartChoice } from "@/features/chords/edit/AddPartMenu";

interface EmptyPasteProps {
  onPaste: (content: string) => void;
  onAddPart: (choice: AddPartChoice) => void;
}

/**
 * Пустое состояние: вставить слова целиком или собрать песню по частям.
 *
 * Вставка чистого текста — вероятно самый быстрый путь из бумажной папки, который
 * есть в продукте: слова набираются или диктуются куда легче, чем ChordPro со
 * скобками, а аккорды дальше ставятся тапом по слогам. Но текста под рукой бывает
 * и нет — тогда песня собирается секция за секцией отсюда же. Отсылать в обоих
 * случаях во вкладку ChordPro значило бы вернуть человека ровно к тому барьеру,
 * из-за которого он и не переходил.
 */
export function EmptyPaste({ onPaste, onAddPart }: EmptyPasteProps) {
  const [draft, setDraft] = useState("");

  return (
    <div className="space-y-3 py-3">
      <label className="block">
        <span className="text-[13px] font-semibold text-ink">Вставьте текст песни</span>
        <p className="mt-0.5 text-[12px] text-muted">
          Без аккордов — просто слова. Аккорды поставите тапом по слогам.
        </p>
        <textarea
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          rows={6}
          spellCheck={false}
          placeholder={"Куплет\nМы входим в Божии врата"}
          className="mt-1.5 block w-full min-w-0 max-w-full rounded-2xl border border-line bg-card px-3 py-2.5 text-[16px] leading-relaxed text-ink outline-none focus:border-ember focus:ring-2 focus:ring-emberSoft"
        />
      </label>
      <button
        type="button"
        disabled={!draft.trim()}
        onClick={() => onPaste(draft.trimEnd())}
        className="inline-flex min-h-11 items-center rounded-2xl bg-ember px-4 text-[15px] font-semibold text-onAccent shadow-glow transition active:scale-[0.98] disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember"
      >
        Разместить текст
      </button>

      <div className="flex flex-wrap items-center gap-2 border-t border-lineSoft pt-3">
        <span className="text-[13px] text-muted">Текста под рукой нет?</span>
        <AddPartMenu afterLine={null} canAddChord={false} onPick={onAddPart} />
      </div>
    </div>
  );
}
