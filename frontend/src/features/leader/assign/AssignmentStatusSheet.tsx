import { useEffect, useState } from "react";

import { BottomSheet } from "@/components/BottomSheet";
import { Check } from "@/design/icons";
import { StatusPill } from "@/design/ui";
import {
  useDeleteAssignment,
  useUpdateAssignmentStatus,
} from "@/features/assignments/hooks";
import type { CoverageAssignmentRead } from "@/features/leader/types";
import { toUiStatus, type ApiAssignmentStatus } from "@/lib/assignmentStatus";

interface AssignmentStatusSheetProps {
  open: boolean;
  onClose: () => void;
  teamId: string;
  eventId: string;
  assignment: CoverageAssignmentRead | null;
}

const STATUS_OPTIONS: { value: ApiAssignmentStatus; label: string; className: string }[] = [
  { value: "confirmed", label: "Буду", className: "bg-sage text-white" },
  { value: "declined", label: "Не могу", className: "bg-claretSoft text-claret" },
  { value: "maybe", label: "Под вопросом", className: "bg-emberSoft text-emberStrong" },
  { value: "pending", label: "Нет ответа", className: "border border-line bg-card text-inkSoft" },
];

/** Bottom-sheet: смена ответа участника от имени лидера. */
export function AssignmentStatusSheet({
  open,
  onClose,
  teamId,
  eventId,
  assignment,
}: AssignmentStatusSheetProps) {
  const statusMutation = useUpdateAssignmentStatus();
  const deleteMutation = useDeleteAssignment();
  const [comment, setComment] = useState("");

  useEffect(() => {
    if (open && assignment) {
      setComment(assignment.comment ?? "");
    }
  }, [open, assignment?.assignment_id, assignment?.comment]);

  if (!assignment) return null;

  const submitStatus = (status: ApiAssignmentStatus) => {
    statusMutation.mutate(
      {
        teamId,
        eventId,
        assignmentId: assignment.assignment_id,
        payload: { status, comment: comment.trim() || null },
      },
      { onSuccess: onClose },
    );
  };

  const handleSaveComment = () => {
    submitStatus(assignment.status as ApiAssignmentStatus);
  };

  const handleRemove = () => {
    deleteMutation.mutate(
      { teamId, eventId, assignmentId: assignment.assignment_id },
      { onSuccess: onClose },
    );
  };

  const commentDirty = comment.trim() !== (assignment.comment ?? "").trim();

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={`Ответ: ${assignment.display_name}`}
    >
      <p className="text-[13px] text-muted">{assignment.role_names.join(", ") || "—"}</p>
      <div className="mt-2">
        <StatusPill status={toUiStatus(assignment.status)} />
      </div>

      <div className="mt-5 flex flex-col gap-2">
        {STATUS_OPTIONS.map((opt) => (
          <button
            key={opt.value}
            type="button"
            disabled={statusMutation.isPending}
            onClick={() => submitStatus(opt.value)}
            className={`flex min-h-11 items-center gap-3 rounded-2xl px-4 py-3 text-left text-[14px] font-semibold transition active:scale-[0.98] disabled:opacity-50 ${opt.className} ${
              assignment.status === opt.value ? "ring-2 ring-ink ring-offset-2 ring-offset-card" : ""
            }`}
          >
            {opt.value === "confirmed" && (
              <span className="grid h-8 w-8 place-items-center rounded-full bg-black/10">
                <Check width={16} height={16} />
              </span>
            )}
            {opt.label}
          </button>
        ))}
      </div>

      <div className="mt-5">
        <label
          htmlFor="leader-status-comment"
          className="mb-2 block text-[13px] font-semibold text-inkSoft"
        >
          Комментарий
        </label>
        <textarea
          id="leader-status-comment"
          rows={2}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder="Необязательно"
          className="block min-h-11 w-full min-w-0 resize-none rounded-2xl border border-line bg-paper px-3 py-2.5 text-[14px] text-ink outline-none placeholder:text-muted focus:border-ember focus:ring-2 focus:ring-ember/20"
        />
      </div>

      {commentDirty && (
        <button
          type="button"
          disabled={statusMutation.isPending}
          onClick={handleSaveComment}
          className="mt-4 flex min-h-11 w-full items-center justify-center rounded-2xl bg-ink px-4 py-3 text-[14px] font-semibold text-paper transition active:scale-[0.98] disabled:opacity-50"
        >
          Сохранить комментарий
        </button>
      )}

      <button
        type="button"
        disabled={deleteMutation.isPending}
        onClick={handleRemove}
        className="mt-4 flex min-h-11 w-full items-center justify-center rounded-2xl border border-claretSoft px-4 py-3 text-[14px] font-semibold text-claret transition hover:bg-claretSoft active:scale-[0.98] disabled:opacity-50"
      >
        Снять с служения
      </button>
    </BottomSheet>
  );
}
