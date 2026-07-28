// Типҳои контактҳои CRM — `GET/POST /crm/contacts/` ва зерамалҳои он.
//
// Сарчашма: `backend/apps/crm/serializers_contacts.py`,
// `filters_contacts.py`, `views_contacts.py`. Ҳар тип аз serializer-и ВОҚЕӢ
// гирифта шудааст ва ҳеҷ майдони «шояд лозим шавад» надорад.
//
// *** ДУ ЧИЗИ ҲАЛКУНАНДА, ки ҳангоми истифода бояд донед ***
//
// 1. МАЪЛУМОТИ ҲАССОС НИҚОБ КАРДА МЕШАВАД. Чор майдон ҳассосанд:
//    `primary_phone`, `email`, `document_reference`, `notes`. Дар РӮЙХАТ онҳо
//    ҲАМЕША ниқобшудаанд (ҳатто барои соҳиби иҷозат), ва `document_reference`
//    бо `notes` умуман барнамегарданд — барои ҳамин `ContactListItem` ин ду
//    майдонро НАДОРАД. Дар DETAIL онҳо танҳо бо иҷозати
//    `crm_contact.view_sensitive` пурра меоянд; вагарна ҳамон шакли ниқобшуда
//    («+992•••••6161»). Худи сервер дар `sensitive_masked` мегӯяд, ки корбар
//    маълумоти пурраро мебинад ё не — UI ҳеҷ гоҳ иҷозатро худаш ҳисоб намекунад
//    ва «нусхабардорӣ»-ро дар ҳолати ниқобшуда пешниҳод намекунад.
//
// 2. `contact_type`, `preferred_language`, `gender` КОД мемонанд (`string`), на
//    union: рӯйхати қиматҳо аз `/crm/meta/enums/` меояд (`ContactType`,
//    `PreferredLanguage`, `Gender`). Union-и сахткодшуда ҳангоми илова шудани
//    қимати нав дар backend хомӯшона дурӯғ мешуд.
//
// DELETE вуҷуд НАДОРАД: контакт бойгонӣ мешавад (`archive`/`restore`), зеро ба
// он lead, deal, банд ва журнали аудит истинод мекунанд.

import type { CrmListParams, ISODate, ISODateTime, UUID, WithExpectedVersion } from "./common";

// --- Хониш -------------------------------------------------------------------

/**
 * Сатри ҷадвали контактҳо — `ContactListSerializer`.
 *
 * `assigned_to_name` майдони НАМОИШИСТ ва аллакай дар ҳамин ҷавоб меояд:
 * барои номи масъул дархости иловагӣ фиристодан лозим НЕСТ. `assigned_to` дар
 * паҳлӯяш мемонад, то UI истиноди воқеӣ сохта тавонад.
 */
