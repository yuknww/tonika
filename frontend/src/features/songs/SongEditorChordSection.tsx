import { useCallback, useState } from "react";

import { ChordEditorWorkspace, type ChordInteraction } from "@/features/chords/edit/ChordEditorWorkspace";
import { FullscreenChordEditor } from "@/features/chords/edit/FullscreenChordEditor";
import { useChordEditor } from "@/features/chords/edit/useChordEditor";
import { useEditorFullscreen } from "@/features/chords/edit/useEditorFullscreen";
import { ChordProHelpTip } from "@/features/songs/ChordProHelpTip";
import { ChordProNotes } from "@/features/songs/ChordProNotes";

interface SongEditorChordSectionProps {
  content: string;
  versionKey: string;
  onContentChange: (value: string) => void;
  onKeyChange: (value: string) => void;
  error?: string | null;
  compact?: boolean;
}

type EditorTab = "visual" | "chordpro";
const tabClass = (active: boolean) =>
  `min-h-11 rounded-2xl px-3 text-[13px] font-semibold transition active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember ${active ? "bg-ink text-paper" : "text-inkSoft"}`;

/** Один черновик и стек отмены для встроенного и полноэкранного редактора. */
export function SongEditorChordSection({
  content, versionKey, onContentChange, onKeyChange, error, compact = false,
}: SongEditorChordSectionProps) {
  const [tab, setTab] = useState<EditorTab>("visual");
  const [interaction, setInteraction] = useState<ChordInteraction>("chords");
  const editor = useChordEditor({ content, onContentChange });
  const fullscreen = useEditorFullscreen();
  const changeInteraction = useCallback((next: ChordInteraction) => {
    setInteraction(next);
    setTab("visual");
    if (next === "chords" && document.activeElement instanceof HTMLInputElement) document.activeElement.blur();
  }, []);
  const controls = (
    <div role="group" aria-label="Режим редактора" className="flex min-w-0 gap-1">
      <button type="button" aria-pressed={tab === "visual" && interaction === "chords"} onClick={() => changeInteraction("chords")} className={tabClass(tab === "visual" && interaction === "chords")}>
        Аккорды
      </button>
      <button type="button" aria-pressed={tab === "visual" && interaction === "words"} onClick={() => changeInteraction("words")} className={tabClass(tab === "visual" && interaction === "words")}>
        Слова
      </button>
      {!fullscreen.open && <button type="button" aria-pressed={tab === "chordpro"} onClick={() => setTab("chordpro")} className={tabClass(tab === "chordpro")}>ChordPro</button>}
    </div>
  );
  const workspace = (
    <ChordEditorWorkspace
      content={content}
      versionKey={versionKey}
      editor={editor}
      interaction={interaction}
      onInteractionChange={changeInteraction}
      onContentChange={onContentChange}
      fullscreen={fullscreen.open}
      compact={compact}
    />
  );

  return (
    <section className="animate-riseIn min-w-0 space-y-4 rounded-4xl border border-line bg-card p-4 shadow-warm sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-xl text-ink">Текст и аккорды</h2>
        <button
          ref={fullscreen.triggerRef}
          type="button"
          onClick={() => { setTab("visual"); fullscreen.setOpen(true); }}
          className="min-h-11 rounded-2xl border border-ember bg-emberSoft px-3 text-[13px] font-semibold text-emberStrong transition active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember"
        >
          На весь экран
        </button>
      </div>
      {!fullscreen.open && controls}
      {!fullscreen.open && tab === "visual" && (
        <>
          <p className="text-[12px] text-muted">{interaction === "chords" ? "Нажмите на нужный слог, затем выберите аккорд. Клавиатура откроется в режиме «Слова»." : "Нажмите на строку, чтобы изменить слова. Аккорды сохранят свои места."}</p>
          {workspace}
        </>
      )}
      {!fullscreen.open && tab === "chordpro" && (
        <label className="block min-w-0">
          <span className="flex items-center gap-1.5 text-[13px] font-semibold text-ink">ChordPro-текст <ChordProHelpTip /></span>
          <textarea required value={content} onChange={(event) => onContentChange(event.target.value)} rows={16} spellCheck={false}
            className="mt-1.5 block w-full min-w-0 max-w-full rounded-2xl border border-line bg-paper px-3 py-3 font-mono text-[16px] leading-relaxed text-ink outline-none focus:border-ember focus:ring-2 focus:ring-emberSoft"
            placeholder="{key: G}&#10;# Куплет&#10;[G]Строка с [D]аккордами" />
        </label>
      )}
      {fullscreen.open && <FullscreenChordEditor viewport={fullscreen.viewport} onClose={fullscreen.close} controls={controls}>{workspace}</FullscreenChordEditor>}
      <label className="block max-w-xs">
        <span className="text-[13px] font-semibold text-ink">Тональность версии</span>
        <input value={versionKey} onChange={(event) => onKeyChange(event.target.value)} placeholder="G"
          className="mt-1.5 block w-full min-w-0 max-w-full rounded-2xl border border-line bg-paper px-3 py-2.5 font-mono text-[16px] text-ink outline-none focus:border-ember focus:ring-2 focus:ring-emberSoft" />
      </label>
      <ChordProNotes content={content} versionKey={versionKey} />
      {error && <p className="rounded-2xl bg-claretSoft px-3 py-2 text-[13px] text-claret">{error}</p>}
    </section>
  );
}
