import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import { ScreenError, ScreenLoading } from "@/components/ScreenState";
import { ArrowLeft } from "@/design/icons";
import { Eyebrow } from "@/design/ui";
import {
  useCreateEvent,
  useDeleteEvent,
  useEventDetail,
  useUpdateEvent,
} from "@/features/events/hooks";
import type { EventCreate } from "@/features/events/types";
import { ApiError } from "@/lib/api";
import {
  defaultServiceDatetimeLocal,
  datetimeLocalToIso,
  optionalDatetimeLocalToIso,
  toDatetimeLocalValue,
} from "@/lib/datetimeLocal";

interface EventFormContentProps {
  teamId: string;
  eventId?: string;
}

const inputCls =
  "mt-1.5 block min-h-11 w-full min-w-0 max-w-full rounded-2xl border border-line bg-paper px-3 text-[15px] text-ink shadow-warm";

/** Форма создания/редактирования служения (leader+). */
export function EventFormContent({ teamId, eventId }: EventFormContentProps) {
  const navigate = useNavigate();
  const isEdit = Boolean(eventId);
  const eventQuery = useEventDetail(teamId, eventId ?? null);
  const createMutation = useCreateEvent(teamId);
  const updateMutation = useUpdateEvent(teamId, eventId ?? "");
  const deleteMutation = useDeleteEvent(teamId, eventId ?? "");

  const [title, setTitle] = useState("Воскресное служение");
  const [serviceAt, setServiceAt] = useState(defaultServiceDatetimeLocal);
  const [soundcheckAt, setSoundcheckAt] = useState("");
  const [rehearsalAt, setRehearsalAt] = useState("");
  const [location, setLocation] = useState("");
  const [eventType, setEventType] = useState("service");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(!isEdit);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!isEdit || !eventQuery.data) return;
    const e = eventQuery.data;
    setTitle(e.title);
    setEventType(e.type ?? "service");
    setServiceAt(toDatetimeLocalValue(e.service_datetime));
    setSoundcheckAt(e.soundcheck_datetime ? toDatetimeLocalValue(e.soundcheck_datetime) : "");
    setRehearsalAt(e.rehearsal_datetime ? toDatetimeLocalValue(e.rehearsal_datetime) : "");
    setLocation(e.location ?? "");
    setNotes(e.notes ?? "");
    setHydrated(true);
  }, [isEdit, eventQuery.data]);

  if (isEdit && eventQuery.isPending) {
    return <ScreenLoading label="Загружаем служение…" />;
  }

  if (isEdit && eventQuery.isError) {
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

  if (!hydrated) {
    return <ScreenLoading label="Готовим форму…" />;
  }

  const buildPayload = (): EventCreate => ({
    title: title.trim(),
    type: eventType,
    service_datetime: datetimeLocalToIso(serviceAt),
    soundcheck_datetime: optionalDatetimeLocalToIso(soundcheckAt),
    rehearsal_datetime: optionalDatetimeLocalToIso(rehearsalAt),
    location: location.trim() || null,
    notes: notes.trim() || null,
  });

  const handleSubmit = async () => {
    setError(null);
    if (!title.trim()) {
      setError("Укажите название служения");
      return;
    }
    try {
      if (isEdit && eventId) {
        await updateMutation.mutateAsync(buildPayload());
        navigate(`/t/${teamId}/events/${eventId}`, { replace: true });
      } else {
        const created = await createMutation.mutateAsync(buildPayload());
        navigate(`/t/${teamId}/events/${created.id}`, { replace: true });
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Не удалось сохранить");
    }
  };

  const handleDelete = async () => {
    if (!isEdit || !eventId || !eventQuery.data) return;

    const assignmentCount = eventQuery.data.assignments?.length ?? 0;
    const confirmMessage =
      assignmentCount > 0
        ? `На это служение назначено ${assignmentCount} участников. Они получат уведомление об отмене. Удалить?`
        : "Удалить служение? Это действие нельзя отменить.";
    if (!window.confirm(confirmMessage)) return;

    setDeleting(true);
    setError(null);
    try {
      await deleteMutation.mutateAsync();
      navigate(`/t/${teamId}/services`, { replace: true });
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Не удалось удалить служение",
      );
    } finally {
      setDeleting(false);
    }
  };

  const pending = createMutation.isPending || updateMutation.isPending;
  const serviceDatetime = isEdit ? eventQuery.data?.service_datetime : null;
  const isPastEvent =
    isEdit && serviceDatetime
      ? new Date(serviceDatetime).getTime() < Date.now()
      : false;
  const backTo = isEdit && eventId ? `/t/${teamId}/events/${eventId}` : `/t/${teamId}/services`;

  return (
    <>
      <header className="flex items-center gap-3">
        <Link
          to={backTo}
          aria-label="Назад"
          className="grid h-10 w-10 place-items-center rounded-full border border-line bg-card text-inkSoft shadow-warm"
        >
          <ArrowLeft width={18} height={18} />
        </Link>
        <div>
          <Eyebrow>{isEdit ? "Редактирование" : "Новое служение"}</Eyebrow>
          <h1 className="mt-0.5 font-display text-3xl text-ink md:text-4xl">
            {isEdit ? "Изменить служение" : "Создать служение"}
          </h1>
        </div>
      </header>

      <form
        className="animate-riseIn mt-6 grid min-w-0 gap-4 rounded-4xl border border-line bg-card p-5 shadow-warm"
        onSubmit={(e) => {
          e.preventDefault();
          void handleSubmit();
        }}
      >
        <label className="block min-w-0">
          <span className="text-[13px] font-semibold text-inkSoft">Название</span>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className={inputCls}
            required
          />
        </label>

        <label className="block min-w-0">
          <span className="text-[13px] font-semibold text-inkSoft">Дата и время служения</span>
          <input
            type="datetime-local"
            value={serviceAt}
            onChange={(e) => setServiceAt(e.target.value)}
            className={inputCls}
            required
          />
        </label>

        <label className="block min-w-0">
          <span className="text-[13px] font-semibold text-inkSoft">Саундчек (необязательно)</span>
          <input
            type="datetime-local"
            value={soundcheckAt}
            onChange={(e) => setSoundcheckAt(e.target.value)}
            className={inputCls}
          />
        </label>

        <label className="block min-w-0">
          <span className="text-[13px] font-semibold text-inkSoft">Репетиция (необязательно)</span>
          <input
            type="datetime-local"
            value={rehearsalAt}
            onChange={(e) => setRehearsalAt(e.target.value)}
            className={inputCls}
          />
        </label>

        <label className="block min-w-0">
          <span className="text-[13px] font-semibold text-inkSoft">Место</span>
          <input
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            className={inputCls}
          />
        </label>

        <label className="block min-w-0">
          <span className="text-[13px] font-semibold text-inkSoft">Заметки</span>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={3}
            className={`${inputCls} resize-none py-2.5`}
          />
        </label>

        {error && (
          <p className="rounded-2xl bg-claretSoft px-3 py-2 text-[13px] text-claret">{error}</p>
        )}

        <div className="flex flex-col gap-3 sm:flex-row">
          <button
            type="submit"
            disabled={pending || deleting}
            className="flex min-h-11 flex-1 items-center justify-center rounded-2xl bg-ember px-4 py-3 text-[15px] font-semibold text-white shadow-glow transition active:scale-[0.98] disabled:opacity-60"
          >
            {pending ? "Сохраняем…" : isEdit ? "Сохранить" : "Создать служение"}
          </button>
          {isEdit && !isPastEvent && (
            <button
              type="button"
              disabled={deleting || pending}
              onClick={() => void handleDelete()}
              className="min-h-11 rounded-2xl border border-claretSoft bg-claretSoft/40 px-5 py-3 text-[15px] font-semibold text-claret disabled:opacity-50"
            >
              {deleting ? "Удаляем…" : "Удалить"}
            </button>
          )}
        </div>
      </form>
    </>
  );
}
