import { useParams } from "react-router-dom";

import { InvitesContent } from "@/features/invites/InvitesContent";

/** Приглашения в команду (leader+). */
export function InvitesPage() {
  const { teamId } = useParams<{ teamId: string }>();

  if (!teamId) {
    return null;
  }

  return <InvitesContent teamId={teamId} />;
}
