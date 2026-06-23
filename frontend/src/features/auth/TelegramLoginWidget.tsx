import { useEffect, useRef } from "react";

import { serializeWidgetUser, type TelegramWidgetUser } from "@/features/auth/telegram";

interface TelegramLoginWidgetProps {
  botUsername: string;
  onAuth: (initData: string) => void;
}

const WIDGET_SCRIPT = "https://telegram.org/js/telegram-widget.js?22";

/** Встраивает официальный Telegram Login Widget. */
export function TelegramLoginWidget({ botUsername, onAuth }: TelegramLoginWidgetProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    window.__tonikaTelegramAuth = (user: TelegramWidgetUser) => {
      onAuth(serializeWidgetUser(user));
    };

    container.innerHTML = "";

    const script = document.createElement("script");
    script.src = WIDGET_SCRIPT;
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
  }, [botUsername, onAuth]);

  return (
    <div
      ref={containerRef}
      className="flex min-h-11 w-full items-center justify-center [&>iframe]:!w-full"
    />
  );
}
