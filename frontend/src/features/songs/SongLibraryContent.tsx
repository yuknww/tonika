import { lazy, Suspense, useDeferredValue, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";

import { ScreenEmpty, ScreenError, ScreenLoading } from "@/components/ScreenState";
import { Music } from "@/design/icons";
import { Eyebrow } from "@/design/ui";
import { SongCard } from "@/features/songs/SongCard";
import {
  collectSongKeys,
  collectSongTags,
  filterSongsLibrary,
  useMySongIds,
  useSongList,
  useToLearnCountsBySong,
} from "@/features/songs/hooks";
import type { SongsLibraryScope } from "@/features/songs/types";
import { useTeam } from "@/features/teams/TeamProvider";
import { isSongEditorPlus } from "@/lib/accessLevel";

const SongImportWizard = lazy(() =>
  import("@/features/songs/import/SongImportWizard").then((m) => ({
    default: m.SongImportWizard,
  })),
);

const SCOPES: { id: SongsLibraryScope; label: string }[] = [
  { id: "all", label: "Все песни" },
  { id: "mine", label: "Мои разборы" },
];

/** Библиотека песен команды с поиском и фильтрами. */
export function SongLibraryContent() {
  const { teamId, currentTeam } = useTeam();
  const [scope, setScope] = useState<SongsLibraryScope>("all");
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [tagFilter, setTagFilter] = useState<string | null>(null);
  const [keyFilter, setKeyFilter] = useState<string | null>(null);
  const [importOpen, setImportOpen] = useState(false);

  const songsQuery = useSongList(teamId);
  const mySongIds = useMySongIds(teamId);
  const toLearnCounts = useToLearnCountsBySong(teamId);
  const canEdit = isSongEditorPlus(currentTeam?.access_level ?? "");

  const allTags = useMemo(
    () => collectSongTags(songsQuery.data ?? []),
    [songsQuery.data],
  );
  const allKeys = useMemo(
    () => collectSongKeys(songsQuery.data ?? []),
    [songsQuery.data],
  );

  const filtered = useMemo(
    () =>
      filterSongsLibrary(
        songsQuery.data ?? [],
        scope,
        mySongIds,
        tagFilter,
        keyFilter,
        deferredSearch,
      ),
    [songsQuery.data, scope, mySongIds, tagFilter, keyFilter, deferredSearch],
  );

  const isSearchStale = search !== deferredSearch;

  const totalCount = songsQuery.data?.length ?? 0;
  const hasActiveFilter =
    Boolean(deferredSearch.trim()) ||
    Boolean(tagFilter) ||
    Boolean(keyFilter) ||
    scope === "mine";
  const songsCountLabel =
    hasActiveFilter && filtered.length !== totalCount
      ? `${filtered.length} из ${totalCount} песен`
      : `${totalCount} ${pluralSongs(totalCount)}`;

  if (!teamId) return null;

  if (songsQuery.isPending && !songsQuery.data) {
    return <ScreenLoading label="Загружаем библиотеку…" />;
  }

  if (songsQuery.isError) {
    return (
      <ScreenError
        title="Не удалось загрузить песни"
        description={songsQuery.error?.message}
        action={
          <button
            type="button"
            onClick={() => void songsQuery.refetch()}
            className="rounded-2xl bg-ink px-5 py-2.5 text-[14px] font-semibold text-paper"
          >
            Повторить
          </button>
        }
      />
    );
  }

  return (
    <>
      <header className="animate-riseIn flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between">
        <div className="min-w-0 sm:flex-1">
          <Eyebrow>Песни</Eyebrow>
          <h1 className="mt-1 font-display text-3xl text-ink md:text-4xl">Библиотека</h1>
          <p className="mt-0.5 text-[13px] text-muted">
            {currentTeam?.name ?? "Команда"} · {songsCountLabel}
          </p>
        </div>
        {canEdit && (
          <div className="flex shrink-0 gap-2">
            <button
              type="button"
              onClick={() => setImportOpen(true)}
              className="flex-1 rounded-2xl border border-line bg-card px-4 py-2.5 text-center text-[14px] font-semibold text-ink shadow-warm transition active:scale-[0.98] sm:flex-none"
            >
              Импорт
            </button>
            <Link
              to={`/t/${teamId}/songs/new/edit`}
              className="flex-1 rounded-2xl bg-ink px-4 py-2.5 text-center text-[14px] font-semibold text-paper shadow-warm transition active:scale-[0.98] sm:flex-none"
            >
              Добавить
            </Link>
          </div>
        )}
      </header>

      <label className="mt-5 block">
        <span className="sr-only">Поиск песен</span>
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Название или исполнитель…"
          className={`w-full rounded-2xl border border-line bg-card px-4 py-3.5 text-[16px] text-ink shadow-warm outline-none transition focus:border-ember focus:ring-2 focus:ring-emberSoft ${
            isSearchStale ? "opacity-80" : ""
          }`}
        />
      </label>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {SCOPES.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setScope(tab.id)}
            className={`min-h-9 rounded-full px-4 py-1.5 text-[13px] font-semibold transition active:scale-95 ${
              scope === tab.id ? "bg-ink text-paper" : "text-muted hover:text-ink"
            }`}
          >
            {tab.label}
          </button>
        ))}
        <span
          className="ml-auto grid h-9 w-9 place-items-center rounded-full border border-line bg-card text-inkSoft shadow-warm"
          aria-hidden
        >
          <Music width={17} height={17} />
        </span>
      </div>

      {(allTags.length > 0 || allKeys.length > 0) && (
        <div className="mt-4 space-y-2">
          {allTags.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              <FilterChip active={!tagFilter} onClick={() => setTagFilter(null)} label="Все теги" />
              {allTags.map((tag) => (
                <FilterChip
                  key={tag}
                  active={tagFilter === tag}
                  onClick={() => setTagFilter(tagFilter === tag ? null : tag)}
                  label={tag}
                />
              ))}
            </div>
          )}
          {allKeys.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              <FilterChip
                active={!keyFilter}
                onClick={() => setKeyFilter(null)}
                label="Любая тональность"
              />
              {allKeys.map((key) => (
                <FilterChip
                  key={key}
                  active={keyFilter === key}
                  onClick={() => setKeyFilter(keyFilter === key ? null : key)}
                  label={key}
                  mono
                />
              ))}
            </div>
          )}
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="mt-8">
          <ScreenEmpty
            title={scope === "mine" ? "Нет активных разборов" : "Песни не найдены"}
            description={
              scope === "mine"
                ? "Здесь появятся песни с материалами для ваших функций."
                : search || tagFilter || keyFilter
                  ? "Попробуйте изменить поиск или фильтры."
                  : canEdit
                    ? "Добавьте первую песню в библиотеку команды."
                    : "В библиотеке команды пока нет песен."
            }
            action={
              canEdit && scope === "all" && !search ? (
                <Link
                  to={`/t/${teamId}/songs/new/edit`}
                  className="inline-flex min-h-11 items-center rounded-2xl bg-ink px-5 py-2.5 text-[14px] font-semibold text-paper"
                >
                  Добавить песню
                </Link>
              ) : undefined
            }
          />
        </div>
      ) : (
        <div
          className={`mt-7 grid gap-2.5 pb-8 lg:grid-cols-2 ${isSearchStale ? "opacity-80" : ""}`}
        >
          {filtered.map((song) => (
            <SongCard
              key={song.id}
              song={song}
              teamId={teamId}
              newMaterialsCount={toLearnCounts.get(song.id)?.unopened ?? 0}
            />
          ))}
        </div>
      )}
      {importOpen && (
        <Suspense fallback={<ImportWizardLoading onClose={() => setImportOpen(false)} />}>
          <SongImportWizard
            teamId={teamId}
            open={importOpen}
            onClose={() => setImportOpen(false)}
          />
        </Suspense>
      )}
    </>
  );
}

