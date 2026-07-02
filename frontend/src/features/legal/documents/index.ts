import { consentDocument } from "@/features/legal/documents/consent";
import { offerDocument } from "@/features/legal/documents/offer";
import { privacyDocument } from "@/features/legal/documents/privacy";
import { refundDocument } from "@/features/legal/documents/refund";
import { termsDocument } from "@/features/legal/documents/terms";
import type { LegalDocument, LegalDocumentId } from "@/features/legal/types";

const DOCUMENTS: Record<LegalDocumentId, LegalDocument> = {
  privacy: privacyDocument,
  terms: termsDocument,
  offer: offerDocument,
  refund: refundDocument,
  consent: consentDocument,
};

export function getLegalDocument(id: LegalDocumentId): LegalDocument {
  return DOCUMENTS[id];
}

export function getAllLegalDocuments(): LegalDocument[] {
  return Object.values(DOCUMENTS);
}
