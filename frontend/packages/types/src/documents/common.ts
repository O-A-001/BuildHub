// Реестрҳои МУШТАРАКи МАРКАЗИ ҲУҶҶАТ (Phase 13).
//
// Ҳар рӯйхати ин файл нусхаи ЯГОНАи қарордоди backend аст ва тести
// `packages/api-client/src/documents/__tests__/contract.test.ts` онро бо худи
// манбаи Python (`apps/documents/registry.py`, `apps/common/api/errors.py`)
// муқоиса мекунад — яъне навъи фаромӯшшуда ё коди ҷойивазшуда хомӯшона
// намегузарад.
//
// *** ЧАРО РӮЙХАТҲО `as const` ҲАСТАНД, НА `enum` ***
// Онҳо на танҳо тип медиҳанд: UI аз рӯи ҳамин ТАРТИБ навъҳоро гурӯҳбандӣ ва
// филтр мекунад. `enum`-и TypeScript тартиби эълонро дар runtime намедиҳад ва
// ба JS-и иловагӣ табдил мешавад.
//
// *** ЧАРО ИН МОДУЛ МАРКАЗИ ҲУҶҶАТИ СОХТМОНРО ИВАЗ НАМЕКУНАД ***
// `construction_document` дар рӯйхати поён ЯК навъ аз 25-то мебошад. Маркази
// ҳуҷҷат қабати ФЕДЕРАТСИЯ аст: он сатрро НАМЕСОЗАД ва саҳифаи детали худро
// НАДОРАД — ҳар сатр ба саҳифаи ДОМЕНИ худ мебарад (`DocumentKind.url_template`).
// Реестри ревизия, transmittal ва тасдиқи сохтмон ҳамон ҷое мемонад, ки буд:
// `/construction/documents`.

/**
 * Ҳамаи 25 навъи ҳуҷҷати лоиҳа — `apps/documents/registry.py::_KINDS`.
 *
 * Тартиб АЙНАН ҳамон тартиби реестри Python аст ва он маънои НАМОИШ дорад
 * (сохтмон → инвентар → портал → таъминот → молия → таҷҳизот → кадрҳо → CRM).
 * Ҳамин рӯйхат тартиби гурӯҳҳои филтри навъро месозад.
 */
export const DOCUMENT_KIND_CODES = [
  // --- Сохтмон (Phase 5) ---
  "construction_document",
  "daily_report_attachment",
  "construction_task_attachment",
  "defect_evidence",
  "inspection_evidence",
  "quality_certificate",
  "progress_evidence",
  // --- Инвентари объект (Phase 2/4) ---
  "project_document",
  "building_document",
  "unit_document",
  "project_public_document",
  "building_public_document",
  // --- Портали муштарӣ (Phase 9) ---
  "customer_contract_document",
  "handover_document",
  "payment_proof",
  "customer_request_attachment",
  "warranty_request_evidence",
  // --- Таъминот (Phase 6) ---
  "supplier_document",
  "supplier_contract",
  // --- Молия (Phase 7) ---
  "invoice_attachment",
  "project_contract",
  // --- Таҷҳизот (Phase 6) ---
  "equipment_document",
  // --- Замимаҳои саҳроии Phase 15 ---
  // Дар назари аввал акси телефон, вале мазмуни ҳуқуқӣ дигар: акси «мол вайрон
  // омад» асоси рад ва баргардонӣ ба таъминкунанда мешавад ва ҳангоми баҳси
  // шартномавӣ далел аст. Тартиб бо `registry.py::_KINDS` мувофиқ.
  "equipment_downtime_attachment",
  "goods_receipt_attachment",
  // --- Кадрҳо (Phase 8) ---
  "worker_document",
  "worker_certification",
  // --- CRM (Phase 3) ---
  "crm_attachment",
] as const;

export type DocumentKindCode = (typeof DOCUMENT_KIND_CODES)[number];

/**
 * Коди навъ, ки метавонад НАВ бошад.
 *
 * `GET /documents/kinds/` манбаи ҲАҚИҚАТ аст, ин рӯйхат танҳо барои тартиб ва
 * тести қарордод. Мизоҷи кӯҳна набояд аз навъи нави backend биафтад.
 */
export type DocumentKindCodeLike = DocumentKindCode | (string & {});

