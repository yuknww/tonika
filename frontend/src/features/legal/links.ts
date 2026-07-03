import type { LegalDocumentId } from "@/features/legal/types";

export const LEGAL_ROUTES: Record<LegalDocumentId, string> = {
  privacy: "/legal/privacy",
  terms: "/legal/terms",
  consent: "/legal/consent",
};

/** Ссылки в футере — минимальный набор для пилота. */
export const LEGAL_NAV_ITEMS: { id: LegalDocumentId; label: string }[] = [
  { id: "privacy", label: "Политика ПДн" },
  { id: "terms", label: "Пользовательское соглашение" },
  { id: "consent", label: "Согласие на ПДн" },
];

export function isLegalDocumentId(value: string | undefined): value is LegalDocumentId {
  return value === "privacy" || value === "terms" || value === "consent";
}
