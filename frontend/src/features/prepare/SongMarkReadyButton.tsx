import { useState } from "react";

import { ToastBanner } from "@/components/ToastBanner";
import { useSetPrepareSongStatus, useSongPrepContext } from "@/features/prepare/hooks";

interface SongMarkReadyButtonProps {
  teamId: string;
  songId: string;
}

/** Кнопка «Отметить разобранным» при активном служении с песней в сете. */
export function SongMarkReadyButton({ teamId, songId }: SongMarkReadyButtonProps) {
  const prepQuery = useSongPrepContext(teamId, songId);
  const activeEvent = prepQuery.data?.active_event ?? null;
  const statusMutation = useSetPrepareSongStatus(teamId);
  const [statusError, setStatusError] = useState<string | null>(null);

  if (!activeEvent) {
    return null;
  }

  const handleMarkReady = () => {
    setStatusError(null);
    statusMutation.mutate(
      { eventId: activeEvent.event_id, songId, data: { status: "ready" } },
      {
        onError: (err) => {
          setStatusError(
            err instanceof Error ? err.message : "Не удалось отметить песню разобранной",
          );
        },
      },
    );
  };

  return (
    <>
      <button
        type="button"
        disabled={statusMutation.isPending || activeEvent.prep_status === "ready"}
        onClick={handleMarkReady}
        className="flex w-full items-center justify-center gap-2 rounded-2xl bg-sage px-4 py-3.5 text-[15px] font-semibold text-paper shadow-warm transition active:scale-[0.98] disabled:opacity-50"
      >
        {activeEvent.prep_status === "ready" ? "Разобрано ✓" : "Отметить разобранным"}
      </button>
      {statusError && <ToastBanner message={statusError} onDismiss={() => setStatusError(null)} />}
    </>
  );
}
