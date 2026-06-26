/** Типы и утилиты для Telegram WebApp и Login Widget. */

export interface TelegramWidgetUser {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
  photo_url?: string;
  auth_date: number;
  hash: string;
}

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
    [key: `__tonikaTelegramAuth_${number}`]: ((user: TelegramWidgetUser) => void) | undefined;
  }
}

const WIDGET_SCRIPT = "https://telegram.org/js/telegram-widget.js?22";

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

export function mountTelegramLoginWidget(options: {
  container: HTMLElement;
  botUsername: string;
  instanceKey: number;
  onAuth: (user: TelegramWidgetUser) => void;
  onError?: (message: string) => void;
}): () => void {
  const { container, botUsername, instanceKey, onAuth, onError } = options;
  const callbackName = `__tonikaTelegramAuth_${instanceKey}` as const;

  removeStaleTelegramLoginArtifacts(botUsername);

  const onAuthRef = { current: onAuth };
  onAuthRef.current = onAuth;

  let lastUserId: number | null = null;
  let lastAuthAt = 0;

  window[callbackName] = (user: TelegramWidgetUser) => {
    const now = Date.now();
    if (user.id === lastUserId && now - lastAuthAt < 5000) return;
    lastUserId = user.id;
    lastAuthAt = now;
    // Safari: не трогаем React в stack закрытия OAuth-popup.
    queueMicrotask(() => {
      onAuthRef.current(user);
    });
  };

  container.innerHTML = "";

  const script = document.createElement("script");
  script.src = `${WIDGET_SCRIPT}&_=${instanceKey}`;
  script.async = true;
  script.setAttribute("data-telegram-login", botUsername);
  script.setAttribute("data-size", "large");
  script.setAttribute("data-radius", "16");
  script.setAttribute("data-onauth", `${callbackName}(user)`);
  script.setAttribute("data-request-access", "write");
  script.onerror = () => {
    onError?.("Не удалось загрузить Telegram Login Widget. Проверьте блокировщики и сеть.");
  };
  container.appendChild(script);

  return () => {
    container.innerHTML = "";
    delete window[callbackName];
  };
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

/**
 * Сериализует объект Login Widget callback в query string для POST /auth/telegram.
 * Порядок полей не важен — бэкенд сортирует при проверке подписи.
 */
export function serializeWidgetUser(user: TelegramWidgetUser): string {
  const params = new URLSearchParams();
  params.set("id", String(user.id));
  params.set("first_name", user.first_name);
  if (user.last_name) params.set("last_name", user.last_name);
  if (user.username) params.set("username", user.username);
  if (user.photo_url) params.set("photo_url", user.photo_url);
  params.set("auth_date", String(user.auth_date));
  params.set("hash", user.hash);
  return params.toString();
}
