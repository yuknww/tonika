import type { AssignmentRead } from "@/features/events/types";
import type { ApiAssignmentStatus } from "@/lib/assignmentStatus";
import { api } from "@/lib/api";

export interface AssignmentStatusPayload {
  status: ApiAssignmentStatus;
  comment?: string | null;
}

export interface AssignmentCreatePayload {
  membership_id: string;
  team_role_ids: string[];
}

export const assignmentsApi = {
  create: (teamId: string, eventId: string, payload: AssignmentCreatePayload) =>
    api.post<AssignmentRead>(`/teams/${teamId}/events/${eventId}/assignments`, payload),

  delete: (teamId: string, eventId: string, assignmentId: string) =>
    api.delete<void>(`/teams/${teamId}/events/${eventId}/assignments/${assignmentId}`),

  updateStatus: (
    teamId: string,
    eventId: string,
    assignmentId: string,
    payload: AssignmentStatusPayload,
  ) =>
    api.patch<AssignmentRead>(
      `/teams/${teamId}/events/${eventId}/assignments/${assignmentId}/status`,
      payload,
    ),
};
