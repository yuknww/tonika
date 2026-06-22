import { useParams } from "react-router-dom";

import { MembersListContent } from "@/features/members/MembersListContent";

/** Список участников команды (member+). */
export function MembersPage() {
  const { teamId } = useParams<{ teamId: string }>();

  if (!teamId) {
    return null;
  }

  return <MembersListContent teamId={teamId} />;
}
