import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Navigate, Link, useLocation, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";

import { ScreenLoading } from "@/components/ScreenState";

import { Mark } from "@/design/ui";
import { WelcomeValuePropsCard } from "@/design/screens/welcomeShared";
import { authApi } from "@/features/auth/api";
import { useAuth } from "@/features/auth/AuthProvider";
import { TelegramLoginWidget } from "@/features/auth/TelegramLoginWidget";
import { getTelegramWebAppInitData, parseTelegramCallbackInitData } from "@/features/auth/telegram";
import { useTelegramAutoLogin } from "@/features/auth/useTelegramAutoLogin";
import { LegalFooter } from "@/features/legal/LegalFooter";
import { LEGAL_ROUTES } from "@/features/legal/links";
import { ApiError } from "@/lib/api";

interface WelcomeLocationState {
  from?: string;
}

export function WelcomePage() {
  const navigate = useNavigate();
  const location = useLocation();
  const returnTo = (location.state as WelcomeLocationState | null)?.from ?? "/";
  const { devLogin, demoLogin, telegramLogin, isAuthenticated, isLoading } = useAuth();
  const [error, setError] = useState<string | null>(null);
  // Виджет Telegram не поднялся (скрипт telegram.org недоступен, напр. РФ без VPN).
  const [telegramUnavailable, setTelegramUnavailable] = useState(false);
  // Сразу считаем, что грузимся, если открылись по redirect-callback Telegram — без мигания виджета.
  const [loading, setLoading] = useState(() => parseTelegramCallbackInitData(window.location.search) !== null);
  const loginInFlightRef = useRef(false);
  const widgetSessionKey = useMemo(() => Date.now(), [location.key]);
  // URL для redirect-режима виджета: Telegram вернёт сюда параметры авторизации.
  const authUrl = useMemo(() => `${window.location.origin}/welcome`, []);

  useEffect(() => {
    setError(null);
    setTelegramUnavailable(false);
    if (!loginInFlightRef.current) {
      setLoading(false);
    }
  }, [location.key]);

  const configQuery = useQuery({
    queryKey: ["telegram-config"],
    queryFn: authApi.telegramConfig,
    staleTime: 60_000,
  });

  const handleTelegramLogin = useCallback(
    async (initData: string) => {
      if (loginInFlightRef.current) return;
      loginInFlightRef.current = true;
      setError(null);
      setLoading(true);
      try {
        await telegramLogin(initData);
        navigate(returnTo, { replace: true });
      } catch (err) {
        const message =
          err instanceof ApiError ? err.message : "Не удалось войти через Telegram. Попробуйте ещё раз.";
        setError(message);
      } finally {
        setLoading(false);
        loginInFlightRef.current = false;
      }
    },
    [telegramLogin, navigate, returnTo],
  );

  const inWebApp = useTelegramAutoLogin({
    enabled: !isAuthenticated && !isLoading,
    onLogin: handleTelegramLogin,
  });

  // Redirect-callback Telegram Login Widget: при загрузке /welcome с параметрами авторизации
  // забираем init_data из URL, логинимся и чистим query (Safari-safe, без JS в стеке popup).
  const callbackHandledRef = useRef(false);
  useEffect(() => {
    if (callbackHandledRef.current) return;
    const initData = parseTelegramCallbackInitData(window.location.search);
    if (!initData) return;
    callbackHandledRef.current = true;
    window.history.replaceState(null, "", window.location.pathname);
    void handleTelegramLogin(initData);
  }, [handleTelegramLogin]);

  // Redirect-режим: OAuth идёт в popup → полный reload страницы, виджет держать не нужно.
  // Показываем загрузку, пока логинимся (loading) или дожидаемся /me после setTokens (isLoading).
  if (loading || isLoading) {
    return (
      <div className="day-bg flex min-h-screen items-center justify-center">
        <ScreenLoading label="Проверяем вход…" />
      </div>
    );
  }

  if (isAuthenticated) {
    return <Navigate to={returnTo} replace />;
  }

  const handleDevLogin = async () => {
    setError(null);
    setLoading(true);
    try {
      await devLogin();
      navigate(returnTo, { replace: true });
    } catch (err) {
      const message =
        err instanceof ApiError ? err.message : "Не удалось войти. Проверьте, что backend запущен.";
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = async () => {
    setError(null);
    setLoading(true);
    try {
      await demoLogin();
      navigate(returnTo, { replace: true });
    } catch (err) {
      const message =
        err instanceof ApiError ? err.message : "Не удалось открыть демо. Попробуйте ещё раз.";
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  const botUsername = configQuery.data?.bot_username ?? null;
  const showWidget = !inWebApp && Boolean(botUsername) && !telegramUnavailable;
  const demoEnabled = configQuery.data?.demo_enabled ?? false;

  return (
    <div
      data-theme="wax"
      className="day-bg flex min-h-screen w-full flex-col items-center justify-center px-5 py-14"
    >
      <div className="flex w-full max-w-md flex-col items-center">
        <div className="animate-riseIn flex flex-col items-center text-center">
          <Mark size={56} />
          <h1 className="mt-4 font-display text-[2.5rem] leading-none tracking-tight text-ink">
            Tonika
          </h1>
          <p className="mt-2.5 max-w-[22rem] text-balance text-center text-[15px] leading-relaxed text-muted">
            Всё для прославления — в одном месте
          </p>
        </div>

        <WelcomeValuePropsCard />

        <div className="mt-8 w-full space-y-3">
          {showWidget && botUsername && (
            <TelegramLoginWidget
              key={widgetSessionKey}
              instanceKey={widgetSessionKey}
              botUsername={botUsername}
              authUrl={authUrl}
              disabled={loading}
              onError={() => setTelegramUnavailable(true)}
            />
          )}

          {telegramUnavailable && !inWebApp && (
            <div className="rounded-2xl border border-line bg-card px-4 py-3 text-center text-[13px] text-muted">
              Не удалось подключиться к Telegram. Похоже, он недоступен без VPN —{" "}
              {demoEnabled ? "откройте демо ниже, чтобы осмотреться." : "попробуйте включить VPN и обновить страницу."}
            </div>
          )}

          {!inWebApp && !botUsername && !configQuery.isLoading && (
            <div className="rounded-2xl border border-line bg-card px-4 py-3 text-center text-[13px] text-muted">
              Telegram-вход не настроен на сервере.
              {import.meta.env.DEV && " Используйте демо-вход ниже."}
            </div>
          )}

          {configQuery.isLoading && !inWebApp && (
            <div className="flex min-h-11 items-center justify-center text-[13px] text-muted">
              Загружаем…
            </div>
          )}

          {demoEnabled && !inWebApp && (
            <div className="space-y-1.5">
              <button
                type="button"
                disabled={loading}
                onClick={() => void handleDemoLogin()}
                className="flex min-h-11 w-full items-center justify-center rounded-2xl border border-line bg-card px-4 py-3.5 text-[15px] font-semibold text-ink shadow-warm transition hover:bg-paper active:scale-[0.98] disabled:opacity-60"
              >
                {loading ? "Открываем…" : "Посмотреть демо"}
              </button>
              <p className="text-center text-[12px] text-muted">Осмотреться без регистрации</p>
            </div>
          )}

          {inWebApp && error && (
            <button
              type="button"
              disabled={loading}
              onClick={() => void handleTelegramLogin(getTelegramWebAppInitData())}
              className="flex min-h-11 w-full items-center justify-center rounded-2xl bg-ink px-4 py-3.5 text-[15px] font-semibold text-paper shadow-warm transition active:scale-[0.98] disabled:opacity-60"
            >
              {loading ? "Входим…" : "Повторить вход"}
            </button>
          )}

          {import.meta.env.DEV && (
            <button
              type="button"
              disabled={loading}
              onClick={() => void handleDevLogin()}
              className="flex min-h-11 w-full items-center justify-center rounded-2xl border border-line bg-card px-4 py-3.5 text-[15px] font-semibold text-ink shadow-warm transition hover:bg-paper active:scale-[0.98] disabled:opacity-60"
            >
              {loading ? "Входим…" : "Войти как демо (dev)"}
            </button>
          )}

          {error && (
            <p className="rounded-2xl bg-claretSoft px-4 py-3 text-center text-[13px] text-claret">
              {error}
            </p>
          )}

          <p className="text-center text-[12px] text-muted">
            Нажимая «Войти», вы принимаете{" "}
            <Link
              to={LEGAL_ROUTES.terms}
              className="underline decoration-muted/50 underline-offset-2 hover:text-ink"
            >
              пользовательское соглашение
            </Link>{" "}
            и даёте{" "}
            <Link
              to={LEGAL_ROUTES.consent}
              className="underline decoration-muted/50 underline-offset-2 hover:text-ink"
            >
              согласие на обработку персональных данных
            </Link>
            .
          </p>
        </div>

        <LegalFooter className="mt-8" />

        <p className="mt-4 font-mono text-[11px] uppercase tracking-[0.14em] text-muted/50">
          Пока только через Telegram
        </p>
      </div>
    </div>
  );
}
