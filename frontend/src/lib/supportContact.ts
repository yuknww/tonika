/**
 * Контакт поддержки в Telegram (тарифы, юридические документы, футер).
 *
 * В dev: `frontend/.env` → `VITE_SUPPORT_CONTACT_URL=https://app.tonika.space`
 * В prod: переменная передаётся при сборке Docker-образа (см. frontend/Dockerfile).
 *
 * `SUPPORT_CONTACT_URL` в `.env.prod` на VPS **не влияет** на фронт — он уже собран статикой.
 */
const DEFAULT_SUPPORT_CONTACT_URL = "https://app.tonika.space";

export const SUPPORT_CONTACT_URL =
  import.meta.env.VITE_SUPPORT_CONTACT_URL?.trim() || DEFAULT_SUPPORT_CONTACT_URL;
