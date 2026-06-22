import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";

import { ScreenEmpty, ScreenError, ScreenLoading } from "@/components/ScreenState";
import { ArrowLeft, Clock } from "@/design/icons";
import { Eyebrow } from "@/design/ui";
import { useEventDetail, useTeamMembers, useTeamSongs } from "@/features/events/hooks";
import { AddSongPanel } from "@/features/setlist/AddSongPanel";
import { SetlistEditorList } from "@/features/setlist/SetlistEditorList";
import { useSetlistEditor, useUpdateSetlist } from "@/features/setlist/hooks";
import { publicSetlistUrl } from "@/features/public/api";
import { formatEventEyebrow } from "@/lib/dates";

interface SetlistEditorContentProps {
  teamId: string;
  eventId: string;
}

/** Редактор сет-листа служения для leader+. */
export function SetlistEditorContent({ teamId, eventId }: SetlistEditorContentProps) {
  const eventQuery = useEventDetail(teamId, eventId);
  const setlistQuery = useSetlistEditor(teamId, eventId);
  const membersQuery = useTeamMembers(teamId);
  const songsQuery = useTeamSongs(teamId);
  const updateSetlist = useUpdateSetlist(teamId, eventId);

  const [addOpen, setAddOpen] = useState(false);
  const [setlistNotes, setSetlistNotes] = useState("");
  const [shareToast, setShareToast] = useState<string | null>(null);

  const setlist = setlistQuery.data;
  const items = useMemo(
    () => [...(setlist?.items ?? [])].sort((a, b) => a.position - b.position),
    [setlist?.items],
  );

  useEffect(() => {
    if (setlist) {
      setSetlistNotes(setlist.notes ?? "");
    }
  }, [setlist]);

  const songById = useMemo(
    () => new Map((songsQuery.data ?? []).map((song) => [song.id, song])),
    [songsQuery.data],
  );

  const isLoading =
    eventQuery.isPending ||
    setlistQuery.isPending ||
    membersQuery.isPending ||
    songsQuery.isPending;

  if (isLoading) {
    return <ScreenLoading label="Загружаем редактор…" />;
  }

  if (eventQuery.isError || !eventQuery.data) {
    return (
      <ScreenError
        title="Не удалось загрузить служение"
        description={eventQuery.error?.message}
        action={
          <button
            type="button"
            onClick={() => void eventQuery.refetch()}
            className="rounded-2xl bg-ink px-5 py-2.5 text-[14px] font-semibold text-paper"
          >
            Повторить
          </button>
        }
      />
    );
  }

  if (setlistQuery.isError || !setlist) {
    return (
      <ScreenError
        title="Не удалось открыть сет-лист"
        description={setlistQuery.error?.message}
        action={
          <button
            type="button"
            onClick={() => void setlistQuery.refetch()}
            className="rounded-2xl bg-ink px-5 py-2.5 text-[14px] font-semibold text-paper"
          >
            Повторить
          </button>
        }
      />
    );
  }

  const event = eventQuery.data;
  const members = membersQuery.data ?? [];

  const handlePublish = () => {
    updateSetlist.mutate({ is_published: true });
  };

  const handleNotesBlur = () => {
    const trimmed = setlistNotes.trim();
    if (trimmed === (setlist.notes ?? "")) return;
    updateSetlist.mutate({ notes: trimmed || null });
  };

  const handleCopyPublicLink = async () => {
    if (!setlist.public_token) return;
    try {
      await navigator.clipboard.writeText(publicSetlistUrl(setlist.public_token));
      setShareToast("Публичная ссылка скопирована");
      window.setTimeout(() => setShareToast(null), 3200);
    } catch {
      setShareToast("Не удалось скопировать");
    }
  };

  return (
    <>
      <header className="flex items-start gap-3">
        <Link
          to={`/t/${teamId}/events/${eventId}`}
          aria-label="Назад к служению"
          className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-line bg-card text-inkSoft shadow-warm md:hidden"
        >
          <ArrowLeft width={18} height={18} />
        </Link>
        <div className="min-w-0 flex-1">
          <Eyebrow>{formatEventEyebrow(event.service_datetime)}</Eyebrow>
          <h1 className="mt-0.5 font-display text-3xl text-ink md:text-4xl">{event.title}</h1>
          <p className="mt-1 text-[13px] text-muted">Редактор сет-листа</p>
        </div>
        <PublishBadge published={setlist.is_published} />
      </header>

      <section className="mt-6 rounded-4xl border border-line bg-card p-5 shadow-warm md:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl text-ink">Песни</h2>
            <p className="mt-0.5 text-[13px] text-muted">
              {items.length} {items.length === 1 ? "позиция" : "позиций"} · перетащите для порядка
            </p>
          </div>
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="rounded-2xl bg-ink px-4 py-2.5 text-[14px] font-semibold text-paper shadow-warm transition active:scale-[0.98]"
          >
            Добавить песню
          </button>
        </div>

        {items.length === 0 ? (
          <div className="mt-5">
            <ScreenEmpty
              title="Сет-лист пуст"
              description="Добавьте песни из библиотеки команды — задайте тональность, BPM и переходы."
              action={
                <button
                  type="button"
                  onClick={() => setAddOpen(true)}
                  className="rounded-2xl bg-ember px-5 py-2.5 text-[14px] font-semibold text-white"
                >
                  Добавить первую песню
                </button>
              }
            />
          </div>
        ) : (
          <SetlistEditorList
            teamId={teamId}
            eventId={eventId}
            items={items}
            songById={songById}
            members={members}
          />
        )}

        <p className="mt-4 inline-flex items-center gap-1.5 text-[12px] text-muted">
          <Clock width={13} height={13} /> кэшируется офлайн
        </p>
      </section>

      {setlist.is_published && setlist.public_token && (
        <section className="mt-5 rounded-4xl border border-line bg-card p-5 shadow-warm">
          <h2 className="font-display text-xl text-ink">Публичная ссылка</h2>
          <p className="mt-1 text-[13px] text-muted">
            Гости смогут посмотреть сет-лист без входа в Tonika.
          </p>
          <p className="mt-3 break-all rounded-2xl bg-paper px-3 py-2 font-mono text-[12px] text-inkSoft">
            {publicSetlistUrl(setlist.public_token)}
          </p>
          <button
            type="button"
            onClick={() => void handleCopyPublicLink()}
            className="mt-3 min-h-11 rounded-2xl border border-line bg-paper px-4 py-2.5 text-[14px] font-semibold text-ink transition hover:bg-card"
          >
            Копировать ссылку
          </button>
        </section>
      )}

      <section className="mt-5 rounded-4xl border border-line bg-card p-5 shadow-warm">
        <h2 className="font-display text-xl text-ink">Заметки сет-листа</h2>
        <label className="mt-3 block">
          <span className="sr-only">Общие заметки для команды</span>
          <textarea
            value={setlistNotes}
            onChange={(event) => setSetlistNotes(event.target.value)}
            onBlur={handleNotesBlur}
            rows={3}
            placeholder="Общие указания для команды…"
            className="w-full rounded-2xl border border-line bg-paper px-3 py-3 text-[15px] text-ink outline-none focus:border-ember focus:ring-2 focus:ring-emberSoft"
          />
        </label>
      </section>

      <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center">
        <button
          type="button"
          onClick={handlePublish}
          disabled={setlist.is_published || updateSetlist.isPending}
          className="flex flex-1 items-center justify-center rounded-2xl bg-sage px-4 py-3.5 text-[15px] font-semibold text-white shadow-warm transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {setlist.is_published ? "Уже опубликован" : "Опубликовать команде"}
        </button>
        <Link
          to={`/t/${teamId}/events/${eventId}`}
          className="flex flex-1 items-center justify-center rounded-2xl border border-line bg-card px-4 py-3.5 text-[15px] font-semibold text-ink transition hover:bg-paper"
        >
          К служению
        </Link>
      </div>

      {updateSetlist.isError && (
        <p className="mt-4 rounded-2xl bg-claretSoft px-3 py-2 text-[13px] text-claret">
          {updateSetlist.error.message}
        </p>
      )}

      {shareToast && <p className="mt-3 text-[13px] font-semibold text-sage">{shareToast}</p>}

      <AddSongPanel
        teamId={teamId}
        eventId={eventId}
        existingItems={items}
        open={addOpen}
        onClose={() => setAddOpen(false)}
      />
    </>
  );
}

function PublishBadge({ published }: { published: boolean }) {
  return (
    <span
      className={`shrink-0 rounded-full px-3 py-1 text-[12px] font-semibold ${
        published ? "bg-sageSoft text-[#42562f]" : "bg-emberSoft text-emberStrong"
      }`}
    >
      {published ? "Опубликован" : "Черновик"}
    </span>
  );
}
