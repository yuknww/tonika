import type { AssignmentRead } from "@/features/events/types";
import type { ApiAssignmentStatus } from "@/lib/assignmentStatus";
import { api } from "@/lib/api";

export interface AssignmentStatusPayload {
  status: ApiAssignmentStatus;
  comment?: string | null;
}

export const assignmentsApi = {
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
