// Пешрафти сохтмон дар портали муштарӣ (Phase 9.6).
//
// *** САРЧАШМАИ ҲАҚИҚАТ ***
// `backend/apps/portal/serializers_portal_progress.py` (сарҳади МУШТАРӢ),
// `backend/apps/portal/serializers_staff_progress.py` (сарҳади КОРМАНД) ва
// `backend/apps/portal/models_progress.py` (`ProgressPublicationStatus`).
// Ҳар рӯйхат ва ҳар майдон дар
// `api-client/src/customerPortal/__tests__/contract.test.ts` бо худи Python
// муқоиса мешавад.
//
// *** ЧИ ДАР САРҲАДИ МУШТАРӢ ҲЕҶ ГОҲ НЕСТ (§81) ***
// `variance`, `at_risk`, `is_stale`, `schedule_delay_days`, санаи ДАҚИҚи
// `forecast_completion`, ID ва номи гиреҳҳои WBS, `own_percent`, номи
// пудратчӣ, хароҷот, нуқсҳо ва `source_snapshot_id`. Ин рӯйхат дар худи
// `serializers_portal_progress.py` низ навишта шудааст — набудани ТИП роҳи
// тасодуфан render карданро дуюмбора мебандад.
//
// *** ЧАРО ФОИЗ `DecimalString` АСТ, НА `number` ***
// Snapshot ЯХ кардааст ва рақами он ҳамчун САТР сабт шудааст. Ҳар
// `parseFloat` дар frontend маънои яклухткунии дигар аз ҳисоби сервер дошт —
// танҳо `formatDecimal`-и `@buildhub/i18n` (BigInt) истифода мешавад.
//
// *** ПЕШГӮИ ТАНҲО МОҲ ***
// `forecast_month` шакли `YYYY-MM` дорад ва танҳо агар ширкат онро ОШКОРО
// кушода бошад (`show_forecast_month`). Санаи ДАҚИҚи анҷом ӯҳдадории
// шартномавӣ нест ва ба портал ҳеҷ гоҳ намебарояд — UI набояд онро аз моҳ
// «ҳисоб» кунад.

import type { DecimalString, ISODate, ISODateTime, UUID } from "../index";
import type { PortalBuildingRef, PortalProjectRef } from "./property";
import type { PortalLanguage } from "./common";

// =============================================================================
// Enum — `models_progress.py`
// =============================================================================

/**
 * Ҳолати нашр — `ProgressPublicationStatus`. ТАРТИБ ҳамон тартиби Python.
 *
 * Барои МУШТАРӢ танҳо `published` вуҷуд дорад: `draft` ва `unpublished` ба
 * queryset намеоянд ва `retrieve` 404 медиҳад (на 403 — ҷавоби 403 худи
 * МАВҶУДИЯТи нашрро тасдиқ мекард, §98). Тип ҳар се ҳолатро нигоҳ медорад,
 * зеро мизи кории корманд ҳамон enum-ро мебинад.
 */
export const PROGRESS_PUBLICATION_STATUSES = ["draft", "published", "unpublished"] as const;

export type PublicationStatus = (typeof PROGRESS_PUBLICATION_STATUSES)[number];

// =============================================================================
// Сарҳади МУШТАРӢ
// =============================================================================

/**
 * Марраи РАСИДА — `PortalProgressMilestoneSerializer`.
 *
 * `planned_date` ҚАСДАН НЕСТ: санаи нақшавӣ ӯҳдадории дохилист ва
 * гузаштани он ба экрани харидор даъвои шартномавӣ месохт. Ҳарду майдон
 * САТРанд ва метавонанд холӣ бошанд.
 */
export interface ProgressMilestone {
  name: string;
  actual_date: string;
}

/**
 * Акси нашр — `PortalProgressPhotoSerializer`.
 *
 * Дар ҷавоб калиди майдон `photos` аст; ном ин ҷо `ProgressMedia` мемонад,
 * зеро сарчашма ҷадвали `CustomerProgressMedia` мебошад.
 *
 * `object_key`/`bucket` ҳеҷ гоҳ намебароянд: `url` имзошуда ва КӮТОҲМУДДАТ
 * аст. Онро дар state нигоҳ надоред — пас аз мӯҳлат линк мемирад.
 */
export interface ProgressMedia {
  id: UUID;
  caption: string;
  url: string | null;
}

/**
 * Сатри лентаи «Рафти сохтмон» — `PortalProgressSerializer`.
 *
 * Backend барои РӮЙХАТ ва ТАФСИЛОТ ҲАМОН як serializer-ро истифода мебарад
 * (`PortalProgressViewSet.list`/`retrieve`), бинобар ин ин ҷо як interface
 * мавҷуд аст ва `CustomerProgressPublicationDetail` alias-и он мебошад.
 */
export interface CustomerProgressPublicationListItem {
  id: UUID;
  title: string;
  /** Матни озоди давр («Августи 2026») — на сана. */
  period_label: string;
  /** `YYYY-MM-DD` ҳамчун САТР аз snapshot-и яхкарда; метавонад холӣ бошад. */
  as_of_date: string;
  published_at: ISODateTime | null;
  project: PortalProjectRef;
  building: PortalBuildingRef;
  /** Фоизи ЛОИҲА; `null` = ширкат онро накушодааст (`show_percent`). */
  percent: DecimalString | null;
  /** Фоизи БИНО; ҳамон қоидаи `percent`. */
  building_percent: DecimalString | null;
  stage_label: string;
  summary: string;
  body: string;
  /** Забони МАТНи интихобшуда; холӣ = тарҷума нест. */
  locale: PortalLanguage | "";
  /** ТАНҲО `YYYY-MM` — ҳеҷ гоҳ санаи дақиқи анҷом. */
  forecast_month: string | null;
  milestones: ProgressMilestone[];
  photos: ProgressMedia[];
}

