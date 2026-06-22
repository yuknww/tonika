import { useParams } from "react-router-dom";

import { RolesListContent } from "@/features/roles/RolesListContent";

/** Функции команды (member+). */
export function RolesPage() {
  const { teamId } = useParams<{ teamId: string }>();

  if (!teamId) {
    return null;
  }

  return <RolesListContent teamId={teamId} />;
}
