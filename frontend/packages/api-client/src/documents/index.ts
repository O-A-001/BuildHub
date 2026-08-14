// API-и МАРКАЗИ ҲУҶҶАТ (Phase 13) — феҳристи федератсияшуда, ҷустуҷӯ, сабади
// тасдиқ ва делегатсия.
//
// Ҳамаи роҳҳо аз ЯК реша мераванд (`/api/v1/documents/`). Тести
// `__tests__/contract.test.ts` ҳар роҳ ва ҳар рӯйхатро бо `apps/documents/*.py`
// муқоиса мекунад.
//
// *** ИН ДОМЕН МАРКАЗИ ҲУҶҶАТИ СОХТМОНРО ИВАЗ НАМЕКУНАД ***
// `client.construction.documents` ҳамон ҷое мемонад, ки буд: он реестри
// ревизия, transmittal ва занҷири тасдиқи ДОМЕН аст. Ин ҷо қабати ФЕДЕРАТСИЯ
// аст — ЯК рӯйхат рӯи 25 навъ, бе ҳеҷ mutation-и ҳуҷҷат. Ҳар сатри он ба
// саҳифаи домени худ мебарад (`DocumentIndexEntry.url`).

import { createDocumentsApprovalsApi } from "./approvals";
import { createDocumentsDelegationsApi } from "./delegations";
import { type DocumentsHttp } from "./http";
import { createDocumentsRegistryApi } from "./registry";

export function createDocumentsApi(http: DocumentsHttp) {
  return {
    /** `kinds/`, `` (феҳрист) ва `search/` — ҳар се ТАНҲО-ХОНИШ. */
    registry: createDocumentsRegistryApi(http),

    /** `approvals/inbox/` ва `approvals/{kind}/{id}/decide/`. */
    approvals: createDocumentsApprovalsApi(http),

    /** `delegations/…` — ягона қисми домен, ки МЕНАВИСАД. */
    delegations: createDocumentsDelegationsApi(http),
  };
}

export type DocumentsApi = ReturnType<typeof createDocumentsApi>;

export type { DocumentsHttp } from "./http";
export {
  DOCUMENTS_APPROVALS_INBOX_ROOT,
  DOCUMENTS_APPROVALS_ROOT,
  DOCUMENTS_APPROVAL_KINDS_ROOT,
  DOCUMENTS_DELEGATIONS_ROOT,
  DOCUMENTS_EXPORT_ROOT,
  DOCUMENTS_IDEMPOTENCY_HEADER,
  DOCUMENTS_KINDS_ROOT,
  DOCUMENTS_ROOT,
  DOCUMENTS_SEARCH_ROOT,
} from "./http";
export type { DocumentsRawFile } from "./http";
export {
  createDocumentsRegistryApi,
  exportHeadersVisible,
  isExportTruncated,
  parseExport,
  type DocumentsRegistryApi,
} from "./registry";
export { createDocumentsApprovalsApi, type DocumentsApprovalsApi } from "./approvals";
export { createDocumentsDelegationsApi, type DocumentsDelegationsApi } from "./delegations";
