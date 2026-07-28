// Луғатҳои CRM ва дастаи фурӯш.
//
// Панҷ луғат: `/crm/lead-sources/`, `/crm/lost-reasons/`, `/crm/activity-types/`,
// `/crm/deal-stages/`, `/crm/sales-teams/`.
//
// ЧИЗИ АСОСӢ, ки бояд донед: чор луғати аввал COMPANY-NULLABLE мебошанд.
// `company === null` маънои сатри ГЛОБАЛӢ дорад — онро ҳамаи ширкатҳо мебинанд,
// вале танҳо платформа тағйир дода метавонад. Backend ин фарқро ошкоро дар
// майдони ҳисобшавандаи `is_global` мефиристад, маҳз барои он ки UI
// `company === null`-ро худаш ҳисоб накунад. ТУГМАИ ТАҲРИР бояд аз рӯи
// `is_global === false` нишон дода шавад.
//
// `SalesTeam` истисно аст: он `TenantOwnedModel` мебошад, ҳамеша ба як ширкат
// тааллуқ дорад ва сатри глобалӣ надорад — бинобар ин на `is_global` дорад ва
// на филтри `scope`.
//
// DELETE вуҷуд НАДОРАД (405): сатр бо `is_active=false` хомӯш мешавад, зеро ба
// он lead ва deal-ҳои кӯҳна истинод мекунанд.
//
// Ин луғатҳо `row_version` НАДОРАНД — `expected_version` дар навиштани онҳо
// талаб карда намешавад.

import type { CrmListParams, ISODateTime, UUID } from "./common";

// --- Асос --------------------------------------------------------------------
/** Майдонҳои муштараки ҳар чор луғати company-nullable (`_DictionaryModel`). */
export interface CrmDictionaryBase {
  id: UUID;
  /** `null` -> сатри глобалӣ, танҳо хондашаванда. */
  company: UUID | null;
  /** Ҳосили `company === null`; манбаи ягонаи қарори «таҳрир мумкин аст?». */
  is_global: boolean;
  /** Калиди мошинӣ — байни ширкатҳо муқоисашаванда. */
  code: string;
  /** Матни намоиши ширкат. */
  name: string;
  description: string;
  is_active: boolean;
  sort_order: number;
  created_at: ISODateTime;
  updated_at: ISODateTime;
}

// --- LeadSource --------------------------------------------------------------
/** Манбаи lead — `GET /crm/lead-sources/`. */
export interface LeadSource extends CrmDictionaryBase {
  /**
   * Гурӯҳи манбаъ — қимат аз enum-и `LeadSourceType` (`/crm/meta/enums/`).
   *
   * `code` номи мушаххаси сатри ширкат аст («instagram_kampaniya_2»), ва
   * `source_type` гурӯҳи таҳлилии он («social_media») — ҳисоботи манбаъҳо маҳз
   * аз рӯи гурӯҳ ҷамъ мешавад.
   */
  source_type: string;
}

// --- LostReason --------------------------------------------------------------
/** Сабаби гум шудани lead ё deal — `GET /crm/lost-reasons/`. */
export type LostReason = CrmDictionaryBase;

// --- ActivityType ------------------------------------------------------------
/**
 * Навъи фаъолият — `GET /crm/activity-types/`.
 *
 * `code` дар backend рӯйхати МАҲДУД дорад (`ActivityType.Code`: `call`, `email`,
 * `meeting`, `showing`, `task`, `message`, `note`, `follow_up`, `other`), вале
 * он ба `/crm/meta/enums/` дохил нашудааст. Барои ҳамин ин ҷо `string` мемонад
 * (аз `CrmDictionaryBase`) — рӯйхати воқеӣ аз худи `GET`-и ҳамин endpoint дида
 * мешавад, на аз union-и hardcode.
 */
export type ActivityType = CrmDictionaryBase;

