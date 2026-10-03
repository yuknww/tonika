import { BottomSheet } from "@/components/BottomSheet";
import { TransposeControls } from "@/features/chords/components";
import type { ChordDisplayMode } from "@/features/chords/types";
import type { PrepViewPreset } from "@/features/prepare/types";
import type { LiveAutoScrollSpeed, LiveTextSize } from "@/features/live/useLivePrefs";

const PRESETS: { id: PrepViewPreset; label: string }[] = [
  { id: "full", label: "Полный" },
  { id: "lyrics", label: "Текст" },
  { id: "chords", label: "Аккорды" },
  { id: "structure", label: "Структура" },
];

const TEXT_SIZES: { id: LiveTextSize; label: string }[] = [
  { id: "md", label: "A" },
  { id: "lg", label: "A" },
  { id: "xl", label: "A" },
];

const AUTO_SCROLL_SPEEDS: { id: LiveAutoScrollSpeed; label: string }[] = [
  { id: "slow", label: "Медленно" },
  { id: "medium", label: "Средне" },
  { id: "fast", label: "Быстро" },
];

interface LiveSettingsSheetProps {
  open: boolean;
  onClose: () => void;
  preset: PrepViewPreset;
  onSelectPreset: (preset: PrepViewPreset) => void;
  presetPending?: boolean;
  showTranspose: boolean;
  targetKey: string;
  displayMode: ChordDisplayMode;
  onTranspose: (direction: 1 | -1) => void;
  onToggleNashville: () => void;
  textSize: LiveTextSize;
  onTextSizeChange: (size: LiveTextSize) => void;
  autoScrollSpeed: LiveAutoScrollSpeed;
  onAutoScrollSpeedChange: (speed: LiveAutoScrollSpeed) => void;
}

/** Bottom sheet со всеми настройками отображения live mode: режим, транспонирование, шрифт, скорость. */
export function LiveSettingsSheet({
  open,
  onClose,
  preset,
  onSelectPreset,
  presetPending,
  showTranspose,
  targetKey,
  displayMode,
  onTranspose,
  onToggleNashville,
  textSize,
  onTextSizeChange,
  autoScrollSpeed,
  onAutoScrollSpeedChange,
}: LiveSettingsSheetProps) {
  return (
    <BottomSheet open={open} onClose={onClose} title="Настройки экрана" variant="stage">
      <div className="space-y-6">
        <section>
          <p className="mb-2 font-mono text-[12px] uppercase tracking-[0.14em] text-stageDim">Режим</p>
          <div className="flex flex-wrap gap-1 rounded-full bg-white/10 p-1">
            {PRESETS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                disabled={presetPending}
                onClick={() => onSelectPreset(tab.id)}
                className={`min-h-9 shrink-0 grow rounded-full px-3 text-[13px] font-semibold transition active:scale-95 ${
                  preset === tab.id ? "bg-ember text-onAccent" : "text-stageText/80"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </section>

        {showTranspose && (
          <section>
            <p className="mb-2 font-mono text-[12px] uppercase tracking-[0.14em] text-stageDim">
              Тональность
            </p>
            <TransposeControls
              targetKey={targetKey}
              displayMode={displayMode}
              onTranspose={onTranspose}
              onToggleNashville={onToggleNashville}
              variant="stage"
            />
          </section>
        )}

        <section>
          <p className="mb-2 font-mono text-[12px] uppercase tracking-[0.14em] text-stageDim">
            Размер текста
          </p>
          <div className="flex gap-2">
            {TEXT_SIZES.map((option, index) => (
              <button
                key={option.id}
                type="button"
                onClick={() => onTextSizeChange(option.id)}
                aria-pressed={textSize === option.id}
                className={`flex h-11 flex-1 items-center justify-center rounded-2xl transition active:scale-95 ${
                  textSize === option.id ? "bg-ember text-onAccent" : "bg-white/10 text-stageText"
                }`}
                style={{ fontSize: `${16 + index * 4}px` }}
              >
                {option.label}
              </button>
            ))}
          </div>
        </section>

        <section>
          <p className="mb-2 font-mono text-[12px] uppercase tracking-[0.14em] text-stageDim">
            Скорость автоскролла
          </p>
          <div className="flex gap-1 rounded-full bg-white/10 p-1">
            {AUTO_SCROLL_SPEEDS.map((option) => (
              <button
                key={option.id}
                type="button"
                onClick={() => onAutoScrollSpeedChange(option.id)}
                aria-pressed={autoScrollSpeed === option.id}
                className={`min-h-9 flex-1 rounded-full px-3 text-[13px] font-semibold transition active:scale-95 ${
                  autoScrollSpeed === option.id ? "bg-ember text-onAccent" : "text-stageText/80"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </section>

        <p className="text-center text-[12px] text-stageDim">
          Кэшируется офлайн · свайп по тексту меняет песню
        </p>
        <button
          type="button"
          onClick={onClose}
          className="min-h-11 w-full rounded-2xl bg-white/10 px-4 py-3 font-semibold text-stageText transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-glow active:scale-[0.98]"
        >
          Готово
        </button>
      </div>
    </BottomSheet>
  );
}
