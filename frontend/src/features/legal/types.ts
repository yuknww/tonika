/** Раздел юридического документа. */
export interface LegalSection {
  heading: string;
  /** Абзацы раздела. Поддерживается простая разметка: **жирный**. */
  paragraphs: string[];
}

export interface LegalDocument {
  id: LegalDocumentId;
  title: string;
  description: string;
  sections: LegalSection[];
}

export type LegalDocumentId = "privacy" | "terms" | "offer" | "refund" | "consent";
