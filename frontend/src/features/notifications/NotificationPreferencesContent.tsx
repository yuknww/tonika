import { useCallback, useMemo, useState } from "react";
import { Link } from "react-router-dom";

import { ScreenEmpty, ScreenError, ScreenLoading } from "@/components/ScreenState";
import { ToastBanner } from "@/components/ToastBanner";
import { ToggleSwitch } from "@/components/ToggleSwitch";
import { ArrowLeft, Bell } from "@/design/icons";
import { Eyebrow } from "@/design/ui";
import {
  DEFAULT_PREFERENCE_CHANNELS,
  NOTIFICATION_PREFERENCE_KINDS,
} from "@/features/notifications/constants";
import {
  useNotificationPreferences,
  useUpdateNotificationPreferences,
} from "@/features/notifications/hooks";
import type {
  NotificationPreferenceKind,
  NotificationPreferenceRead,
} from "@/features/notifications/types";
import { useTeam } from "@/features/teams/TeamProvider";
import { isLeaderPlus } from "@/lib/accessLevel";
import { ApiError } from "@/lib/api";

type ChannelField = "via_telegram" | "via_email";

interface PreferenceRowState {
  kind: NotificationPreferenceKind;
  team_id: string | null;
  via_telegram: boolean;
  via_email: boolean;
}

