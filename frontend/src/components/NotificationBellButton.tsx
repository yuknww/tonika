import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { BottomSheet } from "@/components/BottomSheet";
import { Bell } from "@/design/icons";
import { useAuth } from "@/features/auth/AuthProvider";
import { useMeHome } from "@/features/me/hooks";
import {
  buildInAppNotifications,
  countInAppNotifications,
} from "@/features/notifications/inAppNotifications";
import { NotificationsPanel } from "@/features/notifications/NotificationsPanel";

/** Порог sheet vs popover = Tailwind `md` (768), как у `BottomNav` (`md:hidden`). */
const MOBILE_MAX = 768;

function useIsMobile(): boolean {
  const [mobile, setMobile] = useState(
    () => typeof window !== "undefined" && window.innerWidth < MOBILE_MAX,
  );

  useEffect(() => {
    const mq = window.matchMedia(`(max-width: ${MOBILE_MAX - 1}px)`);
    const update = () => setMobile(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  return mobile;
}

interface NotificationBellButtonProps {
  /** Если задан — показываем только уведомления этой команды. */
  teamId?: string;
  /** `round` — Главная; `square` — шапка команды. */
  variant?: "round" | "square";
}

/** Колокольчик in-app уведомлений: badge + панель (sheet на mobile, popover на desktop). */
export function NotificationBellButton({ teamId, variant = "round" }: NotificationBellButtonProps) {
  const isMobile = useIsMobile();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const { data, isPending, isError, error, refetch } = useMeHome();
  const { memberships } = useAuth();

  const notifications = useMemo(
    () => buildInAppNotifications(data, teamId, memberships),
    [data, teamId, memberships],
  );
  const badgeCount = countInAppNotifications(data, teamId, memberships);

  const close = useCallback(() => setOpen(false), []);

  useEffect(() => {
    if (!open || isMobile) return;
    const onDoc = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, isMobile, close]);

  const buttonClass =
    variant === "round"
      ? "relative grid h-11 w-11 place-items-center rounded-full border border-line bg-card text-inkSoft shadow-warm transition active:scale-95"
      : "relative grid h-11 w-11 shrink-0 place-items-center rounded-2xl border border-line bg-card text-inkSoft shadow-warm transition hover:bg-paper active:scale-95";

  const panel = (
    <NotificationsPanel
      notifications={notifications}
      isPending={isPending}
      isError={isError}
      errorMessage={error?.message}
      onRetry={() => void refetch()}
      onClose={close}
    />
  );

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        type="button"
        aria-label="Уведомления"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={buttonClass}
      >
        <Bell width={variant === "round" ? 19 : 20} height={variant === "round" ? 19 : 20} />
        {badgeCount > 0 && (
          <span
            className="absolute right-2.5 top-2.5 h-2.5 w-2.5 rounded-full bg-ember ring-2 ring-card"
            aria-hidden
          />
        )}
      </button>

      {open && !isMobile && (
        <div
          role="dialog"
          aria-modal="false"
          aria-label="Уведомления"
          className="animate-riseIn absolute right-0 top-[calc(100%+0.5rem)] z-50 w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-3xl border border-line bg-card shadow-warmLg"
        >
          <div className="border-b border-lineSoft px-4 py-3">
            <p className="font-display text-lg text-ink">Уведомления</p>
            {badgeCount > 0 && (
              <p className="mt-0.5 text-[13px] text-muted">{badgeCount} новых</p>
            )}
          </div>
          <div className="max-h-[min(24rem,60vh)] overflow-y-auto">{panel}</div>
        </div>
      )}

      {isMobile && (
        <BottomSheet open={open} onClose={close} title="Уведомления">
          {panel}
        </BottomSheet>
      )}
    </div>
  );
}
