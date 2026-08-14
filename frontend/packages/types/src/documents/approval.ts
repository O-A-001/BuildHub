// Типҳои ДЕЛЕГАТСИЯ ва САБАДи ягонаи тасдиқ (Phase 13, W1-A).
//
// *** ЧАРО САБАД ВА ФЕҲРИСТ ДУ РЕЕСТРИ ГУНОГУН ДОРАНД ***
// `DocumentKind` (феҳрист) объекти ФАЙЛДОРро тавсиф мекунад; `InboxKind`
// (сабад) супориши ТАСДИҚро. Онҳо мувофиқ НЕСТАНД: сабад `purchase_request`-ро
// дорад (ҳуҷҷати файлдор нест) ва `customer_contract`-ро (дар феҳрист
// `customer_contract_document` аст). Ҳар кӯшиши «якхела кардан»-и онҳо як
// тарафро дурӯғ мекард.
//
// *** ЧАРО ДЕЛЕГАТСИЯ ИҶОЗАТ НАМЕДИҲАД ***
// Сатри делегатсия ҳуқуқи RBAC-ро НАМЕКӮЧОНАД — он танҳо СУПОРИШи қадами
// тасдиқро мекӯчонад. Делегат бояд иҷозати домении худро дошта бошад. Бе ин
// қоида делегатсия ба муҳаррики эскалатсияи имтиёз табдил меёфт.

import type { DecimalString, ISODateTime, UUID } from "../index";
import type {
  ApprovalInboxDecisionLike,
  ApprovalKindCodeLike,
  ApprovalKindSourceLike,
  DocumentModuleLike,
} from "./common";

/**
 * Ишора ба узвият — `{membership_id, user_id, display_name}`.
 *
 * ЯК шакл дар тамоми модул (`_MembershipRefSerializer`). `display_name`
 * метавонад холӣ бошад (корбари бе ном ва бе почта) — UI бояд fallback дошта
 * бошад, на сатри холии беному нишон диҳад.
 */
export interface DocumentMembershipRef {
  membership_id: string;
  user_id: string;
  display_name: string;
}

/**
 * Ишора ба КОРБАР (бе узвият) — `services_inbox._user_ref`.
 *
 * ҶУДО аз `DocumentMembershipRef`: манбаъҳои домен (сохтмон, портал) танҳо
 * `created_by`-и корбарро доранд ва `membership_id` барои онҳо маъно надорад.
 */
export interface DocumentUserRef {
  user_id: string;
  display_name: string;
}

// =============================================================================
// 1. Делегатсия
// =============================================================================

/**
 * Як делегатсияи тасдиқ — `ApprovalDelegationSerializer`.
 *
 * *** `is_active` ва `is_live` ДУ САВОЛИ ГУНОГУНАНД ***
 * `is_active` = «сатр бекор нашудааст», `is_live` = «сатр МАҲЗ ҲОЗИР кор
 * мекунад». Делегатсияи фаъоли моҳи оянда ҳанӯз ҳеҷ ҳуқуқ намедиҳад, ва UI
 * бояд инро ОШКОР нишон диҳад — вагарна корбар боварӣ ҳосил мекунад, ки
 * супоришҳояш аллакай мекӯчанд.
 */
export interface ApprovalDelegation {
  id: UUID;
  /** Кӣ ҳуқуқи қарори худро месупорад. Пас аз сохтан ТАҒЙИРНОПАЗИР. */
  delegator: DocumentMembershipRef;
  /** Кӣ супоришро мегирад. Пас аз сохтан ТАҒЙИРНОПАЗИР. */
  delegate: DocumentMembershipRef;
  starts_at: ISODateTime;
  ends_at: ISODateTime;
  /** Кодҳои навъи САБАД; массиви холӣ = ҲАМАИ навъҳо. */
  document_types: string[];
  reason: string;
  is_active: boolean;
  /** Оё делегатсия МАҲЗ ҲОЗИР кор мекунад — ниг. эзоҳи боло. */
  is_live: boolean;
  revoked_at: ISODateTime | null;
  row_version: number;
  created_at: ISODateTime;
  updated_at: ISODateTime;
}

/**
 * Сохтани делегатсия — `ApprovalDelegationCreateSerializer`.
 *
 * `delegator` ИХТИЁРИСТ: набудани он маънои «барои ХУДАМ»-ро дорад. Ҳар қимати
 * ошкоро додашуда аз дарвозаи `approval.delegate_for_others` мегузарад, аз ин
 * рӯ UI бояд майдонро бе он иҷозат БАСТА нигоҳ дорад.
 */
export interface ApprovalDelegationCreateBody {
  delegator?: UUID | null;
  delegate: UUID;
  starts_at: ISODateTime;
  ends_at: ISODateTime;
  document_types?: string[];
  reason?: string;
}