/** Личные настройки уведомлений (/profile/notifications). */
export function NotificationPreferencesContent() {
  const { teams } = useTeam();
  const prefsQuery = useNotificationPreferences();
  const updatePrefs = useUpdateNotificationPreferences();

  const [toast, setToast] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [pendingKind, setPendingKind] = useState<string | null>(null);

  const leaderTeam = teams.find((t) => isLeaderPlus(t.access_level));

  const rows = useMemo(
    () => buildPreferenceRows(prefsQuery.data ?? []),
    [prefsQuery.data],
  );

  const persistRow = useCallback(
    async (row: PreferenceRowState, field: ChannelField, value: boolean) => {
      const next = { ...row, [field]: value };
      setPendingKind(`${row.kind}:${field}`);
      setSaveError(null);
      try {
        await updatePrefs.mutateAsync([
          {
            kind: next.kind,
            team_id: next.team_id,
            via_telegram: next.via_telegram,
            via_email: next.via_email,
          },
        ]);
        setToast("Настройки сохранены");
      } catch (err) {
        setSaveError(err instanceof ApiError ? err.message : "Не удалось сохранить");
      } finally {
        setPendingKind(null);
      }
    },
    [updatePrefs],
  );

  if (prefsQuery.isPending) {
    return <ScreenLoading label="Загружаем настройки…" />;
  }

  if (prefsQuery.isError) {
    return (
      <ScreenError
        title="Не удалось загрузить настройки"
        description={prefsQuery.error?.message}
        action={
          <button
            type="button"
            onClick={() => void prefsQuery.refetch()}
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
      <Link
        to="/profile"
        className="animate-riseIn inline-flex min-h-11 items-center gap-2 text-[14px] font-semibold text-inkSoft transition active:scale-95"
      >
        <ArrowLeft width={18} height={18} />
        Профиль
      </Link>

      <header className="animate-riseIn mt-4">
        <Eyebrow>Аккаунт</Eyebrow>
        <h1 className="mt-1 font-display text-3xl text-ink md:text-4xl">Уведомления</h1>
        <p className="mt-1 text-[14px] text-muted">
          Как и куда присылать напоминания о служениях и разборах
        </p>
      </header>

      {saveError && (
        <p role="alert" className="animate-riseIn mt-5 text-[14px] text-claret">
          {saveError}
        </p>
      )}

      <section className="animate-riseIn mt-7 rounded-4xl border border-line bg-card p-5 shadow-warm">
        <div className="flex items-start gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-paper text-inkSoft">
            <Bell width={20} height={20} />
          </span>
          <div>
            <h2 className="font-display text-xl text-ink">В приложении</h2>
            <p className="mt-1 text-[13px] text-muted">
              Колокольчик и карточки на главной — всегда включены. Отключить их нельзя.
            </p>
          </div>
        </div>
        <div className="mt-4 rounded-3xl bg-paper px-4 py-3">
          <ToggleSwitch
            id="pref-in-app"
            checked
            disabled
            onChange={() => undefined}
            label="In-app уведомления"
            description="Сводка на главной и в профиле"
          />
        </div>
      </section>

      <section className="animate-riseIn mt-7 overflow-hidden rounded-4xl border border-line bg-card shadow-warm">
        <div className="border-b border-lineSoft px-5 py-4">
          <Eyebrow>Типы</Eyebrow>
          <p className="mt-1 font-display text-xl text-ink">Что присылать</p>
        </div>

        {rows.length === 0 ? (
          <div className="p-5">
            <ScreenEmpty title="Настроек пока нет" description="Включите каналы ниже — они сохранятся автоматически." />
          </div>
        ) : (
          <ul className="divide-y divide-lineSoft">
            {NOTIFICATION_PREFERENCE_KINDS.map((meta) => {
              const row = rows.find((r) => r.kind === meta.kind)!;
              const tgPending = pendingKind === `${row.kind}:via_telegram`;
              const emailPending = pendingKind === `${row.kind}:via_email`;

              return (
                <li key={meta.kind} className="p-5">
                  <p className="font-semibold text-ink">{meta.label}</p>
                  <p className="mt-0.5 text-[13px] text-muted">{meta.description}</p>

                  <div className="mt-4 space-y-4 rounded-3xl bg-paper p-4">
                    <ToggleSwitch
                      id={`pref-${meta.kind}-telegram`}
                      checked={row.via_telegram}
                      disabled={tgPending || updatePrefs.isPending}
                      onChange={(value) => void persistRow(row, "via_telegram", value)}
                      label="Telegram"
                      description="Личные сообщения от бота Tonika"
                    />
                    <ToggleSwitch
                      id={`pref-${meta.kind}-email`}
                      checked={row.via_email}
                      disabled={emailPending || updatePrefs.isPending}
                      onChange={(value) => void persistRow(row, "via_email", value)}
                      label="Email"
                      description="Пока недоступен в MVP — можно включить заранее"
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {leaderTeam && (
        <section className="animate-riseIn mt-7 rounded-4xl bg-gradient-to-b from-stage2 to-stage p-5 shadow-warmLg">
          <p className="font-display text-xl text-stageText">Telegram-чат команды</p>
          <p className="mt-1 text-[13px] text-stageDim">
            Объявления для всей команды настраивает лидер — привязка группового чата.
          </p>
          <Link
            to={`/t/${leaderTeam.id}/settings/notifications`}
            className="mt-4 inline-flex min-h-11 items-center justify-center rounded-2xl bg-ember px-5 py-3 text-[15px] font-semibold text-white shadow-glow transition active:scale-[0.98]"
          >
            Настройки команды
          </Link>
        </section>
      )}

      {toast && <ToastBanner message={toast} onDismiss={() => setToast(null)} />}
    </>
  );
}

function buildPreferenceRows(prefs: NotificationPreferenceRead[]): PreferenceRowState[] {
  return NOTIFICATION_PREFERENCE_KINDS.map((meta) => {
    const existing =
      prefs.find((p) => p.kind === meta.kind && p.team_id !== null) ??
      prefs.find((p) => p.kind === meta.kind);

    return {
      kind: meta.kind,
      team_id: existing?.team_id ?? null,
      via_telegram: existing?.via_telegram ?? DEFAULT_PREFERENCE_CHANNELS.via_telegram,
      via_email: existing?.via_email ?? DEFAULT_PREFERENCE_CHANNELS.via_email,
    };
  });
}
