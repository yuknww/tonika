import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { eventsApi } from "@/features/events/api";
import { ApiError } from "@/lib/api";
import type {
  EventCreate,
  EventRead,
  EventUpdate,
  SeriesCreate,
  ServicesScope,
  ServicesTimeRange,
} from "@/features/events/types";
import type { MeEvent } from "@/features/me/types";
import { useMeHome } from "@/features/me/hooks";

export function useTeamEvents(
  teamId: string | null,
  scope: ServicesScope = "all",
  timeRange: ServicesTimeRange = "upcoming",
) {
  const eventsQuery = useQuery({
    queryKey: ["teams", teamId, "events"],
    queryFn: () => eventsApi.list(teamId!),
    enabled: Boolean(teamId),
  });

  const meHomeQuery = useMeHome();
  const myEventsByTeam = buildMyEventsMap(meHomeQuery.data);

  const filtered = filterEvents(
    eventsQuery.data ?? [],
    scope,
    timeRange,
    teamId,
    myEventsByTeam,
  );

  return {
    ...eventsQuery,
    data: filtered,
    myEventsByTeam,
  };
}

/** Полный (нефильтрованный) список событий команды. */
export function useTeamEventList(teamId: string | null) {
  return useQuery({
    queryKey: ["teams", teamId, "events"],
    queryFn: () => eventsApi.list(teamId!),
    enabled: Boolean(teamId),
  });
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
    queryFn: () => eventsApi.setlistForView(teamId!, eventId!),
    enabled: Boolean(teamId && eventId),
    // 404 уже обрабатывается в setlistForView; остальные ошибки — без лишних ретраев.
    retry: (failureCount, error) =>
      !(error instanceof ApiError && error.status === 404) && failureCount < 2,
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

export function useCreateEvent(teamId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: EventCreate) => eventsApi.create(teamId, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["teams", teamId, "events"] });
      void queryClient.invalidateQueries({ queryKey: ["me", "home"] });
    },
  });
}

export function useUpdateEvent(teamId: string, eventId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: EventUpdate) => eventsApi.update(teamId, eventId, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["teams", teamId, "events"] });
      void queryClient.invalidateQueries({ queryKey: ["teams", teamId, "events", eventId] });
      void queryClient.invalidateQueries({ queryKey: ["me", "home"] });
    },
  });
}

export function useDeleteEvent(teamId: string, eventId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => eventsApi.delete(teamId, eventId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["teams", teamId, "events"] });
      queryClient.removeQueries({ queryKey: ["teams", teamId, "events", eventId] });
      void queryClient.invalidateQueries({ queryKey: ["me", "home"] });
    },
  });
}

export function useCreateEventSeries(teamId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: SeriesCreate) => eventsApi.createSeries(teamId, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["teams", teamId, "events"] });
      void queryClient.invalidateQueries({ queryKey: ["me", "home"] });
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
  timeRange: ServicesTimeRange,
  teamId: string | null,
  myEvents: Map<string, MeEvent>,
): EventRead[] {
  const now = new Date();
  const byTime = events.filter((e) => {
    const dt = new Date(e.service_datetime);
    return timeRange === "upcoming" ? dt >= now : dt < now;
  });

  let scoped = byTime;

  if (scope === "rehearsals") {
    scoped = byTime.filter(
      (e) => e.type === "rehearsal" || e.type?.includes("rehearsal") === true,
    );
  } else if (scope === "mine" && teamId) {
    const myIds = new Set(
      [...myEvents.values()].filter((e) => e.team_id === teamId).map((e) => e.event_id),
    );
    scoped = byTime.filter((e) => myIds.has(e.id));
  }

  const dir = timeRange === "upcoming" ? 1 : -1;
  return scoped.sort(
    (a, b) =>
      dir * (new Date(a.service_datetime).getTime() - new Date(b.service_datetime).getTime()),
  );
}
