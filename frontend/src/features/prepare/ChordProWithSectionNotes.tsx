import { useEffect, useMemo, useRef, useState } from "react";

import { ChordLine } from "@/features/chords/components";
import type { ChordProBlock } from "@/features/chords/types";
import { sectionIndexByBlock } from "@/features/prepare/sectionNotes";
import type { SectionNoteRead } from "@/features/prepare/types";

interface ChordProWithSectionNotesProps {
  blocks: ChordProBlock[];
  sectionNotes?: SectionNoteRead[];
  onSaveNote?: (sectionIndex: number, sectionTitle: string, note: string) => void;
  savePending?: boolean;
  readOnly?: boolean;
  variant?: "day" | "stage";
  textSize?: "md" | "lg" | "xl";
}

/** ChordPro с inline-заметками под каждой секцией. */
export function ChordProWithSectionNotes({
  blocks,
  sectionNotes = [],
  onSaveNote,
  savePending,
  readOnly = false,
  variant = "day",
  textSize = "md",
}: ChordProWithSectionNotesProps) {
  const notesByIndex = useMemo(() => {
    const map = new Map<number, string>();
    for (const item of sectionNotes) {
      map.set(item.section_index, item.note);
    }
    return map;
  }, [sectionNotes]);

  const sectionIndexMap = useMemo(() => sectionIndexByBlock(blocks), [blocks]);
  const sectionClass =
    variant === "stage"
      ? "mb-3 font-mono text-[14px] font-bold uppercase tracking-[0.16em] text-glow"
      : "mb-3 font-mono text-[11px] uppercase tracking-[0.22em] text-ember";

  return (
    <div>
      {blocks.map((block, index) => {
        if (block.type === "blank") {
          const prev = blocks[index - 1];
          if (prev?.type === "section") {
            return null;
          }
          return <div key={`blank-${index}`} className="h-3" aria-hidden />;
        }
        if (block.type === "section") {
          const sectionIndex = sectionIndexMap.get(index);
          if (sectionIndex === undefined) return null;
          const note = notesByIndex.get(sectionIndex) ?? "";
          return (
            <div
              key={`section-${index}`}
              id={`prep-section-${sectionIndex}`}
              className={index > 0 ? "mt-7" : ""}
            >
              <p className={sectionClass}>{block.title}</p>
              {readOnly ? (
                note.trim() ? (
                  <div
                    className={`mb-1 rounded-2xl border px-3 py-1.5 text-[14px] leading-relaxed ${
                      variant === "stage"
                        ? "border-glow/30 bg-glow/10 text-stageText/90"
                        : "border-line bg-paper text-ink"
                    }`}
                  >
                    {note}
                  </div>
                ) : null
              ) : (
                <SectionNoteField
                  sectionIndex={sectionIndex}
                  sectionTitle={block.title}
                  initialNote={note}
                  onSave={onSaveNote!}
                  disabled={savePending}
                />
              )}
            </div>
          );
        }
        if (block.type === "lyric") {
          return (
            <ChordLine
              key={`lyric-${index}`}
              chords={block.chords}
              text={block.text}
              variant={variant}
              textSize={textSize}
            />
          );
        }
        return null;
      })}
    </div>
  );
}

function SectionNoteField({
  sectionIndex,
  sectionTitle,
  initialNote,
  onSave,
  disabled,
}: {
  sectionIndex: number;
  sectionTitle: string;
  initialNote: string;
  onSave: (sectionIndex: number, sectionTitle: string, note: string) => void;
  disabled?: boolean;
}) {
  const [value, setValue] = useState(initialNote);
  const [editing, setEditing] = useState(Boolean(initialNote));
  const debounceRef = useRef<number | null>(null);

  useEffect(() => {
    setValue(initialNote);
    setEditing(Boolean(initialNote));
  }, [initialNote]);

  const scheduleSave = (next: string) => {
    if (debounceRef.current) {
      window.clearTimeout(debounceRef.current);
    }
    debounceRef.current = window.setTimeout(() => {
      onSave(sectionIndex, sectionTitle, next);
    }, 500);
  };

  if (!editing && !value) {
    return (
      <button
        type="button"
        onClick={() => setEditing(true)}
        className="mb-1 text-left text-[13px] text-muted transition hover:text-ink"
      >
        + Добавить пометку…
      </button>
    );
  }

  const rowCount = Math.min(4, Math.max(1, value.split("\n").length));

  return (
    <label className="mb-1 block rounded-2xl border border-line bg-paper px-3 py-1.5">
      <span className="sr-only">Пометка к секции {sectionTitle}</span>
      <textarea
        value={value}
        disabled={disabled}
        rows={rowCount}
        placeholder="Ваша пометка (видна только вам)…"
        onChange={(e) => {
          setValue(e.target.value);
          scheduleSave(e.target.value);
        }}
        onBlur={() => {
          if (!value.trim()) setEditing(false);
        }}
        className="block w-full resize-none bg-transparent text-[14px] text-ink outline-none"
      />
    </label>
  );
}
