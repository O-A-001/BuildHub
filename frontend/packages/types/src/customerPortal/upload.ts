// Боркунии файл дар портали муштарӣ — `/portal/uploads/` (Phase 9.8).
//
// *** ЧАРО ИН ФАЙЛ ДАР МАВҶИ 9.7 ПАЙДО ШУД ***
// Замимаи паёми дархост (9.7) бе он умуман кор намекунад: backend акнун
// (`views_portal_request.resolve_tenant_files`) талаб мекунад, ки файл аз
// ҶОНИБИ ҲАМИН корбар ва дар категорияи `request_attachment` бор шуда бошад.
// Роҳи кормандии `/files/presign-upload/` ин ду шартро иҷро карда наметавонад.
//
// *** САРЧАШМАИ ҲАҚИҚАТ ***
// `backend/apps/portal/views_portal_upload.py` ва
// `backend/apps/portal/services_upload.py`.
//
// *** `is_private` ДАР БАДАН НЕСТ ***
// Ҳар файли портал ХУСУСӢ аст ва интихоб ба муштарӣ дода намешавад — ин
// қарори backend аст, на камбудии тип.

import type { ISODateTime, UUID } from "../index";

/**
 * Категорияи иҷозатдодашуда — `PORTAL_UPLOAD_CATEGORIES`.
 *
 * ТАРТИБ алифбоист, ҳамон тавре ки `sorted(...)`-и backend дар
 * `ChoiceField` месозад. «Пешфарзи умумӣ» вуҷуд надорад: файли бе мақсад
 * баъдан ба ҳар ҷо васл мешуд.
 */
export const PORTAL_UPLOAD_CATEGORIES = [
  "payment_proof",
  "request_attachment",
  "warranty_evidence",
] as const;

export type PortalUploadCategory = (typeof PORTAL_UPLOAD_CATEGORIES)[number];

/** Бадани `POST /portal/uploads/presign/` — `PortalUploadPresignSerializer`. */
export interface PortalUploadPresignBody {
  filename: string;
  content_type: string;
  size: number;
  category: PortalUploadCategory;
}

/**
 * Ҷои боркунӣ — `PortalUploadTargetSerializer`.
 *
 * `PUT` ба ин URL БЕ `Authorization` меравад: имзо дар худи URL аст.
 */
export interface PortalUploadTarget {
  method: string;
  url: string;
  headers?: Record<string, string>;
  expires_in?: number | null;
}

/**
 * Проексияи БЕХАТАРи файл — `PortalUploadFileSerializer`.
 *
 * `object_key`, `bucket` ва `uploaded_by` ин ҷо НЕСТАНД: муштарӣ барои кор бо
 * файл танҳо `id`-ро лозим дорад.
 */
export interface PortalUploadFile {
  id: UUID;
  category: PortalUploadCategory;
  original_filename: string;
  content_type: string;
  size: number;
  status: string;
  created_at: ISODateTime;
  completed_at: ISODateTime | null;
}

/** Ҷавоби `presign/` — `PortalUploadPresignResponseSerializer`. */
export interface PortalUploadPresignResponse {
  file: PortalUploadFile;
  upload: PortalUploadTarget;
}

/** Бадани `POST /portal/uploads/complete/` — `PortalUploadCompleteSerializer`. */
export interface PortalUploadCompleteBody {
  file_id: UUID;
  checksum?: string;
}
