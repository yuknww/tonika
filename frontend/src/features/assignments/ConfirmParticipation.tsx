import { useState, type ReactNode } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";

import { ArrowLeft, Check, Clock } from "@/design/icons";
import { Eyebrow } from "@/design/ui";
import { useUpdateAssignmentStatus } from "@/features/assignments/hooks";
import type { ApiAssignmentStatus } from "@/lib/assignmentStatus";
import type { MePending } from "@/features/me/types";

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
  title: string;
  teamName: string;
  serviceDatetime: string;
  roleNames: string[];
  initialChoice?: ApiAssignmentStatus;
  rehearsalLabel?: string | null;
}

/** Экран/панель подтверждения участия с комментарием. */
export function ConfirmParticipation({
  teamId,
  eventId,
  assignmentId,
  title,
  teamName,
  serviceDatetime,
  roleNames,
  initialChoice,
  rehearsalLabel,
}: ConfirmParticipationProps) {
  const navigate = useNavigate();
  const mutation = useUpdateAssignmentStatus();
  const [choice, setChoice] = useState<UiChoice | null>(mapInitial(initialChoice));
  const [comment, setComment] = useState("");

  const handleBack = () => {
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
      { onSuccess: handleBack },
    );
  };

  return (
    <div className="animate-riseIn fixed inset-0 z-30 flex flex-col bg-paper/95 backdrop-blur-sm">
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col overflow-y-auto px-5 pb-14 pt-7">
        <button
          type="button"
          aria-label="Назад"
          onClick={handleBack}
          className="grid h-11 w-11 place-items-center rounded-full border border-line bg-card text-inkSoft shadow-warm transition active:scale-95"
        >
          <ArrowLeft width={18} height={18} />
        </button>

        <div className="mt-8">
          <Eyebrow>Тебя зовут</Eyebrow>
        </div>

        <section className="mt-3 overflow-hidden rounded-4xl bg-gradient-to-b from-stage2 to-stage text-stageText shadow-warmLg">
          <div className="p-6">
            <h2 className="text-balance font-display text-2xl leading-tight">{title}</h2>
            <p className="mt-3 font-mono text-[13px] uppercase tracking-[0.14em] text-stageDim">
              {new Date(serviceDatetime).toLocaleString("ru-RU", {
                weekday: "long",
                hour: "2-digit",
                minute: "2-digit",
              })}
            </p>
            <p className="mt-1 text-[13px] text-stageDim">Команда: {teamName}</p>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              {roleNames.map((role) => (
                <span
                  key={role}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-[12px] font-semibold text-stageText"
                >
                  {role}
                </span>
              ))}
              {rehearsalLabel && (
                <span className="font-mono text-[12px] text-stageDim">{rehearsalLabel}</span>
              )}
            </div>
          </div>
        </section>

        <div className="mt-7 flex flex-col gap-3">
          <ChoiceButton
            label="Буду"
            uiChoice="going"
            selected={choice}
            onSelect={setChoice}
            className="bg-sage text-white shadow-warm"
            icon={<Check width={18} height={18} />}
          />
          <ChoiceButton
            label="Не могу"
            uiChoice="no"
            selected={choice}
            onSelect={setChoice}
            className="bg-claretSoft text-claret"
            icon={<XMarkIcon width={18} height={18} />}
          />
          <ChoiceButton
            label="Под вопросом"
            uiChoice="maybe"
            selected={choice}
            onSelect={setChoice}
            className="bg-emberSoft text-emberStrong"
            icon={<HelpCircleIcon width={18} height={18} />}
          />
        </div>

        <div className="mt-7">
          <label htmlFor="confirm-comment" className="mb-2 block text-[13px] font-semibold text-inkSoft">
            Комментарий
          </label>
          <textarea
            id="confirm-comment"
            rows={3}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Например: смогу только после 18:00"
            className="w-full resize-none rounded-3xl border border-line bg-paper px-4 py-3.5 text-[15px] text-ink outline-none transition placeholder:text-muted focus:border-ember focus:ring-2 focus:ring-ember/20"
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
          className="mt-6 min-h-11 rounded-2xl bg-ink px-5 py-3.5 text-[15px] font-semibold text-paper shadow-warm transition active:scale-[0.98] disabled:opacity-50"
        >
          {mutation.isPending ? "Сохраняем…" : "Сохранить ответ"}
        </button>
      </div>
    </div>
  );
}

function ChoiceButton({
  label,
  uiChoice,
  selected,
  onSelect,
  className,
  icon,
}: {
  label: string;
  uiChoice: UiChoice;
  selected: UiChoice | null;
  onSelect: (c: UiChoice) => void;
  className: string;
  icon: ReactNode;
}) {
  const active = selected === uiChoice;
  return (
    <button
      type="button"
      onClick={() => onSelect(uiChoice)}
      className={`flex w-full items-center gap-3.5 rounded-3xl px-5 py-4 text-left text-[15px] font-semibold transition active:scale-[0.98] ${className} ${
        active ? "ring-2 ring-ink ring-offset-2 ring-offset-paper" : ""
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

/** Хук: показывать ли оверлей подтверждения по ?confirm= */
export function useConfirmQuery(): ApiAssignmentStatus | null {
  const [params] = useSearchParams();
  const raw = params.get("confirm");
  if (raw === "declined" || raw === "maybe" || raw === "confirmed") return raw;
  if (raw === "1" || raw === "true") return "maybe";
  return null;
}

/** Пропсы для Confirm из MePending */
export function pendingToConfirmProps(item: MePending): Omit<ConfirmParticipationProps, "initialChoice"> {
  return {
    teamId: item.team_id,
    eventId: item.event_id,
    assignmentId: item.assignment_id,
    title: item.title,
    teamName: item.team_name,
    serviceDatetime: item.service_datetime,
    roleNames: item.my_role_names,
  };
}