/** Оверлей, пока lazy-чанк мастера импорта грузится в сеть. */
function ImportWizardLoading({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = "";
    };
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-0 backdrop-blur-sm md:items-center md:p-5"
      role="presentation"
      onClick={onClose}
    >
      <div
        role="status"
        aria-live="polite"
        className="animate-riseIn flex w-full max-w-sm flex-col items-center rounded-t-4xl border border-line bg-card px-6 py-10 shadow-warmLg md:rounded-4xl"
        onClick={(event) => event.stopPropagation()}
      >
        <span className="h-10 w-10 animate-pulse rounded-full bg-emberSoft" aria-hidden />
        <p className="mt-4 text-[15px] font-semibold text-ink">Открываем импорт…</p>
        <button
          type="button"
          onClick={onClose}
          className="mt-5 text-[14px] font-semibold text-muted transition active:scale-95"
        >
          Отмена
        </button>
      </div>
    </div>
  );
}

function pluralSongs(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return "песня";
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return "песни";
  return "песен";
}

function FilterChip({
  label,
  active,
  onClick,
  mono,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
  mono?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`min-h-8 rounded-full px-3 py-1 text-[12px] font-semibold transition active:scale-95 ${
        active ? "bg-ember text-onAccent" : "border border-line bg-card text-muted hover:text-ink"
      } ${mono ? "font-mono" : ""}`}
    >
      {label}
    </button>
  );
}
