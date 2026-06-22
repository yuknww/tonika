import { useParams } from "react-router-dom";

import { LeaderHomeContent } from "@/features/leader/LeaderHomeContent";

/** Экран лидера команды (leader+). */
export function LeaderHomePage() {
  const { teamId } = useParams<{ teamId: string }>();

  if (!teamId) {
    return null;
  }

  return <LeaderHomeContent teamId={teamId} />;
}
