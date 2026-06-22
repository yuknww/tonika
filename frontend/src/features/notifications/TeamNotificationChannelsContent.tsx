import { useMemo, useState } from "react";
import { Link } from "react-router-dom";

import { LeaderTeamNav } from "@/components/LeaderTeamNav";
import { ScreenEmpty, ScreenError, ScreenLoading } from "@/components/ScreenState";
import { ToastBanner } from "@/components/ToastBanner";
import { Bell } from "@/design/icons";
import { Eyebrow } from "@/design/ui";
import { useTeamEvents } from "@/features/events/hooks";
import type { EventRead } from "@/features/events/types";
import { channelTypeLabel } from "@/features/notifications/constants";
import {
  useCreateNotificationChannel,
  useDeleteNotificationChannel,
  useNotificationChannels,
  useNotifyTeam,
} from "@/features/notifications/hooks";
import type { NotificationChannelCreateResponse } from "@/features/notifications/types";
import { formatEventEyebrow } from "@/lib/dates";
import { ApiError } from "@/lib/api";

interface TeamNotificationChannelsContentProps {
  teamId: string;
}

/** Настройки Telegram-канала команды и объявления (leader+). */
export function TeamNotificationChannelsContent({ teamId }: TeamNotificationChannelsContentProps) {
  const channelsQuery = useNotificationChannels(teamId);
  const eventsQuery = useTeamEvents(teamId, "all");
  const createChannel = useCreateNotificationChannel(teamId);
  const deleteChannel = useDeleteNotificationChannel(teamId);
  const notifyTeam = useNotifyTeam(teamId);

  const [linkInfo, setLinkInfo] = useState<NotificationChannelCreateResponse | null>(null);
  const [selectedEventId, setSelectedEventId] = useState("");
  const [announceText, setAnnounceText] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [unlinkingId, setUnlinkingId] = useState<string | null>(null);

  const upcomingEvents = useMemo(
    () =>
      (eventsQuery.data ?? []).slice().sort(
        (a, b) => new Date(a.service_datetime).getTime() - new Date(b.service_datetime).getTime(),
      ),
    [eventsQuery.data],
  );

  const handleLinkTelegram = async () => {
    setActionError(null);
    try {
      const result = await createChannel.mutateAsync({ type: "telegram_chat" });
      setLinkInfo(result);
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : "Не удалось получить код привязки");
    }
  };

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(`/link ${code}`);
      setToast("Команда скопирована");
    } catch {
      setToast("Не удалось скопировать");
    }
  };

  const handleUnlink = async (channelId: string) => {
    setUnlinkingId(channelId);
    setActionError(null);
    try {
      await deleteChannel.mutateAsync(channelId);
      setToast("Канал отвязан");
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : "Не удалось отвязать канал");
    } finally {
      setUnlinkingId(null);
    }
  };

  const handleAnnounce = async () => {
    if (!selectedEventId) {
      setActionError("Выберите служение для объявления");
      return;
    }
    setActionError(null);
    try {
      await notifyTeam.mutateAsync({
        eventId: selectedEventId,
        data: {
          announce_kind: "event_created",
          text: announceText.trim() || null,
        },
      });
      setToast("Объявление поставлено в очередь");
      setAnnounceText("");
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : "Не удалось отправить объявление");
    }
  };

  if (channelsQuery.isPending) {
    return <ScreenLoading label="Загружаем каналы…" />;
  }

  if (channelsQuery.isError) {
    return (
      <ScreenError
        title="Не удалось загрузить каналы"
        description={channelsQuery.error?.message}
        action={
          <button
            type="button"
            onClick={() => void channelsQuery.refetch()}
            className="rounded-2xl bg-ink px-5 py-2.5 text-[14px] font-semibold text-paper"
          >
            Повторить
          </button>
        }
      />
    );
  }

  const channels = channelsQuery.data ?? [];

  return (
    <>
      <header className="animate-riseIn">
        <Eyebrow>Команда</Eyebrow>
        <h1 className="mt-1 font-display text-3xl text-ink md:text-4xl">Уведомления команды</h1>
        <p className="mt-1 text-[14px] text-muted">
          Telegram-чат для объявлений и публикации сет-листов
        </p>
      </header>

      <div className="mt-5">
        <LeaderTeamNav />
      </div>

      {actionError && (
        <p role="alert" className="animate-riseIn mt-5 text-[14px] text-claret">
          {actionError}
        </p>
      )}

      <section className="animate-riseIn mt-7 rounded-4xl border border-line bg-card p-5 shadow-warm">
        <div className="flex items-start gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-emberSoft text-emberStrong">
            <Bell width={20} height={20} />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-xl text-ink">Telegram-чат</h2>
            <p className="mt-1 text-[13px] text-muted">
              Привяжите групповой чат команды — туда уйдут объявления о служениях и сет-листах.
            </p>
          </div>
        </div>

        {linkInfo?.link_code ? (
          <div className="mt-5 rounded-3xl border border-ember/30 bg-emberSoft/40 p-4">
            <p className="text-[13px] font-semibold text-emberStrong">Код привязки (действует 1 час)</p>
            <p className="mt-2 font-mono text-lg font-semibold tracking-wide text-ink">
              /link {linkInfo.link_code}
            </p>
            {linkInfo.instructions && (
              <p className="mt-2 text-[13px] leading-snug text-inkSoft">{linkInfo.instructions}</p>
            )}
            {linkInfo.bot_username && (
              <p className="mt-2 text-[13px] text-muted">
                Бот:{" "}
                <a
                  href={`https://t.me/${linkInfo.bot_username}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-emberStrong underline-offset-2 hover:underline"
                >
                  @{linkInfo.bot_username}
                </a>
              </p>
            )}
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void handleCopyCode(linkInfo.link_code!)}
                className="min-h-11 rounded-2xl bg-ink px-4 py-2.5 text-[14px] font-semibold text-paper transition active:scale-[0.98]"
              >
                Скопировать команду
              </button>
              <button
                type="button"
                onClick={() => void channelsQuery.refetch()}
                className="min-h-11 rounded-2xl border border-line bg-card px-4 py-2.5 text-[14px] font-semibold text-inkSoft transition active:scale-[0.98]"
              >
                Проверить привязку
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            disabled={createChannel.isPending}
            onClick={() => void handleLinkTelegram()}
            className="mt-5 flex min-h-11 w-full items-center justify-center rounded-2xl bg-ember px-4 py-3 text-[15px] font-semibold text-white shadow-glow transition active:scale-[0.98] disabled:opacity-60"
          >
            {createChannel.isPending ? "Генерируем код…" : "Привязать Telegram-чат"}
          </button>
        )}
      </section>

      <section className="animate-riseIn mt-7 overflow-hidden rounded-4xl border border-line bg-card shadow-warm">
        <div className="border-b border-lineSoft px-5 py-4">
          <Eyebrow>Привязанные каналы</Eyebrow>
          <p className="mt-1 font-display text-xl text-ink">{channels.length} активных</p>
        </div>

        {channels.length === 0 ? (
          <div className="p-5">
            <ScreenEmpty
              title="Каналов пока нет"
              description="Получите код привязки и отправьте его боту в групповом чате команды."
            />
          </div>
        ) : (
          <ul className="divide-y divide-lineSoft">
            {channels.map((channel) => (
              <li key={channel.id} className="flex flex-wrap items-center gap-3 p-4">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-ink">{channelTypeLabel(channel.type)}</p>
                  <p className="truncate font-mono text-[12px] text-muted">{channel.target}</p>
                  {!channel.is_enabled && (
                    <span className="mt-1 inline-block rounded-full bg-claretSoft px-2 py-0.5 text-[11px] font-semibold text-claret">
                      отключён
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  disabled={unlinkingId === channel.id}
                  onClick={() => void handleUnlink(channel.id)}
                  className="min-h-11 shrink-0 rounded-2xl border border-claretSoft px-4 py-2 text-[13px] font-semibold text-claret transition active:scale-95 disabled:opacity-50"
                >
                  {unlinkingId === channel.id ? "…" : "Отвязать"}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="animate-riseIn mt-7 rounded-4xl border border-line bg-card p-5 shadow-warm">
        <Eyebrow>Объявление</Eyebrow>
        <h2 className="mt-1 font-display text-xl text-ink">Отправить в чат команды</h2>
        <p className="mt-1 text-[13px] text-muted">
          Сообщение уйдёт в привязанный Telegram-чат асинхронно.
        </p>

        {eventsQuery.isError ? (
          <p className="mt-4 text-[13px] text-claret">Не удалось загрузить список служений</p>
        ) : eventsQuery.isPending ? (
          <p className="mt-4 text-[13px] text-muted">Загружаем служения…</p>
        ) : upcomingEvents.length === 0 ? (
          <p className="mt-4 text-[13px] text-muted">
            Нет предстоящих служений.{" "}
            <Link to={`/t/${teamId}/services`} className="font-semibold text-emberStrong">
              Создайте событие
            </Link>
          </p>
        ) : (
          <div className="mt-4 space-y-4">
            <label className="block">
              <span className="text-[13px] font-semibold text-inkSoft">Служение</span>
              <select
                value={selectedEventId}
                onChange={(e) => setSelectedEventId(e.target.value)}
                className="mt-1.5 min-h-11 w-full rounded-2xl border border-line bg-paper px-3 text-[15px] text-ink"
              >
                <option value="">Выберите служение</option>
                {upcomingEvents.map((event) => (
                  <option key={event.id} value={event.id}>
                    {eventOptionLabel(event)}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="text-[13px] font-semibold text-inkSoft">Текст (необязательно)</span>
              <textarea
                value={announceText}
                onChange={(e) => setAnnounceText(e.target.value)}
                maxLength={1000}
                rows={3}
                placeholder="Дополнение к объявлению…"
                className="mt-1.5 w-full resize-none rounded-2xl border border-line bg-paper px-3 py-2.5 text-[15px] text-ink"
              />
            </label>

            <button
              type="button"
              disabled={notifyTeam.isPending || channels.length === 0}
              onClick={() => void handleAnnounce()}
              className="flex min-h-11 w-full items-center justify-center rounded-2xl bg-ink px-4 py-3 text-[15px] font-semibold text-paper shadow-warm transition active:scale-[0.98] disabled:opacity-50"
            >
              {notifyTeam.isPending ? "Отправляем…" : "Отправить объявление"}
            </button>
            {channels.length === 0 && (
              <p className="text-[12px] text-muted">Сначала привяжите Telegram-чат команды.</p>
            )}
          </div>
        )}
      </section>

      {toast && <ToastBanner message={toast} onDismiss={() => setToast(null)} />}
    </>
  );
}

function eventOptionLabel(event: EventRead): string {
  return `${event.title} · ${formatEventEyebrow(event.service_datetime)}`;
}
