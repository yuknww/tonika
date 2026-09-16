import { useMemo } from "react";

import { isValidKey } from "@/features/chords/notes";
import { collectChordProWarnings } from "@/features/songs/chordProValidation";

/** Сколько замечаний показываем, прежде чем свернуть остаток в счётчик. */
const VISIBLE = 4;

function pluralNotes(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return "замечание";
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return "замечания";
  return "замечаний";
}

/**
 * Мягкие замечания по разбору ChordPro.
 *
 * Сохранять **не мешают**: тексты приходят из AI-импорта и распознавания фотографий,
 * мусор в них — норма, и запрет сохранить наполовину разобранную песню стоил бы
 * человеку всей работы. Задача плашки — объяснить, почему аккорд не транспонируется.
 */
export function ChordProNotes({ content, versionKey }: { content: string; versionKey: string }) {
  const notes = useMemo(() => {
    const items = collectChordProWarnings(content).map((warning) => ({
      key: `${warning.line}:${warning.message}`,
      text: `Строка ${warning.line}: ${warning.message}`,
    }));
    if (versionKey.trim() && !isValidKey(versionKey)) {
      items.unshift({
        key: "version-key",
        text: `Тональность версии «${versionKey.trim()}» не распознана: нужна латинская нота A–G, например Am или F#`,
      });
    }
    return items;
  }, [content, versionKey]);

  if (notes.length === 0) return null;

  return (
    <div className="rounded-2xl bg-emberSoft px-3 py-2.5 text-[13px] text-emberStrong">
      <p className="font-semibold">Песню можно сохранить, но стоит взглянуть:</p>
      <ul className="mt-1 space-y-0.5">
        {notes.slice(0, VISIBLE).map((note) => (
          <li key={note.key}>{note.text}</li>
        ))}
      </ul>
      {notes.length > VISIBLE && (
        <p className="mt-1">
          …и ещё {notes.length - VISIBLE}&nbsp;{pluralNotes(notes.length - VISIBLE)}
        </p>
      )}
    </div>
  );
}
