import { useEffect, useRef } from "react";

import { getTelegramWebAppInitData, initTelegramWebApp, isTelegramWebApp } from "@/features/auth/telegram";

interface UseTelegramAutoLoginOptions {
  enabled: boolean;
  onLogin: (initData: string) => Promise<void>;
}

/**
 * Авто-вход через Telegram WebApp initData при открытии PWA внутри Telegram.
 * Вызывает onLogin один раз, если initData непустой.
 */
export function useTelegramAutoLogin({ enabled, onLogin }: UseTelegramAutoLoginOptions): boolean {
  const attemptedRef = useRef(false);
  const inWebApp = isTelegramWebApp();

  useEffect(() => {
    if (!enabled || !inWebApp || attemptedRef.current) return;

    initTelegramWebApp();
    const initData = getTelegramWebAppInitData();
    if (!initData) return;

    attemptedRef.current = true;
    void onLogin(initData);
  }, [enabled, inWebApp, onLogin]);

  return inWebApp;
}
