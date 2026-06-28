/** Типы и утилиты для Telegram WebApp и Login Widget. */

interface TelegramWebApp {
  initData: string;
  initDataUnsafe: { user?: { id: number } };
  ready: () => void;
  expand: () => void;
}

declare global {
  interface Window {
    Telegram?: {
      WebApp?: TelegramWebApp;
    };
  }
}

const WIDGET_SCRIPT = "https://telegram.org/js/telegram-widget.js?22";

/** Поля, которые Telegram Login Widget возвращает в redirect (data-auth-url). */
const CALLBACK_FIELDS = [
  "id",
  "first_name",
  "last_name",
  "username",
  "photo_url",
  "auth_date",
  "hash",
] as const;

function loginIframeId(botUsername: string): string {
  return `telegram-login-${botUsername.replace(/[^a-z0-9_]/gi, "-")}`;
}

/** Удаляет осиротевшие артефакты Login Widget (iframe/script с фиксированным id). */
export function removeStaleTelegramLoginArtifacts(botUsername?: string): void {
  document.querySelectorAll('iframe[id^="telegram-login-"]').forEach((el) => {
    el.remove();
  });
  document.querySelectorAll("script[data-telegram-login]").forEach((el) => {
    el.remove();
  });
  if (botUsername) {
    document.getElementById(loginIframeId(botUsername))?.remove();
  }
}

/** @deprecated используйте removeStaleTelegramLoginArtifacts */
export function removeStaleTelegramLoginIframes(): void {
  removeStaleTelegramLoginArtifacts();
}

/**
 * Монтирует Telegram Login Widget в redirect-режиме (`data-auth-url`).
 *
 * Почему redirect, а не JS-callback (`data-onauth`): в Safari вызов колбэка происходит
 * в стеке закрытия OAuth-popup, и любое касание React там роняет вкладку (renderer crash).
 * Redirect просто перезагружает страницу с параметрами в URL — никакого JS в этом стеке,
 * поэтому работает во всех браузерах. Параметры разбираем при загрузке через
 * `parseTelegramCallbackInitData`.
 */
export function mountTelegramLoginWidget(options: {
  container: HTMLElement;
  botUsername: string;
  instanceKey: number;
  authUrl: string;
  onError?: (message: string) => void;
}): () => void {
  const { container, botUsername, instanceKey, authUrl, onError } = options;

  removeStaleTelegramLoginArtifacts(botUsername);
  container.innerHTML = "";

  const script = document.createElement("script");
  script.src = `${WIDGET_SCRIPT}&_=${instanceKey}`;
  script.async = true;
  script.setAttribute("data-telegram-login", botUsername);
  script.setAttribute("data-size", "large");
  script.setAttribute("data-radius", "16");
  script.setAttribute("data-auth-url", authUrl);
  script.setAttribute("data-request-access", "write");
  script.onerror = () => {
    onError?.("Не удалось загрузить Telegram Login Widget. Проверьте блокировщики и сеть.");
  };
  container.appendChild(script);

  return () => {
    container.innerHTML = "";
  };
}

/**
 * Разбирает параметры Telegram Login Widget из query string после redirect.
 * Возвращает init_data (query string только из telegram-полей) для POST /auth/telegram,
 * либо null, если это не callback Telegram. Лишние параметры отбрасываем — иначе
 * бэкенд не сойдётся по подписи (hash считается по всем полям, кроме hash).
 */
export function parseTelegramCallbackInitData(search: string): string | null {
  const params = new URLSearchParams(search);
  if (!params.get("id") || !params.get("auth_date") || !params.get("hash")) {
    return null;
  }
  const out = new URLSearchParams();
  for (const field of CALLBACK_FIELDS) {
    const value = params.get(field);
    if (value !== null) out.set(field, value);
  }
  return out.toString();
}

/** Открыто ли приложение внутри Telegram WebApp с непустым initData. */
export function isTelegramWebApp(): boolean {
  return Boolean(window.Telegram?.WebApp?.initData);
}

/** initData из Telegram WebApp SDK (пустая строка вне Telegram). */
export function getTelegramWebAppInitData(): string {
  return window.Telegram?.WebApp?.initData ?? "";
}

/** Подготовка WebApp SDK после загрузки страницы. */
export function initTelegramWebApp(): void {
  const webApp = window.Telegram?.WebApp;
  if (!webApp) return;
  webApp.ready();
  webApp.expand();
}
