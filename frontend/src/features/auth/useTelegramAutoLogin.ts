import { useEffect, useRef, useState } from "react";

import {
  getTelegramWebAppInitData,
  initTelegramWebApp,
  isLikelyTelegramWebView,
  loadTelegramWebAppSdk,
} from "@/features/auth/telegram";

interface UseTelegramAutoLoginOptions {
  enabled: boolean;
  onLogin: (initData: string) => Promise<void>;
}

/**
 * Авто-вход через Telegram WebApp initData при открытии PWA внутри Telegram.
 *
 * SDK грузится лениво (см. `loadTelegramWebAppSdk`): в обычном браузере скрипт
 * telegram.org не запрашивается, поэтому загрузка страницы не зависит от
 * доступности Telegram (важно для РФ без VPN). Значение `inWebApp` реактивное:
 * первично оцениваем синхронно (без мигания виджета), затем уточняем после
 * загрузки SDK.
 */
export function useTelegramAutoLogin({ enabled, onLogin }: UseTelegramAutoLoginOptions): boolean {
  const attemptedRef = useRef(false);
  const [inWebApp, setInWebApp] = useState(() => isLikelyTelegramWebView());

  useEffect(() => {
    if (!enabled || attemptedRef.current) return;

    let cancelled = false;
    void loadTelegramWebAppSdk().then((webApp) => {
      if (cancelled) return;
      if (!webApp) {
        setInWebApp(false);
        return;
      }
      setInWebApp(true);
      initTelegramWebApp();
      const initData = getTelegramWebAppInitData();
      if (!initData || attemptedRef.current) return;
      attemptedRef.current = true;
      void onLogin(initData);
    });

    return () => {
      cancelled = true;
    };
  }, [enabled, onLogin]);

  return inWebApp;
}
