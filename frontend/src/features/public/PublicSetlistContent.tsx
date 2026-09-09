import { Link } from "react-router-dom";

import { ScreenEmpty, ScreenError, ScreenLoading } from "@/components/ScreenState";
import { Mark } from "@/design/ui";
import { usePublicSetlist } from "@/features/public/hooks";
import { formatEventEyebrow } from "@/lib/dates";

interface PublicSetlistContentProps {
  token: string;
}

/** Гостевой просмотр опубликованного сет-листа (без авторизации). */
export function PublicSetlistContent({ token }: PublicSetlistContentProps) {
  const query = usePublicSetlist(token);

  if (query.isPending) {
    return <ScreenLoading label="Загружаем сет-лист…" />;
  }

  if (query.isError || !query.data) {
    return (
      <ScreenError
        title="Сет-лист недоступен"
        description={
          query.error?.message ??
          "Ссылка недействительна или сет-лист ещё не опубликован."
        }
        action={
          <Link
            to="/welcome"
            className="rounded-2xl bg-ink px-5 py-2.5 text-[14px] font-semibold text-paper"
          >
            На главную
          </Link>
        }
      />
    );
  }

  const data = query.data;
  const items = [...data.items].sort((a, b) => a.position - b.position);

  return (
    <div className="mx-auto w-full max-w-lg px-5 py-8 md:max-w-2xl md:px-8">
      <header className="animate-riseIn text-center">
        <Mark size={40} />
        <p className="mt-4 text-[13px] font-semibold uppercase tracking-[0.14em] text-muted">
          {data.team_name}
        </p>
        <h1 className="mt-2 font-display text-3xl text-ink md:text-4xl">{data.event_title}</h1>
        <p className="mt-2 text-[15px] text-muted">{formatEventEyebrow(data.service_datetime)}</p>
        {data.location && (
          <p className="mt-1 text-[14px] text-muted">{data.location}</p>
        )}
      </header>

      {data.setlist_notes && (
        <p className="animate-riseIn mt-6 rounded-3xl border border-line bg-card px-4 py-3 text-[14px] text-inkSoft shadow-warm">
          {data.setlist_notes}
        </p>
      )}

      {items.length === 0 ? (
        <div className="mt-8">
          <ScreenEmpty title="Сет-лист пуст" description="Песни ещё не добавлены." />
        </div>
      ) : (
        <ol className="animate-riseIn mt-8 space-y-3">
          {items.map((item, index) => (
            <li
              key={`${item.position}-${item.song_title}`}
              className="rounded-3xl border border-line bg-card p-4 shadow-warm"
            >
              <div className="flex items-start gap-3">
                <span className="font-display text-2xl leading-none text-muted/70">
                  {index + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-ink">{item.song_title}</p>
                  {item.song_artist && (
                    <p className="truncate text-[13px] text-muted">{item.song_artist}</p>
                  )}
                  {item.transition && (
                    <p className="mt-1 text-[13px] text-emberStrong">→ {item.transition}</p>
                  )}
                  {item.notes && (
                    <p className="mt-1 text-[13px] text-muted">{item.notes}</p>
                  )}
                </div>
                {item.key && (
                  <span className="shrink-0 rounded-lg bg-ink px-2.5 py-1 font-mono text-[13px] font-bold text-paper">
                    {item.key}
                  </span>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}

      <p className="mt-10 text-center text-[12px] text-muted">
        Публичный просмотр ·{" "}
        <Link to="/welcome" className="font-semibold text-emberStrong underline-offset-2 hover:underline">
          Tonika
        </Link>
      </p>
    </div>
  );
}
