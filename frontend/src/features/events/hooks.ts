import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { eventsApi } from "@/features/events/api";
import type { EventRead, SeriesCreate, ServicesScope } from "@/features/events/types";
import type { MeEvent } from "@/features/me/types";
import { useMeHome } from "@/features/me/hooks";

export function useTeamEvents(teamId: string | null, scope: ServicesScope = "all") {
  const eventsQuery = useQuery({
    queryKey: ["teams", teamId, "events"],
    queryFn: () => eventsApi.list(teamId!),
    enabled: Boolean(teamId),
  });

  const meHomeQuery = useMeHome();
  const myEventsByTeam = buildMyEventsMap(meHomeQuery.data);

  const filtered = filterEvents(eventsQuery.data ?? [], scope, teamId, myEventsByTeam);

  return {
    ...eventsQuery,
    data: filtered,
    myEventsByTeam,
  };
}

export function useEventDetail(teamId: string | null, eventId: string | null) {
  return useQuery({
    queryKey: ["teams", teamId, "events", eventId],
    queryFn: () => eventsApi.detail(teamId!, eventId!),
    enabled: Boolean(teamId && eventId),
  });
}

export function useEventSetlist(teamId: string | null, eventId: string | null) {
  return useQuery({
    queryKey: ["teams", teamId, "events", eventId, "setlist"],
    queryFn: () => eventsApi.setlist(teamId!, eventId!),
    enabled: Boolean(teamId && eventId),
  });
}

export function useTeamMembers(teamId: string | null) {
  return useQuery({
    queryKey: ["teams", teamId, "members"],
    queryFn: () => eventsApi.members(teamId!),
    enabled: Boolean(teamId),
  });
}

export function useTeamSongs(teamId: string | null) {
  return useQuery({
    queryKey: ["teams", teamId, "songs"],
    queryFn: () => eventsApi.songs(teamId!),
    enabled: Boolean(teamId),
  });
}

export function useCreateEventSeries(teamId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: SeriesCreate) => eventsApi.createSeries(teamId, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["teams", teamId, "events"] });
    },
  });
}

function buildMyEventsMap(home: { week: MeEvent[]; next_event: MeEvent | null } | undefined): Map<string, MeEvent> {
  const map = new Map<string, MeEvent>();
  if (!home) return map;
  if (home.next_event) {
    map.set(home.next_event.event_id, home.next_event);
  }
  for (const event of home.week) {
    map.set(event.event_id, event);
  }
  return map;
}

function filterEvents(
  events: EventRead[],
  scope: ServicesScope,
  teamId: string | null,
  myEvents: Map<string, MeEvent>,
): EventRead[] {
  const upcoming = events.filter((e) => new Date(e.service_datetime) >= new Date());

  if (scope === "rehearsals") {
    return upcoming.filter(
      (e) => e.type === "rehearsal" || e.type?.includes("rehearsal") === true,
    );
  }

  if (scope === "mine" && teamId) {
    const myIds = new Set(
      [...myEvents.values()].filter((e) => e.team_id === teamId).map((e) => e.event_id),
    );
    return upcoming.filter((e) => myIds.has(e.id));
  }

  return upcoming.sort(
    (a, b) => new Date(a.service_datetime).getTime() - new Date(b.service_datetime).getTime(),
  );
}
