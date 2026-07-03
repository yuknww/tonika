import type { SVGProps } from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Navigate, Link, useLocation, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";

import { ScreenLoading } from "@/components/ScreenState";

import { Drum, Music, Play } from "@/design/icons";
import { Mark } from "@/design/ui";
import { authApi } from "@/features/auth/api";
import { useAuth } from "@/features/auth/AuthProvider";
import { TelegramLoginWidget } from "@/features/auth/TelegramLoginWidget";
import { getTelegramWebAppInitData, parseTelegramCallbackInitData } from "@/features/auth/telegram";
import { useTelegramAutoLogin } from "@/features/auth/useTelegramAutoLogin";
import { LegalFooter } from "@/features/legal/LegalFooter";
import { LEGAL_ROUTES } from "@/features/legal/links";
import { ApiError } from "@/lib/api";

function TelegramPlane(p: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      width={20}
      height={20}
      {...p}
    >
      <path d="M22 2 11 13" />
      <path d="M22 2 15 22l-4-9-9-4 20-7z" />
    </svg>
  );
}

function PhoneScreen(p: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      width={20}
      height={20}
      {...p}
    >
      <rect x="5" y="2" width="14" height="20" rx="2.5" />
      <path d="M9 18h6" />
    </svg>
  );
}

const VALUE_PROPS = [
  { Icon: Music, title: "Сет-листы и роли", desc: "Всё в одном месте, а не в пяти чатах" },
  { Icon: PhoneScreen, title: "Live mode на телефоне", desc: "Аккорды и структура прямо во время служения" },
  { Icon: TelegramPlane, title: "Подтверждение участия в Telegram", desc: "Команда отвечает там, где уже общается" },
] as const;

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
            Собирайте служение без хаоса в чатах
          </p>
        </div>

        <section className="animate-riseIn mt-10 w-full overflow-hidden rounded-4xl bg-gradient-to-b from-stage2 to-stage p-6 text-stageText shadow-warmLg">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-glow">
              <span className="h-1.5 w-1.5 animate-pulseDot rounded-full bg-glow" />
              Ближайшее
            </span>
            <span className="font-mono text-[12px] text-stageDim">служение</span>
          </div>

          <p className="mt-4 font-mono text-[13px] uppercase tracking-[0.14em] text-stageDim">
            Сет-лист · роли · явка
          </p>
          <h2 className="mt-1 text-balance font-display text-[1.75rem] leading-[1.1] text-stageText">
            Всё для команды в одном месте
          </h2>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-[12px] font-semibold text-stageText">
              <Music width={13} height={13} /> Песни
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-[12px] font-semibold text-stageText">
              <Drum width={13} height={13} /> Роли
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-sageSoft/20 px-2.5 py-1 text-[12px] font-semibold text-[#a8d48a]">
              <Play width={11} height={11} /> Live
            </span>
          </div>

          <div className="my-5 border-t border-stageLine" />

          <ul className="space-y-4">
            {VALUE_PROPS.map(({ Icon, title, desc }) => (
              <li key={title} className="flex items-start gap-3">
                <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-white/10 text-glow">
                  <Icon width={15} height={15} />
                </span>
                <div>
                  <p className="text-[14px] font-semibold text-stageText">{title}</p>
                  <p className="text-[12px] leading-relaxed text-stageDim">{desc}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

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

        <LegalFooter variant="dark" className="mt-8" />

        <p className="mt-4 font-mono text-[11px] uppercase tracking-[0.14em] text-muted/50">
          Пока только через Telegram
        </p>
      </div>
    </div>
  );
}
