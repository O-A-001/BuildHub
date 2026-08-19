// API-и қабули мол (Phase 6.6 — GRN): қабул, санҷиш, баргардонӣ ба
// таъминкунанда.
//
// Ҳуҷҷатҳо пас аз сохтан танҳо бо АМАЛҲО тағйир меёбанд — PATCH нест.

import type { Paginated, UUID } from "@buildhub/types";
import type {
  GoodsReceipt,
  GoodsReceiptCreateBody,
  GoodsReceiptFilters,
  GoodsReceiptInspectBody,
  GoodsReceiptReceiveBody,
  GoodsReceiptReverseBody,
  ReceivingInspection,
  ReceivingInspectionFilters,
  SupplierReturn,
  SupplierReturnCreateBody,
  SupplierReturnFilters,
} from "@buildhub/types/src/warehouse";
import { WAREHOUSE_ROOT, type WarehouseHttp } from "./http";

const RECEIPTS = `${WAREHOUSE_ROOT}goods-receipts/`;
const INSPECTIONS = `${WAREHOUSE_ROOT}receiving-inspections/`;
const RETURNS = `${WAREHOUSE_ROOT}supplier-returns/`;

// =============================================================================
// Замимаҳои акси қабул
// =============================================================================
//
// *** ЧАРО ТИПҲО ИН ҶО ЭЪЛОН МЕШАВАНД, НА ДАР `@buildhub/types` ***
//
// Ҷои «дурусти» ин типҳо `packages/types/src/warehouse` аст ва рӯзе онҳо бояд
// ҳамон ҷо кӯчанд. Вале ҳамон пакет ба ин мавҷ тааллуқ надорад ва ду агенти
// дигар айни замон дар он кор мекунанд — сатри иловашуда дар он ҷо конфликти
// хомӯш медод. Эълони маҳаллӣ ҳақиқати ДУЮМ намесозад: он айнан
// `GoodsReceiptAttachmentSerializer`-ро такрор мекунад ва рӯзи кӯчидан бо як
// `import` иваз мешавад.

/** Навъи замима — ҳамон `GoodsReceiptAttachment.Kind`-и backend. */
export type GoodsReceiptAttachmentKind = "goods" | "damage" | "document" | "seal" | "other";

/**
 * Сатри замимаи қабул.
 *
 * `file`-и хом ҚАСДАН нест: `GoodsReceiptAttachmentSerializer` id-и файлро
 * намедиҳад, то боркашӣ аз дарвозаи умумии `/files/` нагузарад ва audit «акси
 * GRN гирифта шуд» бимонад, на «файл гирифта шуд».
 */
export interface GoodsReceiptAttachment {
  id: UUID;
  receipt: UUID;
  line: UUID | null;
  attachment_kind: string;
  caption: string;
  captured_at: string | null;
  file_name: string;
  /** `pending` = байтҳо ҳанӯз нарасидаанд; `ready` = қадами `complete` шуд. */
  file_status: string;
  content_type: string;
  size: number;
  created_at: string;
  updated_at: string;
  row_version: number;
}

/** Бадани қадами 1 — ҳамон майдонҳои `GoodsReceiptAttachmentUploadSerializer`. */
export interface GoodsReceiptAttachmentUploadBody {
  filename: string;
  content_type: string;
  size: number;
  attachment_kind?: GoodsReceiptAttachmentKind;
  line?: UUID | null;
  caption?: string;
}

/**
 * Ҷавоби қадами 1.
 *
 * `upload` дар backend `DictField`-и БЕ схема аст, бинобар ин ин ҷо он
 * `unknown` мемонад ва даъваткунанда онро бо `readFieldPresignedUpload`
 * месанҷад. Эълони `{url: string}`-и «боварибахш» дурӯғ мебуд ва
 * `fetch(undefined)`-и норавшан медод — ҳамон дарси `quality/upload.ts`.
 */
