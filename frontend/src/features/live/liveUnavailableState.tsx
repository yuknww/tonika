import { Link } from "react-router-dom";

import { ScreenEmpty, ScreenError, ScreenLoading } from "@/components/ScreenState";
import { LiveScreenShell } from "@/features/live/LiveScreenShell";
import type { useLiveData } from "@/features/live/hooks";

interface Params {
  query: ReturnType<typeof useLiveData>;
  teamId: string;
  eventId: string;
}

/** Экраны загрузки/ошибки/пусто для live mode; возвращает `null`, если можно рендерить контент. */
export function renderLiveUnavailableState({ query, teamId, eventId }: Params) {
  if (query.isPending) {
    return (
      <LiveScreenShell>
        <ScreenLoading label="Загружаем режим служения…" />
      </LiveScreenShell>
    );
  }

  if (query.isError || !query.data) {
    return (
      <LiveScreenShell>
        <ScreenError
          title="Не удалось открыть режим служения"
          description={query.error?.message}
          action={
            <button
              type="button"
              onClick={() => void query.refetch()}
              className="rounded-2xl bg-ember px-5 py-2.5 text-[14px] font-semibold text-onAccent"
            >
              Повторить
            </button>
          }
        />
      </LiveScreenShell>
    );
  }

  if (query.data.songs.length === 0) {
    return (
      <LiveScreenShell>
        <ScreenEmpty
          title="Сет-лист пуст"
          description="Добавьте песни в сет-лист служения, чтобы открыть live mode."
          action={
            <Link
              to={`/t/${teamId}/events/${eventId}`}
              className="inline-block rounded-2xl bg-ember px-5 py-2.5 text-[14px] font-semibold text-onAccent"
            >
              К служению
            </Link>
          }
        />
      </LiveScreenShell>
    );
  }

  return null;
}
