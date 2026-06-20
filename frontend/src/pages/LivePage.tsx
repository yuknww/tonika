import { useParams } from "react-router-dom";

import { LiveContent } from "@/features/live/LiveContent";

/** Live mode — полноэкранный режим служения без нижней навигации. */
export function LivePage() {
  const { teamId, eventId } = useParams<{ teamId: string; eventId: string }>();

  if (!teamId || !eventId) {
    return null;
  }

  return <LiveContent teamId={teamId} eventId={eventId} />;
}
