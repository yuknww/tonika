import { Link, Navigate, useParams } from "react-router-dom";

import { ArrowLeft } from "@/design/icons";
import { LEGAL_CONFIG } from "@/features/legal/config";
import { getLegalDocument } from "@/features/legal/documents";
import { LegalDocumentBody } from "@/features/legal/LegalDocumentBody";
import { LegalFooter } from "@/features/legal/LegalFooter";
import { isLegalDocumentId } from "@/features/legal/links";
/** Публичная страница юридического документа (/legal/:docId). */
export function LegalPage() {
  const { docId } = useParams<{ docId: string }>();

  if (!isLegalDocumentId(docId)) {
    return <Navigate to="/legal/privacy" replace />;
  }

  const document = getLegalDocument(docId);
  const { documentsUpdatedAt } = LEGAL_CONFIG;

  return (
    <div data-theme="wax" className="day-bg min-h-screen px-5 py-7 md:px-8">
      <div className="mx-auto max-w-2xl">
        <header className="animate-riseIn">
          <Link
            to="/welcome"
            className="mb-5 inline-flex min-h-11 items-center gap-2 text-[14px] font-medium text-muted transition hover:text-ink"
          >
            <ArrowLeft width={18} height={18} />
            На главную
          </Link>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">
            Юридические документы
          </p>
          <h1 className="mt-2 font-display text-3xl text-ink md:text-4xl">{document.title}</h1>
          <p className="mt-2 text-[15px] text-muted">{document.description}</p>
          <p className="mt-1 font-mono text-[12px] text-muted">Редакция от {documentsUpdatedAt}</p>
        </header>

        <div className="animate-riseIn mt-8 rounded-4xl border border-line bg-card p-5 shadow-warm md:p-8">
          <LegalDocumentBody sections={document.sections} />
        </div>

        <LegalFooter className="mt-10 pb-8" />
      </div>
    </div>
  );
}
