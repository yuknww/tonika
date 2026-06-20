import { useParams } from "react-router-dom";

import { SetlistEditorContent } from "@/features/setlist/SetlistEditorContent";

/** Страница редактора сет-листа (leader+). */
export function SetlistEditPage() {
  const { teamId, eventId } = useParams<{ teamId: string; eventId: string }>();

  if (!teamId || !eventId) {
    return null;
  }

  return <SetlistEditorContent teamId={teamId} eventId={eventId} />;
}
