/**
 * Реквизиты исполнителя и контакты для юридических документов.
 *
 * Перед регистрацией в РКН и включением оплаты проверьте
 * dataStorageLocation (миграция prod в РФ — в беклоге, см. docs/operations-roadmap.md).
 */
import { SUPPORT_CONTACT_URL } from "@/lib/supportContact";

export const LEGAL_CONFIG = {
  serviceName: "Tonika",
  serviceNameRu: "Тоника",
  siteUrl: "https://app.tonika.space",
  /** Дата последнего обновления документов (ISO или человекочитаемая в UI). */
  documentsUpdatedAt: "2026-07-03",
  operator: {
    /** ФИО самозанятого или наименование ИП. */
    fullName: "Демо",
    inn: "Демо",
    email: "demo@example.com",
    telegramSupportUrl: SUPPORT_CONTACT_URL,
  },
  /** Первичное хранение ПДн (152-ФЗ). Обновить после миграции сервера. */
  dataStorageLocation:
    "территория Российской Федерации (целевое размещение; уточняется у оператора по запросу)",
} as const;
