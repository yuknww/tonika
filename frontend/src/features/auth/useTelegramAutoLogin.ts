import { useEffect, useRef, useState } from "react";

import {
  getTelegramWebAppInitData,
  initTelegramWebApp,
  isTelegramWebApp,
  loadTelegramWebAppSdk,
} from "@/features/auth/telegram";

interface UseTelegramAutoLoginOptions {
  enabled: boolean;
  onLogin: (initData: string) => Promise<void>;
}

/**
 * Авто-вход через Telegram Mini App при открытии PWA внутри Telegram.
 *
 * initData снимается из launch-хэша синхронно при старте (см. `telegram.ts`),
 * поэтому вход не зависит от загрузки SDK с telegram.org — важно для РФ, где
 * telegram.org недоступен даже внутри in-app браузера. SDK подгружаем
 * best-effort только для `ready()`/`expand()`.
 */
export function useTelegramAutoLogin({ enabled, onLogin }: UseTelegramAutoLoginOptions): boolean {
  const attemptedRef = useRef(false);
  const [inWebApp] = useState(() => isTelegramWebApp());

  useEffect(() => {
    if (!enabled || !inWebApp || attemptedRef.current) return;

    const initData = getTelegramWebAppInitData();
    if (!initData) return;

    attemptedRef.current = true;
    // Косметика WebApp SDK — не блокирует вход и не мешает при недоступности telegram.org.
    void loadTelegramWebAppSdk().then((webApp) => {
      if (webApp) initTelegramWebApp();
    });
    void onLogin(initData);
  }, [enabled, inWebApp, onLogin]);

  return inWebApp;
}
