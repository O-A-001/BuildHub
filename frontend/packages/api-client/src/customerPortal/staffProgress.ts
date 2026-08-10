// Мизи кории КОРМАНД: нашри пешрафт — `/customers/progress-publications/`
// (Phase 9.6).
//
// *** ҲАР MUTATION ВЕРСИЯ МЕБАРАД ***
// `CustomerProgressPublicationViewSet` бо `InventoryViewSetMixin` кор мекунад:
// ҳар `PATCH`/`DELETE`/action-и тағйирдиҳанда `expected_version`-ро аз БАДАН
// мехонад. Аз ин рӯ `expectedVersion` дар имзо ҲАТМист (на ихтиёрӣ) — ҳамон
// қоидаи `staffBilling.ts`.
//
// *** ЧАРО `translations`/`media` ДУ ФУНКСИЯ ДОРАНД ***
// Дар backend ҳар яке ЯК action бо ду метод аст (`GET`+`POST`). Дар мизоҷ
// ҷудо мешаванд, зеро ҷавоби онҳо ду типи гуногун дорад ва як функсияи
// «ду маъно» имзои беҳуда мегирифт.
//
// *** `blockers` ҲИСОБИ ДУЮМ НЕСТ ***
// Он ҲАМОН функсияеро даъват мекунад, ки `publish` месанҷад. Frontend ҳеҷ
// гоҳ рӯйхати blocker-ро худаш намесозад — вагарна экран «ҳама чиз тайёр»
// нишон медод ва сервер нашрро рад мекард.

import type {
  Paginated,
  StaffProgressBlockers,
  StaffProgressMedia,
  StaffProgressMediaCreateBody,
  StaffProgressPublication,
  StaffProgressPublicationCreateBody,
  StaffProgressPublicationFilters,
  StaffProgressPublicationUpdateBody,
  StaffProgressTranslation,
  StaffProgressTranslationBody,
  StaffProgressUnpublishBody,
  UUID,
} from "@buildhub/types";
import { STAFF_ROOT, type CustomerPortalHttp } from "./http";

const PUBLICATIONS = `${STAFF_ROOT}progress-publications/`;

function publicationPath(publicationId: UUID): string {
  return `${PUBLICATIONS}${publicationId}/`;
}

export function createStaffProgressPublicationsApi(http: CustomerPortalHttp) {
  return {
    list(
      params?: StaffProgressPublicationFilters
    ): Promise<Paginated<StaffProgressPublication>> {
      return http.getList<StaffProgressPublication>(PUBLICATIONS, { ...params });
    },

    get(publicationId: UUID): Promise<StaffProgressPublication> {
      return http.get<StaffProgressPublication>(publicationPath(publicationId));
    },

    /** Нашр ҳамеша дар ҳолати `draft` сохта мешавад — версия намебарад. */
    create(body: StaffProgressPublicationCreateBody): Promise<StaffProgressPublication> {
      return http.post<StaffProgressPublication>(PUBLICATIONS, body);
    },

    update(
      publicationId: UUID,
      body: StaffProgressPublicationUpdateBody,
      expectedVersion: number
    ): Promise<StaffProgressPublication> {
      return http.patch<StaffProgressPublication>(
        publicationPath(publicationId),
        http.withVersion(body, expectedVersion)
      );
    },

    /** Soft-delete бо версия дар БАДАН (`?expected_version=` кор намекунад). */
    remove(publicationId: UUID, expectedVersion: number): Promise<void> {
      return http.del(publicationPath(publicationId), http.withVersion({}, expectedVersion));
    },

    /** `GET …/translations/` — матн дар ҳамаи забонҳо. */
    translations(publicationId: UUID): Promise<StaffProgressTranslation[]> {
      return http.get<StaffProgressTranslation[]>(`${publicationPath(publicationId)}translations/`);
    },

    /**
     * `POST …/translations/` — матни ЯК забон (upsert).
     *
     * Версия намебарад: `ProgressTranslationWriteSerializer` онро эълон
     * накардааст ва сервис худаш сатри тарҷумаро месозад ё нав мекунад.
     */
    setTranslation(
      publicationId: UUID,
      body: StaffProgressTranslationBody
    ): Promise<StaffProgressTranslation> {
      return http.post<StaffProgressTranslation>(
        `${publicationPath(publicationId)}translations/`,
        body
      );
    },

    /** `GET …/media/` — аксҳои нашр бо `is_private` (барои blocker). */
    media(publicationId: UUID): Promise<StaffProgressMedia[]> {
      return http.get<StaffProgressMedia[]>(`${publicationPath(publicationId)}media/`);
    },

    /** `POST …/media/` — танҳо файли аз аввал ОММАВӢ қабул мешавад. */
    addMedia(
      publicationId: UUID,
      body: StaffProgressMediaCreateBody
    ): Promise<StaffProgressMedia> {
      return http.post<StaffProgressMedia>(`${publicationPath(publicationId)}media/`, body);
    },

    /**
     * `DELETE …/media/{mediaId}/` — soft-delete-и худи акс.
     *
     * Версияи НАШР ин ҷо намеравад: backend сатри медиаро мустақим нест
     * мекунад ва `expected_version` намехонад.
     */
    removeMedia(publicationId: UUID, mediaId: UUID): Promise<void> {
      return http.del(`${publicationPath(publicationId)}media/${mediaId}/`);
    },

    /** `GET …/blockers/` — ҳамон рӯйхате, ки `publish` месанҷад. */
    blockers(publicationId: UUID): Promise<StaffProgressBlockers> {
      return http.get<StaffProgressBlockers>(`${publicationPath(publicationId)}blockers/`);
    },

    /**
     * `POST …/publish/` — бадани ХУДӢ надорад.
     * `ProgressPublishSerializer` ғайр аз `expected_version` чизе намегирад.
     */
    publish(publicationId: UUID, expectedVersion: number): Promise<StaffProgressPublication> {
      return http.post<StaffProgressPublication>(
        `${publicationPath(publicationId)}publish/`,
        http.withVersion({}, expectedVersion)
      );
    },

    /** `POST …/unpublish/` — нашрро мебандад; `reason` ихтиёрист. */
    unpublish(
      publicationId: UUID,
      body: StaffProgressUnpublishBody,
      expectedVersion: number
    ): Promise<StaffProgressPublication> {
      return http.post<StaffProgressPublication>(
        `${publicationPath(publicationId)}unpublish/`,
        http.withVersion(body, expectedVersion)
      );
    },
  };
}

export type StaffProgressPublicationsApi = ReturnType<typeof createStaffProgressPublicationsApi>;
