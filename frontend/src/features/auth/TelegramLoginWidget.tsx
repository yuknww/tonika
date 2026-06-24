import type { SVGProps } from "react";
import { useEffect, useRef } from "react";

import { serializeWidgetUser, type TelegramWidgetUser } from "@/features/auth/telegram";

interface TelegramLoginWidgetProps {
  botUsername: string;
  onAuth: (initData: string) => void;
  disabled?: boolean;
  /** Уникален на каждый заход на Welcome (после logout) — для cache-bust скрипта виджета. */
  instanceKey: number;
}

const WIDGET_SCRIPT = "https://telegram.org/js/telegram-widget.js?22";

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
 * Официальный Telegram Login Widget в iframe не стилизуется.
 * Показываем кнопку в дизайне Tonika, поверх — прозрачный виджет для клика.
 *
 * Скрипт telegram-widget.js при повторной вставке с тем же URL не переинициализируется
 * (Chrome/Safari). Поэтому cache-bust при каждом mount и не снимаем iframe на время loading.
 */
export function TelegramLoginWidget({
  botUsername,
  onAuth,
  disabled = false,
  instanceKey,
}: TelegramLoginWidgetProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const onAuthRef = useRef(onAuth);
  onAuthRef.current = onAuth;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    window.__tonikaTelegramAuth = (user: TelegramWidgetUser) => {
      onAuthRef.current(serializeWidgetUser(user));
    };

    container.innerHTML = "";

    const script = document.createElement("script");
    // Повторный вход после logout: URL должен быть уникален в сессии вкладки.
    script.src = `${WIDGET_SCRIPT}&_=${instanceKey}`;
    script.async = true;
    script.setAttribute("data-telegram-login", botUsername);
    script.setAttribute("data-size", "large");
    script.setAttribute("data-radius", "16");
    script.setAttribute("data-onauth", "__tonikaTelegramAuth(user)");
    script.setAttribute("data-request-access", "write");
    container.appendChild(script);

    return () => {
      container.innerHTML = "";
      delete window.__tonikaTelegramAuth;
    };
  }, [botUsername, instanceKey]);

  return (
    <div className="relative w-full">
      <div
        className={`flex min-h-11 w-full items-center justify-center gap-2.5 rounded-2xl bg-ink px-4 py-3.5 text-[15px] font-semibold text-paper shadow-warm transition pointer-events-none ${
          disabled ? "opacity-60" : "active:scale-[0.98]"
        }`}
        aria-hidden
      >
        <TelegramPlane />
        {disabled ? "Входим…" : "Войти через Telegram"}
      </div>

      <div
        ref={containerRef}
        className={`absolute inset-0 z-10 overflow-hidden opacity-[0.01] [&>iframe]:!h-full [&>iframe]:!min-h-full [&>iframe]:!w-full ${
          disabled ? "pointer-events-none" : ""
        }`}
        aria-label="Войти через Telegram"
      />
    </div>
  );
}