/**
 * Таҳрири тиреза/доира — `ApprovalDelegationUpdateSerializer`.
 *
 * `delegator`/`delegate` дар ин ҷо НЕСТАНД ва ин қасдан аст: ивази онҳо
 * делегатсияи ДИГАР аст ва бояд аудити худро дошта бошад.
 *
 * `expected_version` ҲАТМИСТ — қулфи оптимистӣ.
 */
export interface ApprovalDelegationUpdateBody {
  expected_version: number;
  starts_at?: ISODateTime;
  ends_at?: ISODateTime;
  document_types?: string[];
  reason?: string;
}

/**
 * Бекоркунӣ бо сабаб — `ApprovalDelegationRevokeSerializer`.
 *
 * `expected_version` ИХТИЁРИСТ: такрори бекоркунӣ idempotent аст ва сатри
 * аллакай бекоршуда ҳамон тавр бармегардад, бе 409. Тугмаи дубора пахшшуда
 * хатои корбар нест.
 */
export interface ApprovalDelegationRevokeBody {
  expected_version?: number;
  reason?: string;
}

/** Филтрҳои `GET /documents/delegations/`. */
export interface ApprovalDelegationListFilters {
  is_active?: boolean;
  page?: number;
  page_size?: number;
}

/**
 * `details` -и `422 approval_delegation_invalid`.
 *
 * `reason` ҳамеша ҳаст; майдонҳои дигар аз рӯи ҳамон `reason` пур мешаванд
 * (`duration` → `max_days`, `scope` → `unknown`/`known`).
 */
export interface ApprovalDelegationInvalidDetail {
  reason: string;
  field?: string;
  message?: string;
  max_days?: number;
  unknown?: string[];
  known?: string[];
  membership_id?: string;
  delegation_id?: string;
}

/**
 * `details` -и `422 approval_delegation_cycle`.
 *
 * `chain` занҷири ID-ҳоест, ки ҳалқаро нишон медиҳад — UI онро ҳамчун МАТН
 * нишон дода метавонад, вале маънои асосӣ дар худи паём аст.
 */
export interface ApprovalDelegationCycleDetail {
  chain: string[];
  delegator_id: string;
  delegate_id: string;
}

// =============================================================================
// 2. Каталоги навъҳои тасдиқ — `GET /documents/approval-kinds/` (W3-A)
// =============================================================================

/**
 * Як банди реестри навъҳои САБАД — `ApprovalKindSerializer`.
 *
 * *** ЧАРО ИН КАТАЛОГ АЗ РӮИ ИҶОЗАТ ФИЛТР НАМЕШАВАД ***
 * Бар хилофи `GET /documents/kinds/`, ин ҷо ҳама нӯҳ навъ ҲАМЕША меоянд ва
 * ҳар банд ду байрақи ОШКОР мегирад — `can_view` ва `can_decide`. Сабаб дар
 * `approval_kind_catalog` навишта шудааст: маъмури дорои
 * `approval.delegate_for_others` метавонад делегатсияро барои директори молия
 * созад, вале худаш `finance.view` надорад — бо филтр ӯ рӯйхати ХОЛӢ мегирифт.
 *
 * UI бояд ҳарду байрақро ИСТИФОДА барад, на тахмин кунад.
 */
export interface ApprovalKind {
  code: ApprovalKindCodeLike;
  label_key: string;
  module: DocumentModuleLike;
  /** `engine` = муҳаррики марказӣ; вагарна коди домен. */
  source: ApprovalKindSourceLike;
  /**
   * 【МАЙДОНИ АСОСИИ ИН САРҲАД】Оё делегатсия барои ин навъ ВОҚЕАН кор мекунад.
   *
   * `construction_document` ва `customer_contract` дар сабад ҲАСТАНД, вале
   * `false` мегиранд: делегатсия танҳо дар муҳаррики марказӣ ҳал мешавад
   * (`DELEGATABLE_SOURCES`). UI бояд онҳоро ҒАЙРИФАЪОЛ нишон диҳад бо сабаби
   * фаҳмо — на пинҳон кунад (корбар онҳоро дар сабад мебинад ва набудани
   * онҳоро камбудӣ мешуморад) ва на ҳамчун интихоби кордор пешниҳод кунад
   * (backend `422 approval_delegation_invalid` бо `reason: "not_delegatable"`
   * медиҳад).
   */
  supports_delegation: boolean;
  view_permission: string;
  decide_permission: string;
  decisions: ApprovalInboxDecisionLike[];
  needs_expected_version: boolean;
  /** Оё корбари ҶОРӢ бандҳои ин навъро дар сабад мебинад. */
  can_view: boolean;
  /** Оё корбари ҶОРӢ метавонад қарор гирад. */
  can_decide: boolean;
}

