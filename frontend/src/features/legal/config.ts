/**
 * Реквизиты исполнителя и контакты для юридических документов.
 *
 * Перед регистрацией в РКН и включением оплаты заполните operator.* и проверьте
 * dataStorageLocation (миграция prod в РФ — в беклоге, см. docs/operations-roadmap.md).
 */
export const LEGAL_CONFIG = {
  serviceName: "Tonika",
  serviceNameRu: "Тоника",
  siteUrl: "https://app.tonika.space",
  /** Дата последнего обновления документов (ISO или человекочитаемая в UI). */
  documentsUpdatedAt: "2026-07-02",
  operator: {
    /** ФИО самозанятого или наименование ИП. */
    fullName: "Демо",
    inn: "Демо",
    email: "demo@example.com",
    telegramSupportUrl: "https://t.me/tonika_support",
  },
  /** Первичное хранение ПДн (152-ФЗ). Обновить после миграции сервера. */
  dataStorageLocation:
    "территория Российской Федерации (целевое размещение; уточняется у оператора по запросу)",
} as const;
