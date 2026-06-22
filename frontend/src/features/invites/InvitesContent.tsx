import { useState } from "react";

import { ToastBanner } from "@/components/ToastBanner";
import { ScreenEmpty, ScreenError, ScreenLoading } from "@/components/ScreenState";
import { Check, Users } from "@/design/icons";
import { Eyebrow, RoleChip } from "@/design/ui";
import {
  inviteJoinUrl,
  useCreateInvite,
  useInvites,
  useRevokeInvite,
} from "@/features/invites/hooks";
import type { InviteRead } from "@/features/invites/types";
import { useTeamRoles } from "@/features/leader/hooks";
import { formatAccessLevel } from "@/lib/accessLevel";
import { formatEventEyebrow } from "@/lib/dates";
import { ApiError } from "@/lib/api";

interface InvitesContentProps {
  teamId: string;
}

const ACCESS_OPTIONS = [
  { value: "member", label: "участник" },
  { value: "song_editor", label: "редактор песен" },
  { value: "guest", label: "гость" },
] as const;

/** Управление приглашениями (leader+). */
export function InvitesContent({ teamId }: InvitesContentProps) {
  const { data, isPending, isError, error, refetch } = useInvites(teamId);
  const { data: roles } = useTeamRoles(teamId);
  const createInvite = useCreateInvite(teamId);
  const revokeInvite = useRevokeInvite(teamId);

  const [accessLevel, setAccessLevel] = useState("member");
  const [roleId, setRoleId] = useState<string>("");
  const [formError, setFormError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [revokingId, setRevokingId] = useState<string | null>(null);

  const roleNameById = new Map((roles ?? []).map((r) => [r.id, r.name]));

  const handleCreate = async () => {
    setFormError(null);
    try {
      await createInvite.mutateAsync({
        access_level: accessLevel,
        suggested_team_role_id: roleId || null,
        is_multi_use: true,
      });
      setToast("Приглашение создано");
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : "Не удалось создать приглашение");
    }
  };

  const handleRevoke = async (inviteId: string) => {
    setRevokingId(inviteId);
    try {
      await revokeInvite.mutateAsync(inviteId);
      setToast("Приглашение отозвано");
    } catch (err) {
      setToast(err instanceof ApiError ? err.message : "Не удалось отозвать");
    } finally {
      setRevokingId(null);
    }
  };

  const handleCopy = async (token: string) => {
    const url = inviteJoinUrl(token);
    try {
      await navigator.clipboard.writeText(url);
      setToast("Ссылка скопирована");
    } catch {
      setToast("Не удалось скопировать");
    }
  };

  const handleTelegramShare = (token: string) => {
    const url = encodeURIComponent(inviteJoinUrl(token));
    const text = encodeURIComponent("Приглашение в команду Tonika");
    window.open(`https://t.me/share/url?url=${url}&text=${text}`, "_blank", "noopener,noreferrer");
  };

  if (isPending) {
    return <ScreenLoading label="Загружаем приглашения…" />;
  }

  if (isError) {
    return (
      <ScreenError
        title="Не удалось загрузить приглашения"
        description={error?.message}
        action={
          <button
            type="button"
            onClick={() => void refetch()}
            className="rounded-2xl bg-ink px-5 py-2.5 text-[14px] font-semibold text-paper"
          >
            Повторить
          </button>
        }
      />
    );
  }

  const invites = data ?? [];

  return (
    <>
      {toast && <ToastBanner message={toast} onDismiss={() => setToast(null)} />}

      <header className="animate-riseIn">
        <Eyebrow>Приглашения</Eyebrow>
        <h1 className="mt-1 font-display text-3xl text-ink md:text-4xl">В команду</h1>
        <p className="mt-1 text-[14px] text-muted">
          Ссылка с предлагаемой функцией и уровнем доступа
        </p>
      </header>

      <section className="animate-riseIn mt-6 rounded-4xl border border-line bg-card p-5 shadow-warm">
        <h2 className="font-display text-xl text-ink">Новое приглашение</h2>

        <div className="mt-4 grid gap-4">
          <label className="block">
            <span className="text-[13px] font-semibold text-inkSoft">Уровень доступа</span>
            <select
              value={accessLevel}
              onChange={(e) => setAccessLevel(e.target.value)}
              className="mt-1.5 flex min-h-11 w-full rounded-2xl border border-line bg-paper px-3 text-[15px] text-ink"
            >
              {ACCESS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="text-[13px] font-semibold text-inkSoft">
              Предлагаемая функция (необязательно)
            </span>
            <select
              value={roleId}
              onChange={(e) => setRoleId(e.target.value)}
              className="mt-1.5 flex min-h-11 w-full rounded-2xl border border-line bg-paper px-3 text-[15px] text-ink"
            >
              <option value="">Без функции</option>
              {(roles ?? []).map((role) => (
                <option key={role.id} value={role.id}>
                  {role.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        {formError && (
          <p className="mt-3 rounded-2xl bg-claretSoft px-4 py-2.5 text-[13px] text-claret">
            {formError}
          </p>
        )}

        <button
          type="button"
          disabled={createInvite.isPending}
          onClick={() => void handleCreate()}
          className="mt-5 flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl bg-ember px-4 py-3.5 text-[15px] font-semibold text-white shadow-glow transition active:scale-[0.98] disabled:opacity-60"
        >
          <Users width={17} height={17} />
          {createInvite.isPending ? "Создаём…" : "Создать ссылку"}
        </button>
      </section>

      <section className="animate-riseIn mt-6">
        <h2 className="font-display text-xl text-ink">Активные приглашения</h2>

        {invites.length === 0 ? (
          <div className="mt-4">
            <ScreenEmpty
              title="Нет активных приглашений"
              description="Создайте ссылку — участник сможет принять её на экране приглашения."
            />
          </div>
        ) : (
          <ul className="mt-4 grid gap-4">
            {invites.map((invite) => (
              <InviteCard
                key={invite.id}
                invite={invite}
                roleName={
                  invite.suggested_team_role_id
                    ? roleNameById.get(invite.suggested_team_role_id)
                    : undefined
                }
                revoking={revokingId === invite.id}
                onCopy={() => void handleCopy(invite.token)}
                onShare={() => handleTelegramShare(invite.token)}
                onRevoke={() => void handleRevoke(invite.id)}
              />
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

function InviteCard({
  invite,
  roleName,
  revoking,
  onCopy,
  onShare,
  onRevoke,
}: {
  invite: InviteRead;
  roleName?: string;
  revoking: boolean;
  onCopy: () => void;
  onShare: () => void;
  onRevoke: () => void;
}) {
  const shortToken =
    invite.token.length > 12 ? `${invite.token.slice(0, 8)}…` : invite.token;
  const joinUrl = inviteJoinUrl(invite.token);
  const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=120x120&data=${encodeURIComponent(joinUrl)}`;

  return (
    <li className="rounded-4xl border border-line bg-card p-5 shadow-warm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-mono text-[12px] uppercase tracking-[0.12em] text-muted">
            Код {shortToken}
          </p>
          <p className="mt-1 text-[14px] font-semibold text-ink">
            {formatAccessLevel(invite.access_level)}
          </p>
        </div>
        <span className="rounded-full bg-sageSoft px-2 py-0.5 text-[11px] font-bold text-[#42562f]">
          активно
        </span>
      </div>

      <div className="mt-4 flex items-start gap-4">
        <img
          src={qrUrl}
          alt="QR-код приглашения"
          width={96}
          height={96}
          className="shrink-0 rounded-2xl border border-line bg-paper p-1"
          loading="lazy"
        />
        <p className="min-w-0 flex-1 break-all text-[12px] text-muted">{joinUrl}</p>
      </div>

      {roleName && (
        <div className="mt-3">
          <RoleChip>{roleName}</RoleChip>
        </div>
      )}

      <p className="mt-3 text-[12px] text-muted">
        Создано {formatEventEyebrow(invite.created_at)}
        {invite.is_multi_use ? " · многоразовое" : " · одноразовое"}
      </p>

      <div className="mt-4 grid gap-2 sm:grid-cols-3">
        <button
          type="button"
          onClick={onCopy}
          className="flex min-h-11 items-center justify-center gap-1.5 rounded-2xl border border-line bg-paper px-3 text-[13px] font-semibold text-ink transition hover:bg-emberSoft active:scale-[0.98]"
        >
          <Check width={15} height={15} />
          Копировать
        </button>
        <button
          type="button"
          onClick={onShare}
          className="flex min-h-11 items-center justify-center rounded-2xl border border-line bg-paper px-3 text-[13px] font-semibold text-ink transition hover:bg-emberSoft active:scale-[0.98]"
        >
          Telegram
        </button>
        <button
          type="button"
          disabled={revoking}
          onClick={onRevoke}
          className="flex min-h-11 items-center justify-center rounded-2xl border border-claretSoft bg-claretSoft/30 px-3 text-[13px] font-semibold text-claret transition active:scale-[0.98] disabled:opacity-60"
        >
          {revoking ? "…" : "Отозвать"}
        </button>
      </div>
    </li>
  );
}
