import { useMutation, useQueryClient } from "@tanstack/react-query";

import {
  assignmentsApi,
  type AssignmentCreatePayload,
  type AssignmentStatusPayload,
} from "@/features/assignments/api";
import { invalidateLeaderQueries } from "@/features/leader/hooks";
import type { MeHome } from "@/features/me/types";
import type { EventDetailRead } from "@/features/events/types";
import type { ApiAssignmentStatus } from "@/lib/assignmentStatus";

interface StatusMutationVars {
  teamId: string;
  eventId: string;
  assignmentId: string;
  payload: AssignmentStatusPayload;
}

export function useUpdateAssignmentStatus() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ teamId, eventId, assignmentId, payload }: StatusMutationVars) =>
      assignmentsApi.updateStatus(teamId, eventId, assignmentId, payload),
    onMutate: async (vars) => {
      await queryClient.cancelQueries({ queryKey: ["me", "home"] });
      await queryClient.cancelQueries({
        queryKey: ["teams", vars.teamId, "events", vars.eventId],
      });

      const prevHome = queryClient.getQueryData<MeHome>(["me", "home"]);
      const prevEvent = queryClient.getQueryData<EventDetailRead>([
        "teams",
        vars.teamId,
        "events",
        vars.eventId,
      ]);

      if (prevHome) {
        queryClient.setQueryData<MeHome>(["me", "home"], patchMeHome(prevHome, vars));
      }
      if (prevEvent) {
        queryClient.setQueryData<EventDetailRead>(
          ["teams", vars.teamId, "events", vars.eventId],
          patchEventDetail(prevEvent, vars),
        );
      }

      return { prevHome, prevEvent };
    },
    onError: (_err, vars, context) => {
      if (context?.prevHome) {
        queryClient.setQueryData(["me", "home"], context.prevHome);
      }
      if (context?.prevEvent) {
        queryClient.setQueryData(
          ["teams", vars.teamId, "events", vars.eventId],
          context.prevEvent,
        );
      }
    },
    onSettled: (_data, _err, vars) => {
      void queryClient.invalidateQueries({ queryKey: ["me", "home"] });
      void queryClient.invalidateQueries({
        queryKey: ["teams", vars.teamId, "events", vars.eventId],
      });
      void queryClient.invalidateQueries({ queryKey: ["teams", vars.teamId, "events"] });
      invalidateLeaderQueries(queryClient, vars.teamId, vars.eventId);
    },
  });
}

interface CreateAssignmentVars {
  teamId: string;
  eventId: string;
  payload: AssignmentCreatePayload;
}

export function useCreateAssignment() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ teamId, eventId, payload }: CreateAssignmentVars) =>
      assignmentsApi.create(teamId, eventId, payload),
    onSettled: (_data, _err, vars) => {
      invalidateLeaderQueries(queryClient, vars.teamId, vars.eventId);
    },
  });
}

interface DeleteAssignmentVars {
  teamId: string;
  eventId: string;
  assignmentId: string;
}

export function useDeleteAssignment() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ teamId, eventId, assignmentId }: DeleteAssignmentVars) =>
      assignmentsApi.delete(teamId, eventId, assignmentId),
    onSettled: (_data, _err, vars) => {
      invalidateLeaderQueries(queryClient, vars.teamId, vars.eventId);
    },
  });
}

function patchMeHome(home: MeHome, vars: StatusMutationVars): MeHome {
  const { assignmentId, eventId, payload } = vars;
  const status = payload.status;

  const patchEvent = (e: MeHome["next_event"]) => {
    if (!e || e.event_id !== eventId) return e;
    return { ...e, my_status: status };
  };

  return {
    ...home,
    next_event: patchEvent(home.next_event),
    week: home.week.map((e) =>
      e.event_id === eventId ? { ...e, my_status: status } : e,
    ),
    pending: home.pending.filter((p) => p.assignment_id !== assignmentId),
  };
}

function patchEventDetail(event: EventDetailRead, vars: StatusMutationVars): EventDetailRead {
  return {
    ...event,
    assignments: event.assignments.map((a) =>
      a.id === vars.assignmentId
        ? { ...a, status: vars.payload.status, comment: vars.payload.comment ?? a.comment }
        : a,
    ),
  };
}

/** Быстрое подтверждение «Буду» без комментария. */
export function confirmedPayload(): AssignmentStatusPayload {
  return { status: "confirmed" satisfies ApiAssignmentStatus };
}
