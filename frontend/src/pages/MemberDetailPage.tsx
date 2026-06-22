import { useParams } from "react-router-dom";

import { MemberDetailContent } from "@/features/members/MemberDetailContent";

/** Карточка участника (member+). */
export function MemberDetailPage() {
  const { teamId, membershipId } = useParams<{ teamId: string; membershipId: string }>();

  if (!teamId || !membershipId) {
    return null;
  }

  return <MemberDetailContent teamId={teamId} membershipId={membershipId} />;
}
