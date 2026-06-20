import { useParams } from "react-router-dom";

import { SongDetailContent } from "@/features/songs/SongDetailContent";

/** Страница песни в контексте команды. */
export function SongDetailPage() {
  const { teamId, songId } = useParams<{ teamId: string; songId: string }>();

  if (!teamId || !songId) {
    return null;
  }

  return <SongDetailContent teamId={teamId} songId={songId} />;
}
