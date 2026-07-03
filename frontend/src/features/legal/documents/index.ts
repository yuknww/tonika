import { consentDocument } from "@/features/legal/documents/consent";
import { privacyDocument } from "@/features/legal/documents/privacy";
import { termsDocument } from "@/features/legal/documents/terms";
import type { LegalDocument, LegalDocumentId } from "@/features/legal/types";

const DOCUMENTS: Record<LegalDocumentId, LegalDocument> = {
  privacy: privacyDocument,
  terms: termsDocument,
  consent: consentDocument,
};

export function getLegalDocument(id: LegalDocumentId): LegalDocument {
  return DOCUMENTS[id];
}

export function getAllLegalDocuments(): LegalDocument[] {
  return Object.values(DOCUMENTS);
}
