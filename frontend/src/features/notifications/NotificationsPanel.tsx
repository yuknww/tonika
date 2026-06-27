import { useNavigate } from "react-router-dom";

import { ScreenEmpty, ScreenError, ScreenLoading } from "@/components/ScreenState";
import { ChevronGo, Eyebrow, RoleChip } from "@/design/ui";
import {
  confirmedPayload,
  useUpdateAssignmentStatus,
} from "@/features/assignments/hooks";
import {
  ackAccessNotice,
  type InAppNotification,
} from "@/features/notifications/inAppNotifications";

interface NotificationsPanelProps {
  notifications: InAppNotification[];
  isPending: boolean;
  isError: boolean;
  errorMessage?: string;
  onRetry: () => void;
  onClose: () => void;
}

/** Содержимое панели in-app уведомлений. */
export function NotificationsPanel({
  notifications,
  isPending,
  isError,
  errorMessage,
  onRetry,
  onClose,
}: NotificationsPanelProps) {
  if (isPending) {
    return <ScreenLoading label="Загружаем уведомления…" />;
  }

  if (isError) {
    return (
      <ScreenError
        title="Не удалось загрузить"
        description={errorMessage}
        action={
          <button
            type="button"
            onClick={onRetry}
            className="rounded-2xl bg-ink px-5 py-2.5 text-[14px] font-semibold text-paper"
          >
            Повторить
          </button>
        }
      />
    );
  }

  if (notifications.length === 0) {
    return (
      <ScreenEmpty
        title="Нет новых уведомлений"
        description="Когда появится назначение или разбор — покажем здесь."
      />
    );
  }

  return (
    <ul className="divide-y divide-lineSoft">
      {notifications.map((item) => {
        if (item.kind === "pending_assignment" && item.pending) {
          return <PendingNotificationItem key={item.id} item={item} onClose={onClose} />;
        }
        if (item.kind === "access_level_changed") {
          return <AccessNotificationItem key={item.id} item={item} onClose={onClose} />;
        }
        return <LearnNotificationItem key={item.id} item={item} onClose={onClose} />;
      })}
    </ul>
  );
}

function PendingNotificationItem({
  item,
  onClose,
}: {
  item: InAppNotification;
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const mutation = useUpdateAssignmentStatus();
  const meta = item.pending!;

  const handleConfirm = () => {
    mutation.mutate(
      {
        teamId: meta.teamId,
        eventId: meta.eventId,
        assignmentId: meta.assignmentId,
        payload: confirmedPayload(),
      },
      { onSuccess: onClose },
    );
  };

  const goConfirm = (choice: "declined" | "maybe") => {
    onClose();
    navigate(`/t/${meta.teamId}/events/${meta.eventId}?confirm=${choice}`);
  };

  return (
    <li className="p-4">
      <Eyebrow>{item.teamName}</Eyebrow>
      <p className="mt-1 font-semibold text-ink">{item.title}</p>
      <p className="mt-0.5 text-[13px] text-muted">{item.subtitle}</p>
      <div className="mt-4 grid grid-cols-3 gap-2">
        <button
          type="button"
          disabled={mutation.isPending}
          onClick={handleConfirm}
          className="min-h-11 rounded-2xl bg-sage py-2.5 text-[13px] font-semibold text-white transition active:scale-95 disabled:opacity-60"
        >
          Буду
        </button>
        <button
          type="button"
          onClick={() => goConfirm("declined")}
          className="min-h-11 rounded-2xl bg-claretSoft py-2.5 text-[13px] font-semibold text-claret transition active:scale-95"
        >
          Не могу
        </button>
        <button
          type="button"
          onClick={() => goConfirm("maybe")}
          className="min-h-11 rounded-2xl bg-emberSoft py-2.5 text-[13px] font-semibold text-emberStrong transition active:scale-95"
        >
          Под?
        </button>
      </div>
    </li>
  );
}

function LearnNotificationItem({
  item,
  onClose,
}: {
  item: InAppNotification;
  onClose: () => void;
}) {
  const navigate = useNavigate();

  return (
    <li>
      <button
        type="button"
        onClick={() => {
          onClose();
          navigate(item.href);
        }}
        className="flex w-full items-center gap-3 p-4 text-left transition hover:bg-paper"
      >
        <div className="min-w-0 flex-1">
          <Eyebrow>{item.teamName}</Eyebrow>
          <p className="mt-1 font-semibold text-ink">{item.title}</p>
          <p className="mt-0.5 truncate text-[13px] text-muted">{item.subtitle}</p>
          <div className="mt-2">
            <RoleChip>Разбор</RoleChip>
          </div>
        </div>
        <ChevronGo />
      </button>
    </li>
  );
}

function AccessNotificationItem({
  item,
  onClose,
}: {
  item: InAppNotification;
  onClose: () => void;
}) {
  const navigate = useNavigate();

  const dismiss = () => {
    if (item.teamId && item.changedAt) {
      ackAccessNotice(item.teamId, item.changedAt);
    }
    onClose();
  };

  return (
    <li>
      <button
        type="button"
        onClick={() => {
          dismiss();
          navigate(item.href);
        }}
        className="flex w-full items-center gap-3 p-4 text-left transition hover:bg-paper"
      >
        <div className="min-w-0 flex-1">
          <Eyebrow>{item.teamName}</Eyebrow>
          <p className="mt-1 font-semibold text-ink">{item.title}</p>
          <p className="mt-0.5 truncate text-[13px] text-muted">{item.subtitle}</p>
        </div>
        <ChevronGo />
      </button>
    </li>
  );
}
