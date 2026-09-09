import { useEffect, useMemo, useState } from "react";

import { ScreenEmpty, ScreenLoading } from "@/components/ScreenState";
import { Music } from "@/design/icons";
import { useTeamSongs } from "@/features/events/hooks";
import type { SetlistItemRead, SongRead } from "@/features/events/types";
import { useAddSetlistItem } from "@/features/setlist/hooks";
import { formatLastSung } from "@/features/songs/lastSung";

interface AddSongPanelProps {
  teamId: string;
  eventId: string;
  existingItems: SetlistItemRead[];
  open: boolean;
  onClose: () => void;
}

/** Модальная панель выбора песни из библиотеки команды. */
export function AddSongPanel({
  teamId,
  eventId,
  existingItems,
  open,
  onClose,
}: AddSongPanelProps) {
  const [search, setSearch] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const songsQuery = useTeamSongs(open ? teamId : null);
  const addMutation = useAddSetlistItem(teamId, eventId);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQ(search.trim().toLowerCase()), 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    if (!open) {
      setSearch("");
      setDebouncedQ("");
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const usedSongIds = useMemo(
    () => new Set(existingItems.map((item) => item.song_id)),
    [existingItems],
  );

  const filtered = useMemo(() => {
    const songs = songsQuery.data ?? [];
    if (!debouncedQ) return songs;
    return songs.filter((song) => matchesSongQuery(song, debouncedQ));
  }, [songsQuery.data, debouncedQ]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-0 backdrop-blur-sm md:items-center md:p-5"
      role="presentation"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-song-title"
        className="animate-riseIn flex max-h-[85vh] w-full max-w-lg flex-col rounded-t-4xl border border-line bg-card shadow-warmLg md:rounded-4xl"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="flex items-center justify-between border-b border-lineSoft px-5 py-4">
          <div>
            <h2 id="add-song-title" className="font-display text-xl text-ink">
              Добавить песню
            </h2>
            <p className="mt-0.5 text-[13px] text-muted">Из библиотеки команды</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid h-10 w-10 place-items-center rounded-full border border-line bg-paper text-inkSoft"
            aria-label="Закрыть"
          >
            ×
          </button>
        </header>

        <div className="px-5 pt-4">
          <label className="block">
            <span className="sr-only">Поиск песни</span>
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Название или исполнитель…"
              autoFocus
              className="w-full rounded-2xl border border-line bg-paper px-4 py-3 text-[16px] text-ink outline-none focus:border-ember focus:ring-2 focus:ring-emberSoft"
            />
          </label>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {songsQuery.isPending ? (
            <ScreenLoading label="Загружаем песни…" />
          ) : filtered.length === 0 ? (
            <ScreenEmpty
              title="Песни не найдены"
              description={
                debouncedQ
                  ? "Попробуйте другой запрос или добавьте песню в библиотеку."
                  : "В библиотеке пока нет песен."
              }
            />
          ) : (
            <ul className="space-y-2">
              {filtered.map((song) => {
                const alreadyAdded = usedSongIds.has(song.id);
                return (
                  <li key={song.id}>
                    <button
                      type="button"
                      disabled={alreadyAdded || addMutation.isPending}
                      onClick={() => {
                        addMutation.mutate(
                          {
                            song_id: song.id,
                            key: song.default_key,
                          },
                          { onSuccess: onClose },
                        );
                      }}
                      className="flex w-full items-center gap-3 rounded-3xl border border-line bg-paper p-3.5 text-left transition hover:bg-emberSoft/50 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-card text-emberStrong">
                        <Music width={18} height={18} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold text-ink">{song.title}</p>
                        <p className="truncate text-[13px] text-muted">
                          {[song.artist, song.default_key, formatLastSung(song.last_sung_at)]
                            .filter(Boolean)
                            .join(" · ") || "—"}
                        </p>
                      </div>
                      {alreadyAdded && (
                        <span className="shrink-0 text-[12px] font-semibold text-muted">
                          Уже в списке
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {addMutation.isError && (
          <p className="mx-5 mb-4 rounded-2xl bg-claretSoft px-3 py-2 text-[13px] text-claret">
            {addMutation.error.message}
          </p>
        )}
      </div>
    </div>
  );
}

function matchesSongQuery(song: SongRead, query: string): boolean {
  const haystack = [song.title, song.artist, song.default_key]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return haystack.includes(query);
}
