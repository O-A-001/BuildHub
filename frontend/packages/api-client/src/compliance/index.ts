// API-и МАРКАЗИ РИОЯИ ҚОНУН (Phase 17) — содироти маълумот ва дархости
// несткунии ҳисоб.
//
// *** ЧАРО ИН ДОМЕН БЕ ГЕЙТИ ПЛАН АСТ ***
// `apps/compliance/views.py` қасдан `RequiresFeature` НАДОРАД: гирифтани
// нусхаи маълумоти ХУД ва бастани ҳисоби ХУД ҲУҚУҚ аст, на функсияи
// фурӯхташаванда. Ҳеҷ ҷои ин файл набояд рамзи обунаро талаб кунад.
//
// *** ЧАРО ҲЕҶ МЕТОДИ ИН ҶО ИҶОЗАТРО ТАХМИН НАМЕКУНАД ***
// Гейт дар `services_export.resolve_subject`/`services_deletion._resolve_subject`
// аст ва он ба SCOPE вобаста мебошад: `scope=user`-и ХУДӢ ҳеҷ иҷозат
// намехоҳад, ҳол он ки `scope=company` иҷозати баландро талаб мекунад. Мизоҷ
// ҳамон рамзҳоро аз `COMPLIANCE_PERMISSIONS` мегирад (яъне аз реестри
// backend), на аз сатри дар ҷои кор навишташуда.

import type {
  AccountDeletionCreateBody,
  AccountDeletionRequest,
  AccountDeletionRequestCreated,
  DataExportCreateBody,
  DataExportJob,
  DataExportListFilters,
  DeletionDisclosure,
  DeletionRequestListFilters,
  ExportDownloadUrl,
  Paginated,
} from "@buildhub/types";
import type { QueryParams } from "../index";
import {
  COMPLIANCE_DELETIONS_ROOT,
  COMPLIANCE_DISCLOSURE_PATH,
  COMPLIANCE_EXPORTS_ROOT,
  complianceDeletionCancelPath,
  complianceDeletionPath,
  complianceExportDownloadUrlPath,
  complianceExportPath,
  type ComplianceHttp,
} from "./http";

