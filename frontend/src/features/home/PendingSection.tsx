import { useNavigate } from "react-router-dom";

import { Eyebrow, RoleChip } from "@/design/ui";
import type { MePending } from "@/features/me/types";
import {
  confirmedPayload,
  useUpdateAssignmentStatus,
} from "@/features/assignments/hooks";
import { formatPendingTitle, formatTime } from "@/lib/dates";

interface PendingSectionProps {
  items: MePending[];
}

/** Блок «Ждёт ответа» с быстрым подтверждением. */
export function PendingSection({ items }: PendingSectionProps) {
  if (items.length === 0) return null;

  return (
    <section className="animate-riseIn rounded-4xl border border-line bg-card p-5 shadow-warm">
      <div className="flex items-center justify-between">
        <h3 className="font-display text-xl text-ink">Ждёт ответа</h3>
        <span className="rounded-full bg-emberSoft px-2 py-0.5 text-[12px] font-bold text-emberStrong">
          {items.length}
        </span>
      </div>

      <div className="mt-4 space-y-3">
        {items.map((item) => (
          <PendingCard key={item.assignment_id} item={item} />
        ))}
      </div>
    </section>
  );
}

function PendingCard({ item }: { item: MePending }) {
  const navigate = useNavigate();
  const mutation = useUpdateAssignmentStatus();

  const soundcheck = item.soundcheck_datetime
    ? `саундчек ${formatTime(item.soundcheck_datetime)}`
    : null;
  const rehearsal = item.rehearsal_datetime
    ? `репетиция ${formatTime(item.rehearsal_datetime)}`
    : null;
  const meta = [soundcheck, rehearsal].filter(Boolean).join(" · ");

  const handleConfirm = () => {
    mutation.mutate({
      teamId: item.team_id,
      eventId: item.event_id,
      assignmentId: item.assignment_id,
      payload: confirmedPayload(),
    });
  };

  const goConfirm = (choice: "declined" | "maybe") => {
    navigate(`/t/${item.team_id}/events/${item.event_id}?confirm=${choice}`);
  };

  return (
    <div className="rounded-3xl bg-paper p-4">
      <Eyebrow>{item.team_name}</Eyebrow>
      <p className="mt-1 font-display text-lg text-ink">{formatPendingTitle(item.service_datetime)}</p>
      <p className="mt-0.5 text-[13px] text-muted">{item.title}</p>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {item.my_role_names.map((role) => (
          <RoleChip key={role}>{role}</RoleChip>
        ))}
        {meta && <span className="text-[13px] text-muted">{meta}</span>}
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2">
        <button
          type="button"
          disabled={mutation.isPending}
          onClick={handleConfirm}
          className="min-h-11 rounded-2xl bg-sage py-2.5 text-[13px] font-semibold text-white transition active:scale-95 disabled:opacity-60"
        >
          Буду
        </button>
        <button
          type="button"
          onClick={() => goConfirm("declined")}
          className="min-h-11 rounded-2xl bg-claretSoft py-2.5 text-[13px] font-semibold text-claret transition active:scale-95"
        >
          Не могу
        </button>
        <button
          type="button"
          onClick={() => goConfirm("maybe")}
          className="min-h-11 rounded-2xl bg-emberSoft py-2.5 text-[13px] font-semibold text-emberStrong transition active:scale-95"
        >
          Под?
        </button>
      </div>
    </div>
  );
}
