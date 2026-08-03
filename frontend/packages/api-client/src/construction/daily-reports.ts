// API-и ҳисоботи рӯзонаи объект — `/construction/daily-reports/`.
//
// `DELETE` умуман нест: ҳисобот ҳуҷҷати ҳуқуқист. Бардоштани замима низ
// `POST` аст (`attachments-remove/`), зеро он `expected_version` мехоҳад, ки
// дар бадан меояд.
//
// *** ЧАРО ЧОР МЕТОДИ ҶУДОГОНАИ ГУЗАРИШ ***
// Бар хилофи вазифа, backend ин ҷо ЧОР роҳи алоҳида дорад
// (`submit`/`approve`/`reject`/`reopen`) ва ҳар кадом иҷозати худро мехоҳад.
// Як методи умумии `transition(to_status)` роҳи мавҷуднабударо месохт.

import type {
  ConstructionDownloadUrl,
  DailyReportAttachment,
  DailyReportAttachmentCompleteBody,
  DailyReportAttachmentCreated,
  DailyReportAttachmentRemoveBody,
  DailyReportAttachmentUploadBody,
  DailyReportDuplicateBody,
  DailyReportHistoryEntry,
  DailyReportTransitionBody,
  DailySiteReport,
  DailySiteReportCreateBody,
  DailySiteReportFilters,
  DailySiteReportListItem,
  DailySiteReportUpdateBody,
  Paginated,
  UUID,
} from "@buildhub/types";
import { CONSTRUCTION_ROOT, type ConstructionHttp } from "./http";

const REPORTS = `${CONSTRUCTION_ROOT}daily-reports/`;

export function createConstructionDailyReportsApi(http: ConstructionHttp) {
  return {
    list(params?: DailySiteReportFilters): Promise<Paginated<DailySiteReportListItem>> {
      return http.getList<DailySiteReportListItem>(REPORTS, { ...params });
    },

    /** Ҳисоботи пурра бо ҳамаи сатрҳо ва замимаҳо. */
    get(id: UUID): Promise<DailySiteReport> {
      return http.get<DailySiteReport>(`${REPORTS}${id}/`);
    },

    /**
     * Ҳисоботи нав — ҳамеша `draft`.
     *
     * Коллексияҳо (`work_entries`, `issues`, …) метавонанд дар ҲАМОН дархост
     * фиристода шаванд; калиди набуда сатр намесозад.
     */
    create(body: DailySiteReportCreateBody): Promise<DailySiteReport> {
      return http.post<DailySiteReport>(REPORTS, body);
    },

    /**
     * Навсозии сарлавҳа ва/ё коллексияҳо.
     *
     * ДИҚҚАТ: ҳар коллексияи ДОДАШУДА пурра ИВАЗ мешавад. Калиди набуда «даст
     * нарасон» аст, калиди бо `[]` «ҳамаро тоза кун» — фарқи ин ду қасдан аст.
     */
    update(
      id: UUID,
      body: DailySiteReportUpdateBody,
      expectedVersion: number
    ): Promise<DailySiteReport> {
      return http.patch<DailySiteReport>(`${REPORTS}${id}/`, http.withVersion(body, expectedVersion));
    },

    // --- гузаришҳо ---
    submit(
      id: UUID,
      body: DailyReportTransitionBody,
      expectedVersion: number
    ): Promise<DailySiteReport> {
      return http.post<DailySiteReport>(
        `${REPORTS}${id}/submit/`,
        http.withVersion(body, expectedVersion)
      );
    },

    approve(
      id: UUID,
      body: DailyReportTransitionBody,
      expectedVersion: number
    ): Promise<DailySiteReport> {
      return http.post<DailySiteReport>(
        `${REPORTS}${id}/approve/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** Рад — сабаб ҲАТМист (санҷиш дар `services_daily`, на дар шакл). */
    reject(
      id: UUID,
      body: DailyReportTransitionBody,
      expectedVersion: number
    ): Promise<DailySiteReport> {
      return http.post<DailySiteReport>(
        `${REPORTS}${id}/reject/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** Бозкушоӣ — сабаб низ ҲАТМист. */
    reopen(
      id: UUID,
      body: DailyReportTransitionBody,
      expectedVersion: number
    ): Promise<DailySiteReport> {
      return http.post<DailySiteReport>(
        `${REPORTS}${id}/reopen/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** Нусхаи ҳисобот барои санаи нав ҳамчун `draft`. */
    duplicate(
      id: UUID,
      body: DailyReportDuplicateBody,
      expectedVersion: number
    ): Promise<DailySiteReport> {
      return http.post<DailySiteReport>(
        `${REPORTS}${id}/duplicate/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** Таърих — рӯйхати ХОМ (бе саҳифабандӣ). */
    history(id: UUID): Promise<DailyReportHistoryEntry[]> {
      return http.get<DailyReportHistoryEntry[]>(`${REPORTS}${id}/history/`);
    },

    // --- замимаҳо ---
    /** Оғози боркунӣ — `expected_version`-и ҲИСОБОТ. */
    requestAttachmentUpload(
      id: UUID,
      body: DailyReportAttachmentUploadBody,
      expectedVersion: number
    ): Promise<DailyReportAttachmentCreated> {
      return http.post<DailyReportAttachmentCreated>(
        `${REPORTS}${id}/attachments/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /**
     * Анҷоми боркунӣ.
     *
     * ДИҚҚАТ: `expectedVersion` ин ҷо версияи ЗАМИМА аст, на ҳисобот — ниг.
     * `DailyReportAttachmentCompleteSerializer`.
     */
    completeAttachment(
      id: UUID,
      body: DailyReportAttachmentCompleteBody,
      attachmentExpectedVersion: number
    ): Promise<DailyReportAttachment> {
      return http.post<DailyReportAttachment>(
        `${REPORTS}${id}/attachments-complete/`,
        http.withVersion(body, attachmentExpectedVersion)
      );
    },

    /** Бардоштани замима — боз ҳам версияи ЗАМИМА; ҷавоб ҳисоботи навшуда. */
    removeAttachment(
      id: UUID,
      body: DailyReportAttachmentRemoveBody,
      attachmentExpectedVersion: number
    ): Promise<DailySiteReport> {
      return http.post<DailySiteReport>(
        `${REPORTS}${id}/attachments-remove/`,
        http.withVersion(body, attachmentExpectedVersion)
      );
    },

    /**
     * URL-и боркашӣ.
     *
     * `POST`, на `GET`: ID-и замима дар БАДАН меравад (view онро аз
     * `request.data` мехонад) ва ҳар боркашӣ audit мешавад.
     */
    attachmentDownloadUrl(id: UUID, attachmentId: UUID): Promise<ConstructionDownloadUrl> {
      return http.post<ConstructionDownloadUrl>(`${REPORTS}${id}/attachments-download-url/`, {
        attachment: attachmentId,
      });
    },
  };
}

export type ConstructionDailyReportsApi = ReturnType<typeof createConstructionDailyReportsApi>;
