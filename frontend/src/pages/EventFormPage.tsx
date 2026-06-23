import { useParams } from "react-router-dom";

import { EventFormContent } from "@/features/events/EventFormContent";

/** Создание или редактирование служения (leader+). */
export function EventFormPage() {
  const { teamId, eventId } = useParams<{ teamId: string; eventId?: string }>();

  if (!teamId) {
    return null;
  }

  return <EventFormContent teamId={teamId} eventId={eventId} />;
}
