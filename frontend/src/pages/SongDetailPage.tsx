import { Navigate, useParams } from "react-router-dom";

import { SongDetailContent } from "@/features/songs/SongDetailContent";

/** Страница песни в контексте команды. */
export function SongDetailPage() {
  const { teamId, songId } = useParams<{ teamId: string; songId: string }>();

  if (!teamId || !songId) {
    return null;
  }

  if (songId === "new") {
    return <Navigate to={`/t/${teamId}/songs/new/edit`} replace />;
  }

  return <SongDetailContent teamId={teamId} songId={songId} />;
}
