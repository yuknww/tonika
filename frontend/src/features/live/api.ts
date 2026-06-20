import type { LiveResponse } from "@/features/live/types";
import { api } from "@/lib/api";

export const liveApi = {
  get: (teamId: string, eventId: string) =>
    api.get<LiveResponse>(`/teams/${teamId}/events/${eventId}/live`),
};
