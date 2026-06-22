import { useEffect, useState } from "react";

import type { MemberRead, SetlistItemRead, SongRead } from "@/features/events/types";
import { TRANSITION_PRESETS } from "@/features/setlist/constants";
import { useMoveSetlistItem, useUpdateSetlistItem } from "@/features/setlist/hooks";

interface SetlistEditorItemProps {
  teamId: string;
  eventId: string;
  item: SetlistItemRead;
  song: SongRead | undefined;
  members: MemberRead[];
  isFirst: boolean;
  isLast: boolean;
}

/** Редактируемая позиция сет-листа с inline-полями. */
export function SetlistEditorItem({
  teamId,
  eventId,
  item,
  song,
  members,
  isFirst,
  isLast,
}: SetlistEditorItemProps) {
  const updateMutation = useUpdateSetlistItem(teamId, eventId);
  const moveMutation = useMoveSetlistItem(teamId, eventId);

  const [key, setKey] = useState(item.key ?? song?.default_key ?? "");
  const [bpm, setBpm] = useState(item.bpm?.toString() ?? "");
  const [leaderId, setLeaderId] = useState(item.leader_membership_id ?? "");
  const [transitionMode, setTransitionMode] = useState(getTransitionMode(item.transition));
  const [customTransition, setCustomTransition] = useState(
    transitionMode === "__custom__" ? (item.transition ?? "") : "",
  );
  const [notes, setNotes] = useState(item.notes ?? "");

  useEffect(() => {
    setKey(item.key ?? song?.default_key ?? "");
    setBpm(item.bpm?.toString() ?? "");
    setLeaderId(item.leader_membership_id ?? "");
    const mode = getTransitionMode(item.transition);
    setTransitionMode(mode);
    setCustomTransition(mode === "__custom__" ? (item.transition ?? "") : "");
    setNotes(item.notes ?? "");
  }, [item, song?.default_key]);

  const isBusy = updateMutation.isPending || moveMutation.isPending;

  const saveField = (payload: Parameters<typeof updateMutation.mutate>[0]["payload"]) => {
    updateMutation.mutate({ itemId: item.id, payload });
  };

  const handleTransitionChange = (value: string) => {
    setTransitionMode(value);
    if (value === "__custom__") return;
    saveField({ transition: value || null });
  };

  const handleCustomTransitionBlur = () => {
    if (transitionMode !== "__custom__") return;
    saveField({ transition: customTransition.trim() || null });
  };

  const handleBpmBlur = () => {
    const trimmed = bpm.trim();
    if (!trimmed) {
      saveField({ bpm: null });
      return;
    }
    const parsed = Number.parseInt(trimmed, 10);
    if (Number.isNaN(parsed)) return;
    saveField({ bpm: parsed });
  };

  return (
    <div className="rounded-3xl border border-line bg-paper p-4 shadow-warm">
      <div className="flex items-start gap-3">
        <span className="font-display text-2xl leading-none text-muted/70">{item.position + 1}</span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold text-ink">{song?.title ?? "Песня"}</p>
          {song?.artist && (
            <p className="truncate text-[13px] text-muted">{song.artist}</p>
          )}
        </div>
        <div className="flex shrink-0 flex-col gap-1">
          <MoveButton
            label="Выше"
            disabled={isFirst || isBusy}
            onClick={() => moveMutation.mutate({ itemId: item.id, direction: "up" })}
          >
            ↑
          </MoveButton>
          <MoveButton
            label="Ниже"
            disabled={isLast || isBusy}
            onClick={() => moveMutation.mutate({ itemId: item.id, direction: "down" })}
          >
            ↓
          </MoveButton>
        </div>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="text-[12px] font-semibold text-muted">Тональность</span>
          <input
            value={key}
            onChange={(event) => setKey(event.target.value)}
            onBlur={() => saveField({ key: key.trim() || null })}
            placeholder="G"
            className="mt-1 w-full rounded-2xl border border-line bg-card px-3 py-2.5 font-mono text-[15px] text-ink outline-none focus:border-ember focus:ring-2 focus:ring-emberSoft"
          />
        </label>

        <label className="block">
          <span className="text-[12px] font-semibold text-muted">BPM</span>
          <input
            inputMode="numeric"
            value={bpm}
            onChange={(event) => setBpm(event.target.value)}
            onBlur={handleBpmBlur}
            placeholder="120"
            className="mt-1 w-full rounded-2xl border border-line bg-card px-3 py-2.5 font-mono text-[15px] text-ink outline-none focus:border-ember focus:ring-2 focus:ring-emberSoft"
          />
        </label>

        <label className="block sm:col-span-2">
          <span className="text-[12px] font-semibold text-muted">Ведущий</span>
          <select
            value={leaderId}
            onChange={(event) => {
              const value = event.target.value;
              setLeaderId(value);
              saveField({ leader_membership_id: value || null });
            }}
            className="mt-1 w-full rounded-2xl border border-line bg-card px-3 py-2.5 text-[15px] text-ink outline-none focus:border-ember focus:ring-2 focus:ring-emberSoft"
          >
            <option value="">Не назначен</option>
            {members.map((member) => (
              <option key={member.membership_id} value={member.membership_id}>
                {member.display_name}
              </option>
            ))}
          </select>
        </label>

        <label className="block sm:col-span-2">
          <span className="text-[12px] font-semibold text-muted">Переход</span>
          <select
            value={transitionMode}
            onChange={(event) => handleTransitionChange(event.target.value)}
            className="mt-1 w-full rounded-2xl border border-line bg-card px-3 py-2.5 text-[15px] text-ink outline-none focus:border-ember focus:ring-2 focus:ring-emberSoft"
          >
            {TRANSITION_PRESETS.map((preset) => (
              <option key={preset.value || "none"} value={preset.value}>
                {preset.label}
              </option>
            ))}
          </select>
        </label>

        {transitionMode === "__custom__" && (
          <label className="block sm:col-span-2">
            <span className="sr-only">Свой переход</span>
            <input
              value={customTransition}
              onChange={(event) => setCustomTransition(event.target.value)}
              onBlur={handleCustomTransitionBlur}
              placeholder="Опишите переход…"
              className="w-full rounded-2xl border border-line bg-card px-3 py-2.5 text-[15px] text-ink outline-none focus:border-ember focus:ring-2 focus:ring-emberSoft"
            />
          </label>
        )}

        <label className="block sm:col-span-2">
          <span className="text-[12px] font-semibold text-muted">Заметки</span>
          <input
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            onBlur={() => saveField({ notes: notes.trim() || null })}
            placeholder="Вступление, partial, модуляция…"
            className="mt-1 w-full rounded-2xl border border-line bg-card px-3 py-2.5 text-[15px] text-ink outline-none focus:border-ember focus:ring-2 focus:ring-emberSoft"
          />
        </label>
      </div>

      {updateMutation.isError && (
        <p className="mt-3 rounded-2xl bg-claretSoft px-3 py-2 text-[13px] text-claret">
          {updateMutation.error.message}
        </p>
      )}
    </div>
  );
}

function MoveButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="grid h-11 w-11 place-items-center rounded-2xl border border-line bg-card font-mono text-lg text-inkSoft transition hover:bg-emberSoft disabled:cursor-not-allowed disabled:opacity-40"
    >
      {children}
    </button>
  );
}

function getTransitionMode(transition: string | null): string {
  if (!transition) return "";
  const preset = TRANSITION_PRESETS.find((item) => item.value === transition);
  return preset ? preset.value : "__custom__";
}
