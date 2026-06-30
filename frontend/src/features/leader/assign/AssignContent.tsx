import { useState } from "react";
import { Link } from "react-router-dom";

import { ScreenError, ScreenLoading } from "@/components/ScreenState";
import { ArrowLeft } from "@/design/icons";
import { Eyebrow } from "@/design/ui";
import { useEventDetail, useTeamMembers } from "@/features/events/hooks";
import { AddMemberSheet } from "@/features/leader/assign/AddMemberSheet";
import { CompositionSection } from "@/features/leader/assign/CompositionSection";
import { CurrentAssignments } from "@/features/leader/assign/CurrentAssignments";
import { EditCompositionSheet } from "@/features/leader/assign/EditCompositionSheet";
import { MemberPickerSheet } from "@/features/leader/assign/MemberPickerSheet";
import { RemindUnconfirmed } from "@/features/leader/assign/RemindUnconfirmed";
import { SubstitutesSection } from "@/features/leader/assign/SubstitutesSection";
import { membersForRole } from "@/features/leader/assign/utils";
import {
  useCoverage,
  useEventComposition,
  useSubstitutes,
  useTeamRoles,
} from "@/features/leader/hooks";
import { formatEventEyebrow } from "@/lib/dates";

interface AssignContentProps {
  teamId: string;
  eventId: string;
}

/** Назначение участников на событие (подход «от функции»). */
export function AssignContent({ teamId, eventId }: AssignContentProps) {
  const eventQuery = useEventDetail(teamId, eventId);
  const coverageQuery = useCoverage(teamId, eventId);
  const compositionQuery = useEventComposition(teamId, eventId);
  const membersQuery = useTeamMembers(teamId);
  const rolesQuery = useTeamRoles(teamId);
  const substitutesQuery = useSubstitutes(teamId, eventId);

  const [pickRole, setPickRole] = useState<{ id: string; name: string } | null>(null);
  const [addMemberOpen, setAddMemberOpen] = useState(false);
  const [editCompositionOpen, setEditCompositionOpen] = useState(false);

  const isLoading =
    eventQuery.isPending ||
    coverageQuery.isPending ||
    compositionQuery.isPending ||
    membersQuery.isPending ||
    rolesQuery.isPending;

  if (isLoading) {
    return <ScreenLoading label="Загружаем назначения…" />;
  }

  if (coverageQuery.isError || !coverageQuery.data) {
    return (
      <ScreenError
        title="Не удалось загрузить назначения"
        description={coverageQuery.error?.message}
        action={
          <button
            type="button"
            onClick={() => void coverageQuery.refetch()}
            className="rounded-2xl bg-ink px-5 py-2.5 text-[14px] font-semibold text-paper"
          >
            Повторить
          </button>
        }
      />
    );
  }

  if (compositionQuery.isError || !compositionQuery.data) {
    return (
      <ScreenError
        title="Не удалось загрузить состав служения"
        description={compositionQuery.error?.message}
        action={
          <button
            type="button"
            onClick={() => void compositionQuery.refetch()}
            className="rounded-2xl bg-ink px-5 py-2.5 text-[14px] font-semibold text-paper"
          >
            Повторить
          </button>
        }
      />
    );
  }

  const event = eventQuery.data;
  const coverage = coverageQuery.data;
  const composition = compositionQuery.data;
  const members = membersQuery.data ?? [];
  const roles = rolesQuery.data ?? [];
  const substitutes = substitutesQuery.data ?? [];

  const assignedIds = new Set(coverage.assignments.map((a) => a.membership_id));
  const availableMembers = members.filter(
    (m) => m.is_active && !assignedIds.has(m.membership_id),
  );

  const pickMembers = pickRole
    ? membersForRole(availableMembers, pickRole.id, assignedIds)
    : [];

  return (
    <>
      <header className="flex items-center gap-3">
        <Link
          to={`/t/${teamId}/events/${eventId}`}
          aria-label="Назад к служению"
          className="grid h-10 w-10 place-items-center rounded-full border border-line bg-card text-inkSoft shadow-warm"
        >
          <ArrowLeft width={18} height={18} />
        </Link>
        <div className="min-w-0 flex-1">
          <Eyebrow>Назначение</Eyebrow>
          <h1 className="mt-0.5 truncate font-display text-2xl text-ink md:text-3xl">
            {event?.title ?? "Служение"}
          </h1>
          {event && (
            <p className="mt-0.5 text-[13px] text-muted">
              {formatEventEyebrow(event.service_datetime)}
            </p>
          )}
        </div>
      </header>

      <CompositionSection
        composition={composition}
        coverage={coverage}
        onAddToRole={(roleId, roleName) => setPickRole({ id: roleId, name: roleName })}
        onEditComposition={() => setEditCompositionOpen(true)}
        onAddMember={() => setAddMemberOpen(true)}
      />

      <CurrentAssignments teamId={teamId} eventId={eventId} coverage={coverage} />

      <RemindUnconfirmed teamId={teamId} eventId={eventId} coverage={coverage} />

      <SubstitutesSection
        teamId={teamId}
        eventId={eventId}
        substitutes={substitutes}
        roles={roles}
        isLoading={substitutesQuery.isPending}
        isError={substitutesQuery.isError}
        onRetry={() => void substitutesQuery.refetch()}
      />

      {pickRole && (
        <MemberPickerSheet
          open={pickRole !== null}
          onClose={() => setPickRole(null)}
          teamId={teamId}
          eventId={eventId}
          roleId={pickRole.id}
          roleName={pickRole.name}
          members={pickMembers}
        />
      )}

      <AddMemberSheet
        open={addMemberOpen}
        onClose={() => setAddMemberOpen(false)}
        teamId={teamId}
        eventId={eventId}
        members={availableMembers}
      />

      <EditCompositionSheet
        open={editCompositionOpen}
        onClose={() => setEditCompositionOpen(false)}
        teamId={teamId}
        eventId={eventId}
        composition={composition}
        teamRoles={roles}
      />
    </>
  );
}