/**
 * Тафсилоти нашр — ҲАМОН `PortalProgressSerializer`.
 *
 * Alias аст, на interface-и дуюм: ду рӯйхати майдон рӯзе аз ҳам ҷудо
 * мешуданд ва тести қарордод инро намедид (дарси `CustomerPortalMe`).
 */
export type CustomerProgressPublicationDetail = CustomerProgressPublicationListItem;

/**
 * Филтрҳои `GET /portal/progress/`.
 *
 * ТАНҲО `project` ва `building` — `filterset_fields`-и backend ҚАСДАН
 * маҳдуд аст: ҳар майдони филтршаванда роҳи санҷиши мавҷудияти маълумот
 * мебуд.
 */
export interface CustomerProgressFilters {
  project?: UUID;
  building?: UUID;
  /** `as_of_date` ё `published_at` (бо `-` барои тартиби баръакс). */
  ordering?: string;
  page?: number;
  page_size?: number;
}

// =============================================================================
// Сарҳади КОРМАНД — `/customers/progress-publications/`
// =============================================================================

/** Матни таҳририӣ дар як забон — `ProgressTranslationSerializer.Meta.fields`. */
export interface StaffProgressTranslation {
  id: UUID;
  locale: PortalLanguage;
  summary: string;
  body: string;
  archived_at: ISODateTime | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/**
 * Акс барои КОРМАНД — `ProgressMediaSerializer.Meta.fields`.
 *
 * `is_private` ошкоро бармегардад, то экрани корманд пеш аз пахши «Нашр»
 * бубинад, ки кадом файл blocker медиҳад.
 */
export interface StaffProgressMedia {
  id: UUID;
  publication: UUID;
  file: UUID;
  file_name: string;
  file_status: string;
  is_private: boolean;
  caption: string;
  sort_order: number;
  archived_at: ISODateTime | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/** Нашр барои корманд — `ProgressPublicationSerializer.Meta.fields`. */
export interface StaffProgressPublication {
  id: UUID;
  project: UUID;
  project_name: string;
  building: UUID | null;
  building_name: string;
  title: string;
  period_label: string;
  as_of_date: ISODate;
  publication_status: PublicationStatus;
  published_at: ISODateTime | null;
  published_by: UUID | null;
  /** Snapshot-и ЯХКАРДА — сохтори он аз `build_snapshot` меояд. */
  published_snapshot: Record<string, unknown>;
  source_snapshot: UUID | null;
  show_percent: boolean;
  show_milestones: boolean;
  show_photos: boolean;
  show_forecast_month: boolean;
  translations: StaffProgressTranslation[];
  media: StaffProgressMedia[];
  archived_at: ISODateTime | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/**
 * Бадани `POST /customers/progress-publications/` —
 * `ProgressPublicationCreateSerializer`.
 *
 * `publication_status` ин ҷо НЕСТ: нашр амали ошкори ҷудогона
 * (`POST …/publish/`) аст ва бе blocker-ҳо намегузарад.
 */
export interface StaffProgressPublicationCreateBody {
  project: UUID;
  building?: UUID | null;
  title: string;
  period_label?: string;
  as_of_date: ISODate;
  show_percent?: boolean;
  show_milestones?: boolean;
  show_photos?: boolean;
  show_forecast_month?: boolean;
}

/** Бадани `PATCH …/{id}/` — `ProgressPublicationUpdateSerializer.Meta.fields`. */
export interface StaffProgressPublicationUpdateBody {
  title?: string;
  period_label?: string;
  as_of_date?: ISODate;
  show_percent?: boolean;
  show_milestones?: boolean;
  show_photos?: boolean;
  show_forecast_month?: boolean;
}

/** Бадани `POST …/translations/` — `ProgressTranslationWriteSerializer`. */
export interface StaffProgressTranslationBody {
  locale: PortalLanguage;
  summary?: string;
  body?: string;
}

/** Бадани `POST …/media/` — `ProgressMediaCreateSerializer`. */
export interface StaffProgressMediaCreateBody {
  /** `FileObject`-и ҳамин tenant, ки аз аввал ОММАВӢ бор шудааст. */
  file: UUID;
  caption?: string;
  sort_order?: number;
}

/**
 * Бадани `POST …/unpublish/` — `ProgressUnpublishSerializer` БЕ
 * `expected_version` (онро `http.withVersion` мегузорад).
 *
 * `publish` бадани худ надорад: `ProgressPublishSerializer` ғайр аз
 * `expected_version` чизе намегирад.
 */
export interface StaffProgressUnpublishBody {
  reason?: string;
}

/**
 * Ҷавоби `GET …/blockers/` — `ProgressBlockersSerializer`.
 *
 * ҲАМОН функсияе, ки `publish` месанҷад. Ҳисоби дуюм дар frontend сохта
 * НАМЕШАВАД: вагарна экран «ҳама чиз тайёр» нишон медод ва сервер нашрро рад
 * мекард.
 */
export interface StaffProgressBlockers {
  missing: string[];
  can_publish: boolean;
}

/** Филтрҳои `GET /customers/progress-publications/`. */
export interface StaffProgressPublicationFilters {
  publication_status?: PublicationStatus;
  project?: UUID;
  building?: UUID;
  search?: string;
  ordering?: string;
  page?: number;
  page_size?: number;
}
