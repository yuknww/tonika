import type { SVGProps } from "react";
import { useEffect, useRef } from "react";

import {
  mountTelegramLoginWidget,
  removeStaleTelegramLoginArtifacts,
  serializeWidgetUser,
} from "@/features/auth/telegram";

interface TelegramLoginWidgetProps {
  botUsername: string;
  instanceKey: number;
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
 * Поверх — прозрачный iframe Login Widget; stale iframe/script чистим перед каждым mount.
 */
export function TelegramLoginWidget({
  botUsername,
  instanceKey,
  onAuth,
  onError,
  disabled = false,
}: TelegramLoginWidgetProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const onAuthRef = useRef(onAuth);
  const onErrorRef = useRef(onError);
  onAuthRef.current = onAuth;
  onErrorRef.current = onError;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const cleanup = mountTelegramLoginWidget({
      container,
      botUsername,
      instanceKey,
      onAuth: (user) => {
        onAuthRef.current(serializeWidgetUser(user));
      },
      onError: (message) => {
        onErrorRef.current?.(message);
      },
    });

    return () => {
      cleanup();
      removeStaleTelegramLoginArtifacts(botUsername);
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