/**
 * Модулҳои домен бо тартиби эълони реестр —
 * `apps/documents/registry.py::DOCUMENT_MODULES`.
 *
 * Ин рӯйхат аз рӯйхати имконоти план (`feature_registry`) ФАРҚ мекунад ва ин
 * қасдан аст: маркази ҳуҷҷат гейти план надорад (он рӯи ҳамаи модулҳо кор
 * мекунад), бинобар ин номи модул ин ҷо танҳо калиди ГУРӮҲбандист.
 */
export const DOCUMENT_MODULES = [
  "construction",
  "properties",
  "portal",
  "procurement",
  "finance",
  "equipment",
  // Phase 18 — замимаи қабули мол навъи аввалини `warehouse` дар маркази
  // ҳуҷҷат аст; то он вақт анбор ҳеҷ ҳуҷҷати сабтшуда надошт.
  "warehouse",
  "workforce",
  "crm",
] as const;

export type DocumentModule = (typeof DOCUMENT_MODULES)[number];
export type DocumentModuleLike = DocumentModule | (string & {});

/**
 * Кодҳои хатои ДОМЕНИ Phase 13 — блоки «маркази ҳуҷҷат ва тасдиқ»-и
 * `apps/common/api/errors.py`.
 *
 * Кодҳои умумии транспорт (`stale_version`, `rate_limited`, …) ин ҷо НЕСТАНД:
 * онҳо ба ҳеҷ домен тааллуқ надоранд ва луғати домен онҳоро ҷудогона мепӯшонад.
 */
export const DOCUMENT_ERROR_CODES = [
  "document_kind_unknown",
  "document_not_found",
  "document_access_denied",
  "document_index_stale",
  "approval_delegation_invalid",
  "approval_delegation_cycle",
  "approval_not_pending",
  "approval_self_decision",
] as const;

export type DocumentErrorCode = (typeof DOCUMENT_ERROR_CODES)[number];

const DOCUMENT_ERROR_CODE_SET: ReadonlySet<string> = new Set<string>(DOCUMENT_ERROR_CODES);

/** Оё ин коди хатои ДОМЕНИ маркази ҳуҷҷат аст? */
export function isDocumentErrorCode(code: string): code is DocumentErrorCode {
  return DOCUMENT_ERROR_CODE_SET.has(code);
}

const DOCUMENT_KIND_CODE_SET: ReadonlySet<string> = new Set<string>(DOCUMENT_KIND_CODES);

/** Оё навъ дар реестри МАЪЛУМИ мизоҷ ҳаст (навъи нави backend `false` медиҳад)? */
export function isKnownDocumentKind(code: string): code is DocumentKindCode {
  return DOCUMENT_KIND_CODE_SET.has(code);
}

/**
 * Сабабҳои `422 approval_delegation_invalid` — `details.reason`.
 *
 * Манбаъ: `apps/documents/services_delegation.py` (`_validate_window`,
 * `_validate_kinds`, `_validate_pair`, `update_delegation`).
 *
 * *** ЧАРО ҲАР САБАБ МАТНИ ХУДРО МЕГИРАД ***
 * Паёми умумии «Делегатсия қабул нашуд» корбарро дар доира мегардонд: ӯ санаро
 * иваз мекунад, ҳамон паёмро мегирад ва ҳеҷ гоҳ намефаҳмад, ки масъала дар
 * ДАВОМНОКӢ (180 рӯз) буд, на дар тартиби санаҳо.
 */
export const DELEGATION_INVALID_REASONS = [
  "self",
  "dates",
  "duration",
  "scope",
  "inactive",
  // W3-A: коди ШИНОС, вале делегатсиянопазир (`construction_document`,
  // `customer_contract`). То он вақт чунин код БЕ ХАТО ба база меафтод ва
  // делегатсия хомӯшона ҳеҷ кор намекард — бадтарин навъи хатои хомӯш.
  "not_delegatable",
] as const;

export type DelegationInvalidReason = (typeof DELEGATION_INVALID_REASONS)[number];
export type DelegationInvalidReasonLike = DelegationInvalidReason | (string & {});

/**
 * Қарорҳои ЯГОНАи сабад — `services_inbox.DECISIONS`.
 *
 * Ҳар домен вокабуляри худро дорад (`approved_with_comments`, `returned`…),
 * вале сарҳади сабад маҳз ду калимаро мефаҳмад.
 *
 * *** ЧАРО НОМИ ДАРОЗ ***
 * `APPROVAL_DECISIONS`-и кӯтоҳ аллакай ба `types/src/procurement` тааллуқ
 * дорад (вокабуляри муҳаррики марказӣ бо `approved_with_comments`). Ду
 * export-и ҳамном дар решаи пакет `TS2308` медиҳанд ва — аз ин бадтар —
 * хонанда намедонист, ки кадомаш вокабуляри САБАД аст.
 */