// --- DealStage ---------------------------------------------------------------
/**
 * Марҳилаи қубури фурӯш — `GET /crm/deal-stages/`.
 *
 * `is_system=true` маънои онро дорад, ки `code` ва хомӯшкунӣ дастнорасанд:
 * ба ин марҳилаҳо мантиқи хидматӣ (конверсия, mark-won/lost, ҳисобот) вобаста
 * аст. UI бояд ҳарду парчамро санҷад: `is_global` — «сатри ман нест»,
 * `is_system` — «сатри ман аст, вале қисман қулф».
 */
export interface DealStage extends CrmDictionaryBase {
  /** Марҳилаи хотимавӣ (won/lost/cancelled) — deal баъди он ҳаракат намекунад. */
  is_closed: boolean;
  is_system: boolean;
  /** Ранги намоиш; сатри холӣ маънои «ранги пешфарзи UI»-ро дорад. */
  color: string;
  /** Номи иконка; сатри холӣ маънои «бе иконка»-ро дорад. */
  icon: string;
}

// --- SalesTeam ---------------------------------------------------------------
/**
 * Дастаи фурӯш — `GET /crm/sales-teams/`.
 *
 * `manager`, `members` ва `projects` ID-ҳои ХОМ мебошанд, на объектҳои дарунӣ:
 * serializer онҳоро ҳамчун `PrimaryKeyRelatedField` бармегардонад. Барои
 * намоиши ном рӯйхати мувофиқ алоҳида бор карда мешавад.
 */
export interface SalesTeam {
  id: UUID;
  /** Даста ҳамеша ба ширкат тааллуқ дорад — ҳеҷ гоҳ `null`. */
  company: UUID;
  code: string;
  name: string;
  manager: UUID | null;
  members: UUID[];
  projects: UUID[];
  is_active: boolean;
  created_at: ISODateTime;
  updated_at: ISODateTime;
}

// --- Баданҳои навиштан -------------------------------------------------------
// `company` дар ҳеҷ як бадан НЕСТ ва ҳеҷ гоҳ намешавад: он аз контексти дархост
// гирифта мешавад. Вагарна клиент метавонист `company=null` фиристад ва сатри
// ГЛОБАЛӢ созад, ки онро ҳамаи ширкатҳои дигар мебинанд.

/** Майдонҳои муштараки сохтани сатри луғат. */
export interface CrmDictionaryCreateBody {
  name: string;
  description?: string;
  is_active?: boolean;
  sort_order?: number;
}

/**
 * Майдонҳои муштараки навсозии сатри луғат.
 *
 * Ҳеҷ майдон `default` НАДОРАД: `PATCH`-и бо танҳо `name` набояд майдонҳои
 * дигарро ба қимати пешфарз баргардонад. Майдони нафиристодашуда умуман ба
 * қабати service намерасад.
 */
export interface CrmDictionaryUpdateBody {
  name?: string;
  description?: string;
  is_active?: boolean;
  sort_order?: number;
}

/** `POST /crm/lead-sources/`. */
export interface LeadSourceCreateBody extends CrmDictionaryCreateBody {
  /** Slug: `^[-a-zA-Z0-9_]+$`, то 40 аломат. */
  code: string;
  /** Қимат аз enum-и `LeadSourceType`; пешфарзи сервер — `other`. */
  source_type?: string;
}

/** `PATCH /crm/lead-sources/{id}/`. */
export interface LeadSourceUpdateBody extends CrmDictionaryUpdateBody {
  code?: string;
  source_type?: string;
}

/** `POST /crm/lost-reasons/`. */
export interface LostReasonCreateBody extends CrmDictionaryCreateBody {
  code: string;
}

/** `PATCH /crm/lost-reasons/{id}/`. */
export interface LostReasonUpdateBody extends CrmDictionaryUpdateBody {
  code?: string;
}

/**
 * `POST /crm/activity-types/`.
 *
 * `code` дар сервер бо `ChoiceField(ActivityType.Code)` санҷида мешавад —
 * қимати нодуруст 400-и муқаррарӣ медиҳад.
 */
export interface ActivityTypeCreateBody extends CrmDictionaryCreateBody {
  code: string;
}

