import { useParams } from "react-router-dom";

import { AssignContent } from "@/features/leader/AssignContent";

/** Страница назначения и замен (leader+). */
export function AssignPage() {
  const { teamId, eventId } = useParams<{ teamId: string; eventId: string }>();

  if (!teamId || !eventId) {
    return null;
  }

  return <AssignContent teamId={teamId} eventId={eventId} />;
}
