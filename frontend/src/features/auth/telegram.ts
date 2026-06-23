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
    __tonikaTelegramAuth?: (user: TelegramWidgetUser) => void;
  }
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