export const APPROVAL_INBOX_DECISIONS = ["approved", "rejected"] as const;

export type ApprovalInboxDecision = (typeof APPROVAL_INBOX_DECISIONS)[number];
export type ApprovalInboxDecisionLike = ApprovalInboxDecision | (string & {});

/**
 * Калиди i18n-и номи як навъ — ҳамон қоидаи `registry._kind`
 * (`documents.kinds.<code>.label`).
 *
 * Функсия аст, на такрори дастӣ дар 25 ҷо: backend `label_key`-ро дар ҷавоб
 * мефиристад ва мизоҷ бояд АЙНАН ҳамон шаклро созад, вагарна калид ба ҳеҷ
 * тарҷума намерасад ва корбар коди хом мебинад.
 */
export function documentKindLabelKey(code: string): string {
  return `documents.kinds.${code}.label`;
}

/** Калиди i18n-и номи модул (гурӯҳи филтр ва сарлавҳаи бахш). */
export function documentModuleLabelKey(module: string): string {
  return `documents.modules.${module}`;
}

/**
 * Ҳамаи нӯҳ навъи САБАД — `services_inbox.inbox_kinds()`.
 *
 * Ҳафт навъи муҳаррики марказӣ (`procurement.services_approvals._pending_specs`)
 * ва ду навъи домен (`_DOMAIN_KINDS`).
 *
 * *** ЧАРО ИН РӮЙХАТ АЗ `DOCUMENT_KIND_CODES` ҶУДОСТ ***
 * `purchase_request` ҳуҷҷати файлдор НЕСТ ва дар феҳрист умуман вуҷуд надорад;
 * шартномаи муштарӣ дар феҳрист `customer_contract_document` ном дорад, дар
 * сабад — `customer_contract`. Омехтани ду реестр як тарафро дурӯғ мекард.
 *
 * *** ИН РӮЙХАТ МАНБАИ РУНТАЙМ НЕСТ ***
 * UI ҳамеша аз `GET /documents/approval-kinds/` кор мекунад: он `can_view`,
 * `can_decide` ва `supports_delegation`-и корбари ҶОРИРО медиҳад, ки собити
 * сахт наметавонад донад. Ин рӯйхат ду вазифа дорад — тартиби устувор ва
 * тести қарордод.
 */
export const APPROVAL_KIND_CODES = [
  // --- муҳаррики МАРКАЗӢ (делегатсия ВОҚЕАН кор мекунад) ---
  "purchase_request",
  "purchase_order",
  "project_budget",
  "estimate",
  "project_contract",
  "vendor_invoice",
  "change_order",
  // --- манбаи ДОМЕН (делегатсия ҳал НАМЕШАВАД) ---
  "construction_document",
  "customer_contract",
] as const;

export type ApprovalKindCode = (typeof APPROVAL_KIND_CODES)[number];
export type ApprovalKindCodeLike = ApprovalKindCode | (string & {});

/**
 * Манбаъҳои реестри сабад — `services_inbox.SOURCE_*`.
 *
 * `engine` ЯГОНА манбаъест, ки делегатсияро ҳал мекунад
 * (`DELEGATABLE_SOURCES`). Дар мизоҷ ин рӯйхат танҳо барои матн лозим аст:
 * қарори «оё делегатсия кор мекунад» ҳамеша аз майдони ошкори
 * `supports_delegation` гирифта мешавад, на аз муқоисаи `source === "engine"`.
 */
export const APPROVAL_KIND_SOURCES = ["engine", "construction", "portal"] as const;

export type ApprovalKindSource = (typeof APPROVAL_KIND_SOURCES)[number];
export type ApprovalKindSourceLike = ApprovalKindSource | (string & {});

/**
 * Калиди i18n-и номи як навъи САБАД — `services_inbox._LABEL_PREFIX`.
 *
 * ҶУДО аз `documentKindLabelKey`: реестри сабад ва реестри ҳуҷҷат ду рӯйхати
 * гуногунанд (сабад `purchase_request`-ро дорад, ки ҳуҷҷати файлдор нест, ва
 * `customer_contract`-ро, ки дар феҳрист `customer_contract_document` аст).
 */
export function approvalKindLabelKey(code: string): string {
  return `documents.approvals.${code}.label`;
}
