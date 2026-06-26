import type { SVGProps } from "react";
import { useEffect, useRef, useState } from "react";

import {
  openTelegramLoginAuth,
  removeStaleTelegramLoginIframes,
  serializeWidgetUser,
} from "@/features/auth/telegram";

interface TelegramLoginWidgetProps {
  botId: number;
  onAuth: (initData: string) => void;
  onError?: (message: string) => void;
  disabled?: boolean;
}

function TelegramPlane(p: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      width={18}
      height={18}
      aria-hidden
      {...p}
    >
      <path d="M22 2 11 13" />
      <path d="M22 2 15 22l-4-9-9-4 20-7z" />
    </svg>
  );
}

/**
 * Кнопка «Войти через Telegram» в дизайне Tonika.
 * Авторизация через Telegram.Login.auth() — без iframe-overlay, стабильно после logout в SPA.
 */
export function TelegramLoginWidget({
  botId,
  onAuth,
  onError,
  disabled = false,
}: TelegramLoginWidgetProps) {
  const [opening, setOpening] = useState(false);
  const onAuthRef = useRef(onAuth);
  onAuthRef.current = onAuth;
  const isBusy = disabled || opening;

  useEffect(() => {
    removeStaleTelegramLoginIframes();
  }, []);

  const handleClick = async () => {
    if (isBusy) return;
    setOpening(true);
    try {
      await openTelegramLoginAuth(botId, (user) => {
        onAuthRef.current(serializeWidgetUser(user));
      });
    } catch (err) {
      onError?.(
        err instanceof Error ? err.message : "Не удалось открыть вход через Telegram. Попробуйте ещё раз.",
      );
    } finally {
      setOpening(false);
    }
  };

  return (
    <button
      type="button"
      disabled={isBusy}
      onClick={() => void handleClick()}
      className={`flex min-h-11 w-full items-center justify-center gap-2.5 rounded-2xl bg-ink px-4 py-3.5 text-[15px] font-semibold text-paper shadow-warm transition active:scale-[0.98] disabled:opacity-60 disabled:active:scale-100`}
    >
      <TelegramPlane />
      {isBusy ? "Входим…" : "Войти через Telegram"}
    </button>
  );
}
