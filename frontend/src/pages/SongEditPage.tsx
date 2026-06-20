import { useParams } from "react-router-dom";

import { SongEditorContent } from "@/features/songs/SongEditorContent";

/** Страница редактора песни (создание и правка). */
export function SongEditPage() {
  const { teamId, songId } = useParams<{ teamId: string; songId: string }>();

  if (!teamId || !songId) {
    return null;
  }

  return <SongEditorContent teamId={teamId} songId={songId} />;
}