export interface GoodsReceiptAttachmentUploadResponse {
  attachment: GoodsReceiptAttachment;
  upload: unknown;
}

/** Ҷавоби `download-url` — URL-и имзошудаи КӮТОҲУМР. */
export interface GoodsReceiptAttachmentDownloadUrl {
  url: string;
  expires_in: number;
}

export function createGoodsReceiptsApi(http: WarehouseHttp) {
  return {
    list(params?: GoodsReceiptFilters): Promise<Paginated<GoodsReceipt>> {
      return http.getList<GoodsReceipt>(RECEIPTS, { ...params });
    },

    get(id: UUID): Promise<GoodsReceipt> {
      return http.get<GoodsReceipt>(`${RECEIPTS}${id}/`);
    },

    /** GRN-и draft бо сатрҳо; over-receipt дар service 422 мешавад. */
    create(body: GoodsReceiptCreateBody, idempotencyKey?: string): Promise<GoodsReceipt> {
      return http.post<GoodsReceipt>(RECEIPTS, body, idempotencyKey);
    },

    /** Қабули воқеӣ; `require_inspection` постро то санҷиш мебандад. */
    receive(id: UUID, body: GoodsReceiptReceiveBody, expectedVersion: number): Promise<GoodsReceipt> {
      return http.post<GoodsReceipt>(
        `${RECEIPTS}${id}/receive/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** Санҷиши қабул — ҷавоб ҲУҶҶАТИ САНҶИШ аст, на GRN. */
    inspect(
      id: UUID,
      body: GoodsReceiptInspectBody,
      expectedVersion: number
    ): Promise<ReceivingInspection> {
      return http.post<ReceivingInspection>(
        `${RECEIPTS}${id}/inspect/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /**
     * Пост — мавод ба захираи дастрас медарояд ВА хароҷоти лоиҳа месозад
     * (`accrue_from_goods_receipt`). Маҳз аз ин сабаб калид ин ҷо аз ҳама
     * муҳимтар аст: такрори бе калид ду ҳуҷҷати молиявиро таҳдид мекард.
     */
    post(id: UUID, expectedVersion: number, idempotencyKey?: string): Promise<GoodsReceipt> {
      return http.post<GoodsReceipt>(
        `${RECEIPTS}${id}/post/`,
        http.withVersion({}, expectedVersion),
        idempotencyKey
      );
    },

    /** Reversal — сабаб ҳатмист (иҷозати `warehouse.adjust`). */
    reverse(
      id: UUID,
      body: GoodsReceiptReverseBody,
      expectedVersion: number,
      idempotencyKey?: string
    ): Promise<GoodsReceipt> {
      return http.post<GoodsReceipt>(
        `${RECEIPTS}${id}/reverse/`,
        http.withVersion(body, expectedVersion),
        idempotencyKey
      );
    },

    // --- замимаҳои акс ------------------------------------------------------
    //
    // Ҷараёни СЕҚАДАМА, ҳамон қарордоди `construction`:
    //   1. `requestAttachmentUpload` -> сатри замима + URL-и имзошуда;
    //   2. `PUT`-и МУСТАҚИМ ба анбор (аз ин пакет НАМЕГУЗАРАД — байт ҳеҷ гоҳ
    //      сарлавҳаи `Authorization`-и моро намебинад);
    //   3. `completeAttachment` -> файл `ready` мешавад.
    // Агар қадами 2 афтад, қадами 3 иҷро НАМЕШАВАД ва сатр дар `pending`
    // мемонад — сервер онро худаш тоза мекунад (`cleanup_pending_uploads`).

    /** Қадами 1 — сатри замима месозад ва URL-и имзошударо медиҳад. */
    requestAttachmentUpload(
      id: UUID,
      body: GoodsReceiptAttachmentUploadBody,
      idempotencyKey?: string
    ): Promise<GoodsReceiptAttachmentUploadResponse> {
      return http.post<GoodsReceiptAttachmentUploadResponse>(
        `${RECEIPTS}${id}/attachments/`,
        body,
        idempotencyKey
      );
    },

    /**
     * Қадами 3 — тасдиқи анҷоми боркунӣ.
     *
     * *** ЧАРО ВЕРСИЯИ ХУДИ ЗАМИМА, НА ҲУҶҶАТ ***
     * `GoodsReceiptAttachmentCompleteSerializer` аз `MovementActionSerializer`
     * мерос мегирад ва `expected_version` мехоҳад. Он версия аз ҷавоби қадами
     * 1 (`attachment.row_version`) меояд. Додани `row_version`-и ХУДИ GRN ин
     * ҷо ҳамеша 409 медод: ду объекти ҷудо ду ҳисобкунаки ҷудо доранд.
     */
    completeAttachment(
      id: UUID,
      attachmentId: UUID,
      expectedVersion: number,
      checksum?: string,
      idempotencyKey?: string
    ): Promise<GoodsReceiptAttachment> {
      return http.post<GoodsReceiptAttachment>(
        `${RECEIPTS}${id}/attachments/${attachmentId}/complete/`,
        http.withVersion(checksum === undefined ? {} : { checksum }, expectedVersion),
        idempotencyKey
      );
    },

    /**
     * URL-и кӯтоҳумри боркашӣ.
     *
     * `POST`, на `GET` — ҳар боркашӣ дар backend audit мешавад ва `GET`-и
     * кэшшаванда он сабтро гум мекард.
     */
    attachmentDownloadUrl(
      id: UUID,
      attachmentId: UUID
    ): Promise<GoodsReceiptAttachmentDownloadUrl> {
      return http.post<GoodsReceiptAttachmentDownloadUrl>(
        `${RECEIPTS}${id}/attachments/${attachmentId}/download-url/`,
        {}
      );
    },
  };
}

export function createReceivingInspectionsApi(http: WarehouseHttp) {
  return {
    /** Танҳо хониш: санҷишро амали `inspect`-и GRN месозад. */
    list(params?: ReceivingInspectionFilters): Promise<Paginated<ReceivingInspection>> {
      return http.getList<ReceivingInspection>(INSPECTIONS, { ...params });
    },
    get(id: UUID): Promise<ReceivingInspection> {
      return http.get<ReceivingInspection>(`${INSPECTIONS}${id}/`);
    },
  };
}

export function createSupplierReturnsApi(http: WarehouseHttp) {
  return {
    list(params?: SupplierReturnFilters): Promise<Paginated<SupplierReturn>> {
      return http.getList<SupplierReturn>(RETURNS, { ...params });
    },
    get(id: UUID): Promise<SupplierReturn> {
      return http.get<SupplierReturn>(`${RETURNS}${id}/`);
    },
    create(body: SupplierReturnCreateBody, idempotencyKey?: string): Promise<SupplierReturn> {
      return http.post<SupplierReturn>(RETURNS, body, idempotencyKey);
    },
    /** Тасдиқ — қарори роҳбар (`warehouse.manage`). */
    approve(id: UUID, expectedVersion: number): Promise<SupplierReturn> {
      return http.post<SupplierReturn>(
        `${RETURNS}${id}/approve/`,
        http.withVersion({}, expectedVersion)
      );
    },
    /** Фиристодан — мол аз анбор МЕБАРОЯД (`warehouse.issue`). */
    dispatch(id: UUID, expectedVersion: number, idempotencyKey?: string): Promise<SupplierReturn> {
      return http.post<SupplierReturn>(
        `${RETURNS}${id}/dispatch/`,
        http.withVersion({}, expectedVersion),
        idempotencyKey
      );
    },
  };
}

export type GoodsReceiptsApi = ReturnType<typeof createGoodsReceiptsApi>;
export type ReceivingInspectionsApi = ReturnType<typeof createReceivingInspectionsApi>;
export type SupplierReturnsApi = ReturnType<typeof createSupplierReturnsApi>;
