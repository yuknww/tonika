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

interface TelegramLoginAuthOptions {
  bot_id: number | string;
  request_access?: boolean | string;
  lang?: string;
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
      Login?: {
        auth: (
          options: TelegramLoginAuthOptions,
          callback: (user: TelegramWidgetUser | false) => void,
        ) => void;
      };
    };
  }
}

const WIDGET_SCRIPT = "https://telegram.org/js/telegram-widget.js?22";

let widgetScriptPromise: Promise<void> | null = null;

/** Удаляет осиротевшие iframe старого Login Widget (фиксированный id `telegram-login-*`). */
export function removeStaleTelegramLoginIframes(): void {
  document.querySelectorAll('iframe[id^="telegram-login-"]').forEach((el) => {
    el.remove();
  });
}

/**
 * Загружает telegram-widget.js один раз (без data-атрибутов — без iframe-кнопки).
 * Для SPA: повторные вызовы безопасны, используется Telegram.Login.auth().
 */
export function loadTelegramWidgetScript(): Promise<void> {
  if (window.Telegram?.Login?.auth) {
    return Promise.resolve();
  }

  if (widgetScriptPromise) {
    return widgetScriptPromise;
  }

  widgetScriptPromise = new Promise<void>((resolve, reject) => {
    const fail = (message: string) => {
      widgetScriptPromise = null;
      reject(new Error(message));
    };

    const succeed = () => {
      if (window.Telegram?.Login?.auth) {
        resolve();
      } else {
        fail("Telegram Login SDK недоступен");
      }
    };

    document.querySelectorAll(`script[src^="${WIDGET_SCRIPT}"]`).forEach((node) => {
      const script = node as HTMLScriptElement;
      if (script.dataset.loaded !== "1") {
        script.remove();
      }
    });

    const readyScript = document.querySelector(
      `script[src^="${WIDGET_SCRIPT}"][data-loaded="1"]`,
    ) as HTMLScriptElement | null;
    if (readyScript) {
      succeed();
      return;
    }

    const script = document.createElement("script");
    script.src = WIDGET_SCRIPT;
    script.async = true;
    script.onload = () => {
      script.dataset.loaded = "1";
      succeed();
    };
    script.onerror = () => {
      script.remove();
      fail("Не удалось загрузить Telegram SDK");
    };
    document.head.appendChild(script);
  });

  return widgetScriptPromise;
}

/** Открывает OAuth popup Telegram Login (desktop, без iframe-overlay). */
export async function openTelegramLoginAuth(
  botId: number,
  onAuth: (user: TelegramWidgetUser) => void,
): Promise<void> {
  removeStaleTelegramLoginIframes();
  await loadTelegramWidgetScript();

  window.Telegram!.Login!.auth({ bot_id: botId, request_access: "write" }, (user) => {
    if (user) {
      onAuth(user);
    }
  });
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
