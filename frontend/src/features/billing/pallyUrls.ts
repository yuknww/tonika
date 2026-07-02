/**
 * URL для настройки магазина Pally (PayPalych).
 *
 * Скопируйте в личный кабинет Pally → Магазины → Ссылки.
 * Контракт и потоки — docs/architecture/billing-pally.md
 *
 * Эндпоинты на бэкенде пока не реализованы.
 */
const APP_ORIGIN = "https://app.tonika.space";
const API_PREFIX = `${APP_ORIGIN}/api/v1/billing/pally`;

/** Значения для формы Pally. */
export const PALLY_STORE_URLS = {
  /** URL магазина (витрина для модерации). */
  storeUrl: APP_ORIGIN,
  /** Success URL — POST после успешной оплаты. */
  successUrl: `${API_PREFIX}/return/success`,
  /** Fail URL — POST после неуспешной оплаты. */
  failUrl: `${API_PREFIX}/return/fail`,
  /** Result URL — webhook об оплате. */
  resultUrl: `${API_PREFIX}/webhook/payment`,
  /** Refund URL — webhook о возврате. */
  refundUrl: `${API_PREFIX}/webhook/refund`,
  /** Chargeback URL — webhook о чарджбэке. */
  chargebackUrl: `${API_PREFIX}/webhook/chargeback`,
} as const;

/** Куда редиректить пользователя после обработки return URL (GET). */
export const PALLY_RETURN_REDIRECT = {
  success: `${APP_ORIGIN}/profile/subscription?payment=success`,
  fail: `${APP_ORIGIN}/profile/subscription?payment=failed`,
} as const;
