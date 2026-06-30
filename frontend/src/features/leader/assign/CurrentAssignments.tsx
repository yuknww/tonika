import { useState } from "react";

import { StatusPill } from "@/design/ui";
import { AssignmentStatusSheet } from "@/features/leader/assign/AssignmentStatusSheet";
import type { CoverageRead } from "@/features/leader/types";
import { toUiStatus } from "@/lib/assignmentStatus";

interface CurrentAssignmentsProps {
  teamId: string;
  eventId: string;
  coverage: CoverageRead;
}

/** Текущие назначения — компактный список, смена ответа через sheet. */
export function CurrentAssignments({ teamId, eventId, coverage }: CurrentAssignmentsProps) {
  const [statusAssignmentId, setStatusAssignmentId] = useState<string | null>(null);

  const statusTarget =
    coverage.assignments.find((a) => a.assignment_id === statusAssignmentId) ?? null;

  if (coverage.assignments.length === 0) {
    return (
      <section className="mt-6 rounded-4xl border border-line bg-card p-5 text-[14px] text-muted shadow-warm">
        Назначений пока нет — добавьте участника через состав служения выше.
      </section>
    );
  }

  return (
    <>
      <section className="mt-6 rounded-4xl border border-line bg-card p-5 shadow-warm">
        <h2 className="font-display text-xl text-ink">Текущие назначения</h2>
        <p className="mt-0.5 text-[13px] text-muted">Нажмите на строку, чтобы изменить ответ</p>
        <ul className="mt-3 space-y-2">
          {coverage.assignments.map((a) => (
            <li key={a.assignment_id}>
              <button
                type="button"
                onClick={() => setStatusAssignmentId(a.assignment_id)}
                className="flex w-full min-h-11 items-start gap-3 rounded-3xl bg-paper p-4 text-left transition hover:bg-emberSoft active:scale-[0.99]"
              >
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-card font-display text-sm text-inkSoft">
                  {a.display_name.charAt(0)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-ink">{a.display_name}</p>
                  <p className="text-[12px] text-muted">{a.role_names.join(", ") || "—"}</p>
                  <div className="mt-2">
                    <StatusPill status={toUiStatus(a.status)} />
                  </div>
                </div>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <AssignmentStatusSheet
        open={statusAssignmentId !== null}
        onClose={() => setStatusAssignmentId(null)}
        teamId={teamId}
        eventId={eventId}
        assignment={statusTarget}
      />
    </>
  );
}
