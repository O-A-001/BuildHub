"use client";

import { FieldGuard } from "../../../features/field/shared";
import {
  DOCUMENTS_VIEW_PERMISSION,
  FieldDocumentsView,
} from "../../../features/field/views/documents-view";

// Экрани «Ҳуҷҷатҳо».
//
// Ҳамон коди `/construction`: экран нақшаҳо ва transmittal-ҳои ҳамон домени
// сохтмонро мекушояд ва сарҳади нав намесозад.
export default function FieldDocumentsPage() {
  return (
    <FieldGuard code={DOCUMENTS_VIEW_PERMISSION}>
      <FieldDocumentsView />
    </FieldGuard>
  );
}
