import { useState, type ReactNode } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";

import { BottomSheet } from "@/components/BottomSheet";
import { Check, Clock } from "@/design/icons";
import { useUpdateAssignmentStatus } from "@/features/assignments/hooks";
import type { ApiAssignmentStatus } from "@/lib/assignmentStatus";

function XMarkIcon({ width = 20, height = 20 }: { width?: number; height?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      width={width}
      height={height}
    >
      <path d="M18 6 6 18M6 6l12 12" />
    </svg>
  );
}

function HelpCircleIcon({ width = 20, height = 20 }: { width?: number; height?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      width={width}
      height={height}
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
      <path d="M12 17h.01" strokeWidth={2.2} />
    </svg>
  );
}

type UiChoice = "going" | "no" | "maybe";

const CHOICE_TO_API: Record<UiChoice, ApiAssignmentStatus> = {
  going: "confirmed",
  no: "declined",
  maybe: "maybe",
};

interface ConfirmParticipationProps {
  teamId: string;
  eventId: string;
  assignmentId: string;
  /** Название служения — заголовок панели. */
  title: string;
  initialChoice?: ApiAssignmentStatus;
}

/** Нижняя панель изменения ответа на участие с комментарием. */
export function ConfirmParticipation({
  teamId,
  eventId,
  assignmentId,
  title,
  initialChoice,
}: ConfirmParticipationProps) {
  const navigate = useNavigate();
  const mutation = useUpdateAssignmentStatus();
  const [choice, setChoice] = useState<UiChoice | null>(mapInitial(initialChoice));
  const [comment, setComment] = useState("");

  const handleClose = () => {
    navigate(`/t/${teamId}/events/${eventId}`, { replace: true });
  };

  const handleSubmit = () => {
    if (!choice) return;
    mutation.mutate(
      {
        teamId,
        eventId,
        assignmentId,
        payload: { status: CHOICE_TO_API[choice], comment: comment.trim() || null },
      },
      { onSuccess: handleClose },
    );
  };

  return (
    <BottomSheet open onClose={handleClose} title={title}>
      <div className="grid gap-3">
        <ChoiceButton
          label="Буду"
          uiChoice="going"
          selected={choice}
          onSelect={setChoice}
          className="bg-sage text-white shadow-warm"
          ringClassName="ring-sage"
          icon={<Check width={18} height={18} />}
        />
        <ChoiceButton
          label="Не могу"
          uiChoice="no"
          selected={choice}
          onSelect={setChoice}
          className="bg-claretSoft text-claret"
          ringClassName="ring-claret"
          icon={<XMarkIcon width={18} height={18} />}
        />
        <ChoiceButton
          label="Под вопросом"
          uiChoice="maybe"
          selected={choice}
          onSelect={setChoice}
          className="bg-emberSoft text-emberStrong"
          ringClassName="ring-ember"
          icon={<HelpCircleIcon width={18} height={18} />}
        />
      </div>

      <div className="mt-5">
        <label htmlFor="confirm-comment" className="mb-2 block text-[13px] font-semibold text-inkSoft">
          Комментарий
        </label>
        <textarea
          id="confirm-comment"
          rows={3}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder="Например: смогу только после 18:00"
          className="block min-h-11 w-full min-w-0 resize-none rounded-2xl border border-line bg-paper px-3 py-2.5 text-[15px] text-ink outline-none transition placeholder:text-muted focus:border-ember focus:ring-2 focus:ring-ember/20"
        />
      </div>

      <p className="mt-3 inline-flex items-center gap-1.5 text-[13px] text-muted">
        <Clock width={13} height={13} />
        Лидер получит уведомление сразу
      </p>

      <button
        type="button"
        disabled={!choice || mutation.isPending}
        onClick={handleSubmit}
        className="mt-5 flex min-h-11 w-full items-center justify-center rounded-2xl bg-ink px-5 py-3.5 text-[15px] font-semibold text-paper shadow-warm transition active:scale-[0.98] disabled:opacity-50"
      >
        {mutation.isPending ? "Сохраняем…" : "Сохранить ответ"}
      </button>
    </BottomSheet>
  );
}

function ChoiceButton({
  label,
  uiChoice,
  selected,
  onSelect,
  className,
  ringClassName,
  icon,
}: {
  label: string;
  uiChoice: UiChoice;
  selected: UiChoice | null;
  onSelect: (c: UiChoice) => void;
  className: string;
  ringClassName: string;
  icon: ReactNode;
}) {
  const active = selected === uiChoice;
  return (
    <button
      type="button"
      onClick={() => onSelect(uiChoice)}
      className={`flex w-full items-center gap-3.5 rounded-3xl px-5 py-4 text-left text-[15px] font-semibold transition active:scale-[0.98] ${className} ${
        active ? `ring-2 ring-offset-2 ring-offset-card ${ringClassName}` : ""
      }`}
    >
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-black/10">
        {icon}
      </span>
      {label}
    </button>
  );
}

function mapInitial(status?: ApiAssignmentStatus): UiChoice | null {
  if (status === "declined") return "no";
  if (status === "maybe") return "maybe";
  if (status === "confirmed") return "going";
  return null;
}

/** Режим оверлея ответа: конкретный предвыбор или «edit» без принуждения. */
export type ConfirmMode = ApiAssignmentStatus | "edit";

/** Хук: показывать ли панель ответа и в каком режиме по ?confirm= */
export function useConfirmQuery(): ConfirmMode | null {
  const [params] = useSearchParams();
  const raw = params.get("confirm");
  if (raw === "declined" || raw === "maybe" || raw === "confirmed") return raw;
  if (raw === "edit") return "edit";
  if (raw === "1" || raw === "true") return "maybe";
  return null;
}
