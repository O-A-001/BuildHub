// Сабади ЯГОНАи тасдиқ — `apps/documents/views_inbox.py`.
//
// *** ЧАРО САБАД САҲИФАБАНДӢ НАДОРАД ***
// `ApprovalInboxView` як `APIView` аст ва рӯйхатро ба `MAX_INBOX_ITEMS = 100`
// маҳдуд мекунад. Сабад рӯйхати КОР аст, на ҳисобот: касе, ки 100 имзои
// интизорӣ дорад, ба саҳифаи дуюм ниёз надорад — ӯ ба филтр ниёз дорад.
//
// *** ЧАРО ҚАРОР ДАР ҲАМИН ФАЙЛ АСТ ***
// `decide` роҳи худро аз `kind` ва `document_id` месозад. Гузоштани он ба
// файли ҷудо маънои онро дошт, ки шакли роҳ дар ду ҷо зиндагӣ мекунад.

import type {
  ApprovalDecideBody,
  ApprovalDecideResult,
  ApprovalInbox,
  ApprovalInboxFilters,
  ApprovalKind,
} from "@buildhub/types";
import type { QueryParams } from "../index";
import {
  DOCUMENTS_APPROVALS_INBOX_ROOT,
  DOCUMENTS_APPROVALS_ROOT,
  DOCUMENTS_APPROVAL_KINDS_ROOT,
  type DocumentsHttp,
} from "./http";

export function createDocumentsApprovalsApi(http: DocumentsHttp) {
  return {
    /**
     * `GET /documents/approval-kinds/` — реестри нӯҳ навъи САБАД.
     *
     * Ҷавоб массиви ОДДӢ аст (`APIView`), бинобар ин `get`, на `getList`.
     *
     * *** ЧАРО ИН КАТАЛОГ АЗ РӮИ ИҶОЗАТ ФИЛТР НАМЕШАВАД ***
     * Бар хилофи `registry.kinds()`, ин ҷо ҳама нӯҳ навъ ҳамеша меоянд ва ҳар
     * банд ду байрақи ОШКОР дорад (`can_view`, `can_decide`) + байрақи сеюми
     * ҳалкунанда `supports_delegation`. UI бояд ҳарсеро ИСТИФОДА барад:
     * пинҳон кардани навъи `supports_delegation: false` корбарро гумроҳ
     * мекард (ӯ онро дар сабад мебинад), ва пешниҳоди он ҳамчун интихоби
     * кордор ба `422 approval_delegation_invalid` мебурд.
     *
     * ДУ истеъмолкунанда: филтри `?kind=`-и сабад ва рӯйхати `document_types`-и
     * делегатсия. Аз ин рӯ дар `approvals`, на дар `delegations`: он ҷо ду
     * нусхаи дархост пайдо мешуд.
     */
    kinds: () => http.get<ApprovalKind[]>(DOCUMENTS_APPROVAL_KINDS_ROOT),

    /**
     * `GET /documents/approvals/inbox/` — `approval.inbox_view`.
     *
     * Ҷавоб объекти ҲАМВОР аст (`{generated_at, count, counts_by_module,
     * items}`), на саҳифабандӣ — бинобар ин `get`, на `getList`.
     *
     * `counts_by_module` дар СЕРВЕР ҳисоб мешавад ва мизоҷ онро аз нав
     * НАМЕҲИСОБАД: ҳангоми расидан ба ҳадди 100 ду ҷои ҳисоб ду рақами
     * гуногун медод.
     */
    inbox: (params?: ApprovalInboxFilters) =>
      http.get<ApprovalInbox>(DOCUMENTS_APPROVALS_INBOX_ROOT, params as QueryParams),

    /**
     * `POST /documents/approvals/{kind}/{document_id}/decide/`.
     *
     * *** ЧАРО РОҲ АЗ БАНД ГИРИФТА МЕШАВАД, НА СОХТА ***
     * Ҳар банди сабад `decision_endpoint`-и ТАЙЁР дорад (ё `null`, агар корбар
     * иҷозати қарор надошта бошад). Ин метод ҳамон роҳро аз `kind`/`id`-и худи
     * банд месозад — шакли якхела, вале даъваткунанда бояд ПЕШ аз он
     * `can_decide`-ро санҷад. §132: банди «мурда» манъ аст.
     *
     * `expected_version` танҳо барои навъҳои дорои `needs_expected_version`
     * ҲАТМИСТ (ҳозир — `construction_document`). Барои навъҳои дигар
     * фиристодани он маҷбурӣ рақами бардурӯғ месохт.
     */
    decide: (
      kind: string,
      documentId: string,
      body: ApprovalDecideBody,
      idempotencyKey?: string
    ) =>
      http.post<ApprovalDecideResult>(
        `${DOCUMENTS_APPROVALS_ROOT}${kind}/${documentId}/decide/`,
        body,
        idempotencyKey
      ),
  };
}

export type DocumentsApprovalsApi = ReturnType<typeof createDocumentsApprovalsApi>;
