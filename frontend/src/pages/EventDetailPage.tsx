import { useParams } from "react-router-dom";

import { EventDetailContent } from "@/features/events/EventDetailContent";

/** Детали служения в контексте команды. */
export function EventDetailPage() {
  const { teamId, eventId } = useParams<{ teamId: string; eventId: string }>();

  if (!teamId || !eventId) {
    return null;
  }

  return <EventDetailContent teamId={teamId} eventId={eventId} />;
}