export interface ContactListItem {
  id: UUID;
  /** Қимат аз enum-и `ContactType` (`person` | `company` ва ғ.). */
  contact_type: string;
  /** Дар модел нигоҳ дошта мешавад — ҳамеша пур аст. */
  display_name: string;
  first_name: string;
  last_name: string;
  organization_name: string;
  /** ҲАМЕША ниқобшуда дар рӯйхат — ниг. шарҳи модул. */
  primary_phone: string;
  /** ҲАМЕША ниқобшуда дар рӯйхат. */
  email: string;
  /** Қимат аз enum-и `PreferredLanguage`. */
  preferred_language: string;
  country: string;
  region: string;
  city: string;
  assigned_to: UUID | null;
  /** Номи тайёри масъул; сатри холӣ, агар таъин нашуда бошад. */
  assigned_to_name: string;
  is_vip: boolean;
  is_blacklisted: boolean;
  is_active: boolean;
  /** `null` = дар бойгонӣ нест. */
  archived_at: ISODateTime | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/**
 * Контакти пурра — `ContactDetailSerializer`.
 *
 * `sensitive_masked` ЯГОНА манбаи ҳақиқат барои саволи «оё майдонҳои ҳассос
 * пинҳонанд?». Ҳисоб кардани он аз рӯи иҷозати клиент МАМНӮЪ аст: сервер
 * қоидаи худро дорад ва он метавонад аз нусхаи клиент фарқ кунад.
 */
export interface ContactDetail {
  id: UUID;
  contact_type: string;
  first_name: string;
  last_name: string;
  middle_name: string;
  display_name: string;
  organization_name: string;
  tax_id: string;
  registration_number: string;
  /** Ниқобшуда, агар `sensitive_masked === true`. */
  primary_phone: string;
  secondary_phone: string;
  /** Ниқобшуда, агар `sensitive_masked === true`. */
  email: string;
  preferred_language: string;
  country: string;
  region: string;
  city: string;
  district: string;
  address: string;
  birth_date: ISODate | null;
  /** Қимат аз enum-и `Gender`. */
  gender: string;
  /** Ниқобшуда, агар `sensitive_masked === true`. */
  document_reference: string;
  /** Дар ҳолати ниқоб танҳо «•••» меояд — мазмун ошкор намешавад. */
  notes: string;
  marketing_consent: boolean;
  personal_data_consent: boolean;
  consent_source: string;
  consent_at: ISODateTime | null;
  is_vip: boolean;
  is_blacklisted: boolean;
  blacklist_reason: string;
  assigned_to: UUID | null;
  created_by: UUID | null;
  updated_by: UUID | null;
  is_active: boolean;
  archived_at: ISODateTime | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
  /** `true` = майдонҳои ҳассос ниқобшудаанд ва нусхабардорӣ маъно надорад. */
  sensitive_masked: boolean;
}

// --- Навиштан ----------------------------------------------------------------

/**
 * Бадани `POST`/`PATCH` — `ContactWriteSerializer`.
 *
 * ҲАМАИ майдонҳо ихтиёрӣанд, зеро serializer ҳамаашонро `required=False`
 * мегузорад ва қоидаҳои воқеӣ дар `validate()` санҷида мешаванд:
 *   * `contact_type === "company"` -> `organization_name` ҳатмист;
 *   * `contact_type === "person"` -> `first_name` Ё `last_name` ҳатмист.
 * Ин қоидаҳо дар frontend ТАКРОР намешаванд ҳамчун манбаи ҳақиқат — форма
 * онҳоро танҳо барои огоҳии фаврӣ санҷида метавонад, вале қарори ниҳоӣ аз они
 * сервер аст.
 *
 * `display_name` холӣ монад — сервер онро худаш месозад (`build_display_name`).
 * Телефон ва email низ дар сервер НОРМАЛИЗАТСИЯ мешаванд; шакли ниҳоӣ дар
 * ҷавоб бармегардад ва форма бояд маҳз онро нишон диҳад, на матни воридкардаи
 * корбарро.
 *
 * `force` = «медонам, ки дубликат аст, ба ҳар ҳол созед». Он иҷозати
 * `crm_contact.merge`-ро талаб мекунад (ниг. `CONTACT_FORCE_PERMISSION`).
 */
export interface ContactWriteBody {
  contact_type?: string;
  first_name?: string;
  last_name?: string;
  middle_name?: string;
  display_name?: string;
  organization_name?: string;
  tax_id?: string;
  registration_number?: string;
  primary_phone?: string;
  secondary_phone?: string;
  email?: string;
  preferred_language?: string;
  country?: string;
  region?: string;
  city?: string;
  district?: string;
  address?: string;
  birth_date?: ISODate | null;
  gender?: string;
  document_reference?: string;
  notes?: string;
  marketing_consent?: boolean;
  personal_data_consent?: boolean;
  consent_source?: string;
  consent_at?: ISODateTime | null;
  is_vip?: boolean;
  is_blacklisted?: boolean;
  blacklist_reason?: string;
  assigned_to?: UUID | null;
  is_active?: boolean;
  /** Сохтани дубликатро ошкоро иҷозат медиҳад. */
  force?: boolean;
}

/** Бадани `POST .../archive/` — сабаб тавсия мешавад, version ҳатмист. */
export type ContactArchiveBody = WithExpectedVersion & { reason?: string };

/** Бадани `POST .../restore/`. */
export type ContactRestoreBody = WithExpectedVersion & { reason?: string };

// --- Муттаҳидсозӣ -------------------------------------------------------------

/** Тарафи ғолиб барои як майдон ҳангоми муттаҳидсозӣ. */
export type ContactMergeSide = "target" | "source";

/**
 * Майдонҳое, ки ҳангоми муттаҳидсозӣ интихоб карда мешаванд.
 *
 * Рӯйхат айнан `services_contacts.MERGEABLE_FIELDS` аст. Сервер калиди
 * бегонаро бо 400 рад мекунад, бинобар ин ин массив ҳам барои сохтани UI ва
 * ҳам барои санҷиши тип истифода мешавад.
 */
export const CONTACT_MERGEABLE_FIELDS = [
  "contact_type",
  "first_name",
  "last_name",
  "middle_name",
  "organization_name",
  "tax_id",
  "registration_number",
  "primary_phone",
  "secondary_phone",
  "email",
  "preferred_language",
  "country",
  "region",
  "city",
  "district",
  "address",
  "birth_date",
  "gender",
  "document_reference",
  "notes",
  "marketing_consent",
  "personal_data_consent",
  "consent_source",
  "consent_at",
  "is_vip",
  "is_blacklisted",
  "blacklist_reason",
  "assigned_to",
] as const;

/** Як майдони муттаҳидшаванда. */
export type ContactMergeableField = (typeof CONTACT_MERGEABLE_FIELDS)[number];

/**
 * Бадани `POST .../merge/`.
 *
 * ҲАРДУ version ҳатмист: амал ду сатрро тағйир медиҳад ва клиент бояд тасдиқ
 * кунад, ки ҳардуяшро дар ҳолати ҷорӣ дидааст. `reason` низ ҲАТМИСТ — амал
 * барои корбар бебозгашт аст ва журнал бояд «чаро»-ро дошта бошад.
 *
 * `field_choices`-и надодашуда маънои «ҳама аз ҳадаф» дорад.
 */
export interface ContactMergeBody extends WithExpectedVersion {
  /** Контакте, ки ба ҳадаф ҳамроҳ мешавад ва баъд бойгонӣ мегардад. */
  source_id: UUID;
  /** `row_version`-и контакти МАНБАЪ. */
  expected_source_version: number;
  field_choices?: Partial<Record<ContactMergeableField, ContactMergeSide>>;
  reason: string;
}

// --- Дубликатҳо ---------------------------------------------------------------

/**
 * Як номзади дубликат аз `details`-и хатои 409 `duplicate_contact`.
 *
 * `matched_on` мегӯяд, ки маҳз КАДОМ майдон мувофиқ омад (`phone`, `email`) —
 * бе он оператор намедонад, ки чиро тағйир диҳад.
 */
export interface ContactDuplicateCandidate {
  id: UUID;
  display_name: string;
  matched_on: string[];
}

/**
 * `details`-и хатои `duplicate_contact` (`services_contacts.assert_no_duplicate`).
 *
 * Ҳамин шакл дар хатои 403-и «иҷозат барои `force` нест» низ такрор мешавад.
 */
export interface ContactDuplicateDetails {
  reason: string;
  duplicate_ids: UUID[];
  duplicates: ContactDuplicateCandidate[];
  /** Коди иҷозате, ки барои `force` лозим аст. */
  force_permission: string;
}

/**
 * Иҷозате, ки сохтани дубликати ошкорро мекушояд.
 *
 * Қимат аз `services_contacts.FORCE_DUPLICATE_PERMISSION` аст ва дар худи
 * хато низ меояд — UI аввал қимати серверро мегирад ва танҳо баъд ба ҳамин
 * константа бармегардад.
 */
export const CONTACT_FORCE_PERMISSION = "crm_contact.merge";

/** Иҷозате, ки маълумоти ҳассосро дар DETAIL мекушояд. */
export const CONTACT_VIEW_SENSITIVE_PERMISSION = "crm_contact.view_sensitive";

// --- Филтрҳо -----------------------------------------------------------------

/**
 * Параметрҳои `GET /crm/contacts/` — `ContactFilter` + `include_archived`.
 *
 * ДИҚҚАТ: ин `type` аст, на `interface` (ниг. `CrmPaginationParams`) — вагарна
 * `buildQuery` бо TS2345 компил намешавад.
 *
 * `search` як ибора барои ном, телефон ВА email аст: сервер рақамро то
 * рақамҳои холис мебурад, бинобар ин «+992 44 600» ҳам кор мекунад.
 *
 * `include_archived` дар `openapi.yaml` НЕСТ, зеро view онро мустақиман аз
 * `query_params` мехонад (`views_contacts.get_queryset`). Қиматҳои қабулшаванда:
 * `"1"`, `"true"`, `"yes"`.
 */
export type ContactFilters = CrmListParams & {
  contact_type?: string;
  assigned_to?: UUID;
  city?: string;
  preferred_language?: string;
  is_vip?: boolean;
  is_blacklisted?: boolean;
  is_active?: boolean;
  created_after?: ISODateTime;
  created_before?: ISODateTime;
  /** Бойгониро низ ба рӯйхат меорад. */
  include_archived?: boolean;
};

/** Параметрҳои `GET /crm/contacts/{id}/duplicates/` — ҳамон филтри рӯйхат. */
export type ContactDuplicateFilters = ContactFilters;

/**
 * Майдонҳои `ordering`-и иҷозатдодашуда (`CRMContactViewSet.ordering_fields`).
 *
 * Майдони берун аз ин рӯйхат аз ҷониби DRF хомӯшона НОДИДА гирифта мешавад —
 * яъне корбар «сортировкаи корнакарда» медид. Барои ҳамин UI танҳо ҳаминҳоро
 * ҳамчун сутуни сортировкашаванда нишон медиҳад.
 */
export const CONTACT_ORDERING_FIELDS = ["display_name", "created_at", "updated_at", "city"] as const;

/** Як майдони сортировкаи контакт. */
export type ContactOrderingField = (typeof CONTACT_ORDERING_FIELDS)[number];