export function createComplianceApi(http: ComplianceHttp) {
  return {
    exports: {
      /**
       * `GET /api/v1/compliance/exports/` — job-ҳои ХУДИ корбар.
       *
       * *** ҲАТТО СОҲИБИ ШИРКАТ JOB-И КАСИ ДИГАРРО НАМЕБИНАД ***
       * `DataExportJobViewSet.get_queryset` бе ҳеҷ шарт
       * `filter(created_by=self.request.user)` мекунад — ҳеҷ иҷозат инро
       * намекушояд. Ин қасдан аст: архиви содирот нусхаи ПУРРАИ маълумот аст
       * ва рӯйхати муштараки он ҳар маъмурро ба файли ҳамкораш мерасонд. Аз
       * ин рӯ саҳифа набояд «ҳамаи содиротҳои ширкат»-ро ваъда диҳад.
       */
      list: (params?: DataExportListFilters): Promise<Paginated<DataExportJob>> =>
        http.getList<DataExportJob>(COMPLIANCE_EXPORTS_ROOT, params as QueryParams),

      /** `GET /api/v1/compliance/exports/{id}/` — сатри бегона 404, на 403. */
      get: (id: string): Promise<DataExportJob> =>
        http.get<DataExportJob>(complianceExportPath(id)),

      /**
       * `POST /api/v1/compliance/exports/` — job месозад ва ба навбат мефиристад.
       *
       * Ҷавоб `201` бо сатри job аст; ҳолати он одатан `pending` мебошад ва
       * саҳифа бояд онро аз нав пурсад. `@idempotent(..., required=False)` —
       * калид ихтиёрист, вале мизоҷ онро ҳамеша мефиристад: содирот амали
       * ГАРОН аст ва такрори шабакавии он ду архиви якхеларо месохт.
       */
      create: (
        body: DataExportCreateBody,
        idempotencyKey?: string
      ): Promise<DataExportJob> =>
        http.post<DataExportJob>(COMPLIANCE_EXPORTS_ROOT, body, idempotencyKey),

      /**
       * `POST /api/v1/compliance/exports/{id}/download-url/`.
       *
       * *** URL КЭШ КАРДА НАМЕШАВАД ***
       * Он имзошуда ва кӯтоҳумр аст (`expires_in` сония). Нигоҳ доштани он дар
       * ҳолати барнома маънои тугмаи «Боргирӣ»-и МУРДА-ро дошт: корбар пас аз
       * якчанд дақиқа 403-и нофаҳмо мегирифт. Ҳар боргирӣ URL-и НАВ мегирад.
       *
       * Хатоҳои интизорӣ: `410 compliance_export_expired` (мӯҳлат гузашт),
       * `409 compliance_export_not_ready` (ҳанӯз тайёр нест),
       * `409 compliance_export_failed` (job шикаст).
       */
      downloadUrl: (id: string, idempotencyKey?: string): Promise<ExportDownloadUrl> =>
        http.post<ExportDownloadUrl>(
          complianceExportDownloadUrlPath(id),
          undefined,
          idempotencyKey
        ),
    },

    deletions: {
      /**
       * `GET /api/v1/compliance/deletion-requests/`.
       *
       * Бо `compliance.request_deletion` — ҳамаи дархостҳои ширкат; бе он —
       * танҳо дархостҳои ХУДИ корбар (`get_queryset`). Саҳифа набояд ин
       * фарқро тахмин кунад: сервер қаиси дурустро худаш бармегардонад.
       */
      list: (
        params?: DeletionRequestListFilters
      ): Promise<Paginated<AccountDeletionRequest>> =>
        http.getList<AccountDeletionRequest>(COMPLIANCE_DELETIONS_ROOT, params as QueryParams),

      /** `GET /api/v1/compliance/deletion-requests/{id}/`. */
      get: (id: string): Promise<AccountDeletionRequest> =>
        http.get<AccountDeletionRequest>(complianceDeletionPath(id)),

      /**
       * `GET /api/v1/compliance/deletion-requests/disclosure/` — матни ОШКОР.
       *
       * Ин даъват ПЕШ аз ҳар тасдиқ иҷро мешавад ва матни он бевосита нишон
       * дода мешавад. Он аз ҳамон реестре меояд, ки амалро иҷро мекунад, пас
       * ваъда ва рафтор аз ҳам ҷудо шуда наметавонанд.
       *
       * *** ХАТОИ ИН ДАЪВАТ ХОМӮШ КАРДА НАМЕШАВАД ***
       * Дар `notifications.channels()` fallback-и эҳтиётӣ дуруст буд, зеро он
       * ҷо натиҷа як рӯйхати намоишӣ аст. Ин ҷо баръакс: ошкорномаи «тахминӣ»
       * маҳз ҳамон ваъдаи дурӯғест, ки тамоми домен барои пешгирии он сохта
       * шудааст. Агар матн нарасад — тасдиқ набояд умуман кушода шавад.
       */
      disclosure: (): Promise<DeletionDisclosure> =>
        http.get<DeletionDisclosure>(COMPLIANCE_DISCLOSURE_PATH),

      /**
       * `POST /api/v1/compliance/deletion-requests/` — дархостро сабт мекунад.
       *
       * *** `201` МАЪНОИ «НЕСТ ШУД»-РО НАДОРАД ***
       * Ҷавоб сатри `pending` бо санаи НАҚШАВИИ `execute_after` аст. Иҷрокунанда
       * task-и даврӣ мебошад ва он пушти калиди `COMPLIANCE_DELETION_ENABLED`
       * меистад, ки ПЕШФАРЗ ХОМӮШ аст. Яъне `201` танҳо «дархост қабул шуд»-ро
       * исбот мекунад. Ягона далели иҷро `status === "completed"` бо
       * `completed_at`-и сервер аст — ниг. `deletionExecutionIsProven` дар
       * `@buildhub/types`. Ҳар матни UI бояд маҳз ҳаминро инъикос кунад.
       *
       * `acknowledge_effect` бояд аз амали ВОҚЕИИ корбар ояд; сахт `true`
       * навиштани он тасдиқро ба расмияти холӣ табдил медиҳад.
       */
      create: (
        body: AccountDeletionCreateBody,
        idempotencyKey?: string
      ): Promise<AccountDeletionRequestCreated> =>
        http.post<AccountDeletionRequestCreated>(
          COMPLIANCE_DELETIONS_ROOT,
          body,
          idempotencyKey
        ),

      /**
       * `POST /api/v1/compliance/deletion-requests/{id}/cancel/`.
       *
       * Танҳо дар `pending` кор мекунад; пас аз оғози `processing` сервер
       * `409 compliance_deletion_not_cancellable` медиҳад — қисми PII аллакай
       * рафтааст ва «бекор кардам» ваъдаи дурӯғ мешуд.
       */
      cancel: (id: string, idempotencyKey?: string): Promise<AccountDeletionRequest> =>
        http.post<AccountDeletionRequest>(
          complianceDeletionCancelPath(id),
          undefined,
          idempotencyKey
        ),
    },
  };
}

export type ComplianceApi = ReturnType<typeof createComplianceApi>;

export type { ComplianceHttp } from "./http";
export {
  COMPLIANCE_DELETIONS_ROOT,
  COMPLIANCE_DISCLOSURE_PATH,
  COMPLIANCE_EXPORTS_ROOT,
  COMPLIANCE_IDEMPOTENCY_HEADER,
  complianceDeletionCancelPath,
  complianceDeletionPath,
  complianceExportDownloadUrlPath,
  complianceExportPath,
} from "./http";
