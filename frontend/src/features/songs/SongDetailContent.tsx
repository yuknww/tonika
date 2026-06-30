import { Link, useSearchParams } from "react-router-dom";

import { ScreenError, ScreenLoading } from "@/components/ScreenState";
import { ArrowLeft, Clock } from "@/design/icons";
import { Eyebrow, RoleChip } from "@/design/ui";
import { ApiError } from "@/lib/api";
import { SongMarkReadyButton } from "@/features/prepare/SongMarkReadyButton";
import { SongPreparePanel } from "@/features/prepare/SongPreparePanel";
import { useSongPrepContext } from "@/features/prepare/hooks";
import { SongCopyPanel } from "@/features/songs/SongCopyPanel";
import { pickPrimaryVersion, useSongDetail } from "@/features/songs/hooks";
import type { SongDetailRead } from "@/features/songs/types";
import { useTeam } from "@/features/teams/TeamProvider";
import { isSongEditorPlus } from "@/lib/accessLevel";

interface SongDetailContentProps {
  teamId: string;
  songId: string;
}

/** Детали песни: разборы, пресеты вида, заметки к секциям. */
export function SongDetailContent({ teamId, songId }: SongDetailContentProps) {
  const [searchParams] = useSearchParams();
  const eventId = searchParams.get("event") ?? undefined;
  const { currentTeam } = useTeam();
  const canEdit = isSongEditorPlus(currentTeam?.access_level ?? "");
  const songQuery = useSongDetail(teamId, songId);
  const prepQuery = useSongPrepContext(teamId, songId);

  const version = songQuery.data ? pickPrimaryVersion(songQuery.data.versions) : null;
  const displayKey =
    prepQuery.data?.active_event?.key ??
    version?.key ??
    songQuery.data?.default_key ??
    songQuery.data?.original_key ??
    "C";

  if (songQuery.isPending || prepQuery.isPending) {
    return <ScreenLoading label="Загружаем песню…" />;
  }

  const lockedError =
    songQuery.error instanceof ApiError &&
    songQuery.error.code === "forbidden" &&
    (songQuery.error.details as { reason?: string } | null)?.reason === "song_locked";
  if (lockedError) {
    return (
      <ScreenError
        title="Песня недоступна на тарифе"
        description="Доступны только самые ранние песни в пределах лимита. Вернитесь на старший тариф, чтобы открыть все."
        action={
          <Link
            to={`/t/${teamId}/songs`}
            className="rounded-2xl bg-ink px-5 py-2.5 text-[14px] font-semibold text-paper"
          >
            К библиотеке
          </Link>
        }
      />
    );
  }

  if (songQuery.isError || prepQuery.isError || !songQuery.data) {
    return (
      <ScreenError
        title="Не удалось загрузить песню"
        description={songQuery.error?.message ?? prepQuery.error?.message}
        action={
          <button
            type="button"
            onClick={() => {
              void songQuery.refetch();
              void prepQuery.refetch();
            }}
            className="rounded-2xl bg-ink px-5 py-2.5 text-[14px] font-semibold text-paper"
          >
            Повторить
          </button>
        }
      />
    );
  }

  const song = songQuery.data;
  const liveEventId = eventId ?? prepQuery.data?.active_event?.event_id;

  return (
    <>
      <SongHeader teamId={teamId} song={song} canEdit={canEdit} />

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center rounded-full bg-ink px-3 py-1.5 font-mono text-[13px] font-bold text-paper shadow-warm">
          {displayKey}
        </span>
        {song.tags.map((tag) => (
          <RoleChip key={tag}>{tag}</RoleChip>
        ))}
      </div>

      <SongPreparePanel teamId={teamId} songId={songId} canEdit={canEdit} />

      <div className="mt-6 space-y-4 pb-8">
        {liveEventId && (
          <div>
            <Link
              to={`/t/${teamId}/events/${liveEventId}/live`}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-ink px-4 py-3.5 text-[15px] font-semibold text-paper shadow-warm transition active:scale-[0.98]"
            >
              Открыть лайв
            </Link>
            <p className="mt-2 inline-flex w-full items-center justify-center gap-1.5 text-[12px] text-muted">
              <Clock width={13} height={13} />
              кэшируется офлайн
            </p>
          </div>
        )}
        <SongMarkReadyButton teamId={teamId} songId={songId} />
      </div>

      <SongCopyPanel teamId={teamId} songId={songId} songTitle={song.title} />
    </>
  );
}

function SongHeader({
  teamId,
  song,
  canEdit,
}: {
  teamId: string;
  song: SongDetailRead;
  canEdit: boolean;
}) {
  const primarySource = song.sources.find((s) => s.url) ?? song.sources[0];
  const metaParts = [
    song.artist ? `Оригинал: ${song.artist}` : null,
    song.bpm ? `${song.bpm} BPM` : null,
    song.meter ?? null,
  ].filter(Boolean);

  return (
    <header className="animate-riseIn flex items-start gap-3">
      <Link
        to={`/t/${teamId}/songs`}
        aria-label="Назад к библиотеке"
        className="mt-1 grid h-10 w-10 shrink-0 place-items-center rounded-full border border-line bg-card text-inkSoft shadow-warm transition active:scale-95 md:hidden"
      >
        <ArrowLeft width={18} height={18} />
      </Link>

      <div className="min-w-0 flex-1">
        <Eyebrow>Библиотека</Eyebrow>
        <h1 className="mt-0.5 font-display text-3xl text-ink md:text-4xl">{song.title}</h1>
        {metaParts.length > 0 && (
          <p className="mt-1 font-mono text-[12px] uppercase tracking-[0.12em] text-muted">
            {metaParts.join(" · ")}
          </p>
        )}
        {primarySource?.url && (
          <a
            href={primarySource.url}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-1.5 inline-flex items-center gap-1.5 font-mono text-[12px] text-ember transition hover:text-emberStrong active:scale-95"
          >
            Открыть оригинал
          </a>
        )}
      </div>

      {canEdit && (
        <Link
          to={`/t/${teamId}/songs/${song.id}/edit`}
          className="shrink-0 rounded-2xl border border-line bg-card px-4 py-2.5 text-[14px] font-semibold text-ink shadow-warm transition active:scale-[0.98]"
        >
          Править
        </Link>
      )}
    </header>
  );
}
