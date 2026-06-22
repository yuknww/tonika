import { useParams } from "react-router-dom";

import { CoverageContent } from "@/features/leader/CoverageContent";

/** Страница явки события (leader+). */
export function CoveragePage() {
  const { teamId, eventId } = useParams<{ teamId: string; eventId: string }>();

  if (!teamId || !eventId) {
    return null;
  }

  return <CoverageContent teamId={teamId} eventId={eventId} />;
}
