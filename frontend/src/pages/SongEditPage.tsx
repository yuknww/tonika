import { useParams } from "react-router-dom";

import { SongEditorContent } from "@/features/songs/SongEditorContent";
import { useAuth } from "@/features/auth/AuthProvider";

/** Страница редактора песни (создание и правка). */
export function SongEditPage() {
  const { teamId, songId } = useParams<{ teamId: string; songId: string }>();
  const { user } = useAuth();

  if (!teamId || !songId) {
    return null;
  }

  return <SongEditorContent key={`${user?.id ?? ""}:${teamId}:${songId}`} teamId={teamId} songId={songId} />;
}