/** `PATCH /crm/activity-types/{id}/`. */
export interface ActivityTypeUpdateBody extends CrmDictionaryUpdateBody {
  code?: string;
}

/**
 * `POST /crm/deal-stages/`.
 *
 * `is_system` дар payload вуҷуд НАДОРАД: сатри системавиро танҳо seed-и ширкат
 * месозад — вагарна ширкат метавонист сатри «ҳазфнашаванда»-и худро сохта,
 * худашро дар доми он монад.
 */
export interface DealStageCreateBody extends CrmDictionaryCreateBody {
  code: string;
  is_closed?: boolean;
  color?: string;
  icon?: string;
}

/** `PATCH /crm/deal-stages/{id}/`. */
export interface DealStageUpdateBody extends CrmDictionaryUpdateBody {
  code?: string;
  is_closed?: boolean;
  color?: string;
  icon?: string;
}

/**
 * `POST /crm/sales-teams/`.
 *
 * ID-и ширкати ДИГАР дар `manager`/`members`/`projects` хатои
 * `cross_tenant_reference` медиҳад, на «вуҷуд надорад» — санҷиш дар қабати
 * service аст.
 */
export interface SalesTeamCreateBody {
  name: string;
  code: string;
  manager?: UUID | null;
  members?: UUID[];
  projects?: UUID[];
  is_active?: boolean;
}

/**
 * `PATCH /crm/sales-teams/{id}/`.
 *
 * `members`/`projects`-и нафиристодашуда даст нарасида мемонанд; агар фиристода
 * шаванд, рӯйхат ПУРРА иваз мешавад (на илова).
 */
export interface SalesTeamUpdateBody {
  name?: string;
  code?: string;
  manager?: UUID | null;
  members?: UUID[];
  projects?: UUID[];
  is_active?: boolean;
}

// --- Филтрҳои рӯйхат ---------------------------------------------------------
/**
 * Доираи сатр барои филтри `scope`.
 *
 * Рӯйхати бе `scope` ҲАМ сатрҳои глобалӣ ва ҲАМ сатрҳои ширкатро медиҳад;
 * `scope` ба саҳифаи танзимот имкон медиҳад, ки танҳо сатрҳои таҳриршавандаро
 * ҷудо нишон диҳад.
 */
export type CrmDictionaryScope = "global" | "company";

/**
 * Филтрҳои муштараки рӯйхати луғат.
 *
 * `include_inactive` филтри маълумот нест, балки қарори ДОИРАИ рӯйхат аст ва
 * танҳо ба `list` тааллуқ дорад: `retrieve` сатри ғайрифаъолро ҳамеша медиҳад,
 * вагарна сатри хомӯшшударо дигар барқарор кардан имконнопазир мешуд.
 */
export type CrmDictionaryFilters = CrmListParams & {
  code?: string;
  is_active?: boolean;
  scope?: CrmDictionaryScope;
  include_inactive?: boolean;
};

/** Филтрҳои `GET /crm/lead-sources/`. */
export type LeadSourceFilters = CrmDictionaryFilters & {
  source_type?: string;
};

/** Филтрҳои `GET /crm/lost-reasons/`. */
export type LostReasonFilters = CrmDictionaryFilters;

/** Филтрҳои `GET /crm/activity-types/`. */
export type ActivityTypeFilters = CrmDictionaryFilters;

/** Филтрҳои `GET /crm/deal-stages/`. */
export type DealStageFilters = CrmDictionaryFilters & {
  is_system?: boolean;
  is_closed?: boolean;
};

/**
 * Филтрҳои `GET /crm/sales-teams/`.
 *
 * `scope` ва `is_global` нестанд — даста сатри глобалӣ надорад.
 */
export type SalesTeamFilters = CrmListParams & {
  code?: string;
  is_active?: boolean;
  manager?: UUID;
  /** Дастаҳое, ки корбари додашуда узви онҳост. */
  member?: UUID;
  /** Дастаҳое, ки лоиҳаи додашуда ба онҳо вобаста аст. */
  project?: UUID;
  include_inactive?: boolean;
};