/**
 * `details` -и `422 approval_delegation_invalid` бо `reason: "not_delegatable"`.
 *
 * `not_delegatable` кодҳои РАДшуда, `delegatable` — рӯйхати РАВО. Ҳарду барои
 * матни фаҳмо лозиманд: «инҳо кор намекунанд» бе «инҳо кор мекунанд» корбарро
 * дар доира мегардонд.
 */
export interface DelegationNotDelegatableDetail {
  reason: "not_delegatable";
  field: "document_types";
  not_delegatable: string[];
  delegatable: string[];
}

// =============================================================================
// 3. Сабад
// =============================================================================

/**
 * Як банди сабади ягона — `ApprovalInboxItemSerializer`.
 *
 * *** `can_decide` ва `decision_endpoint` ҶУФТАНД ***
 * §132: банди «мурда» манъ аст. Агар корбар иҷозати ҚАРОР надошта бошад,
 * `available_decisions` холӣ ва `decision_endpoint` `null` мешавад — UI дар
 * чунин ҳолат бояд ИСТИНОД ба саҳифаи домен диҳад, на тугмаи корнакунанда.
 *
 * *** `on_behalf_of` ***
 * `null` = супориши ХУДИ корбар. Ғайри `null` = «аз номи фалонӣ» (делегатсия).
 * Он ТАНҲО дар манбаи муҳаррики марказӣ пур мешавад: барои ҳуҷҷати сохтмон ва
 * шартномаи муштарӣ делегатсия ҳал НАМЕШАВАД (қарзи ошкори backend, W1-B).
 */
export interface ApprovalInboxItem {
  kind: string;
  label_key: string;
  module: DocumentModuleLike;
  /** Калиди ҳуҷҷати ДОМЕН (на калиди сатри навбат). */
  document_id: string;
  title: string;
  number: string;
  requested_at: ISODateTime;
  requested_by: DocumentUserRef;
  /** Decimal ҳамчун САТР — ҳеҷ float ба сим намеравад. */
  amount: DecimalString | null;
  currency: string;
  project_id: string | null;
  status: string;
  step_sequence: number | null;
  /** Роҳи саҳифаи ДОМЕН. */
  url: string;
  on_behalf_of: DocumentMembershipRef | null;
  overdue: boolean;
  can_decide: boolean;
  /** Холӣ, агар `can_decide === false`. */
  available_decisions: ApprovalInboxDecisionLike[];
  /** Танҳо `construction_document` онро талаб мекунад. */
  needs_expected_version: boolean;
  row_version: number | null;
  decision_endpoint: string | null;
}

/**
 * Ҷавоби `GET /documents/approvals/inbox/` — `ApprovalInboxSerializer`.
 *
 * Ин ЯГОНА рӯйхати ҳамвор аст, на саҳифабандӣ: сабад рӯйхати КОР аст ва
 * backend онро ба `MAX_INBOX_ITEMS = 100` маҳдуд мекунад.
 *
 * `counts_by_module` дар СЕРВЕР ҳисоб мешавад: ду ҷои ҳисоб ду рақами гуногун
 * медод, вақте ки ҳадди 100 кор мекунад.
 */
export interface ApprovalInbox {
  generated_at: ISODateTime;
  count: number;
  counts_by_module: Record<string, number>;
  items: ApprovalInboxItem[];
}

/** Филтрҳои `GET /documents/approvals/inbox/`. */
export interface ApprovalInboxFilters {
  module?: string;
  kind?: string;
  overdue?: boolean;
}

/**
 * Бадани қарор — `ApprovalDecideSerializer`.
 *
 * `expected_version` дар СХЕМА ихтиёрист ва барои навъҳои дорои қулфи
 * оптимистӣ (`needs_expected_version === true`) ҲАТМӢ мешавад — санҷиш дар
 * қабати сервис меравад.
 */
export interface ApprovalDecideBody {
  decision: ApprovalInboxDecisionLike;
  reason?: string;
  expected_version?: number | null;
}

/**
 * Натиҷаи қарор — `services_inbox._result`.
 *
 * Худи ҳуҷҷат СЕРИАЛИЗАТСИЯ НАМЕШАВАД: шакли ҷавоби ҳар домен қарордоди ҲАМОН
 * домен аст ва такрори он дар сарҳади сабад ду схемаи ба ҳам нобаробарро
 * месохт.
 */
export interface ApprovalDecideResult {
  kind: string;
  document_id: string;
  decision: ApprovalInboxDecisionLike;
  status: string;
  row_version: number | null;
  url: string;
}
