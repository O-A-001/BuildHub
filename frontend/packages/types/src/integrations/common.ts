// Реестрҳои МУШТАРАКи домени интегратсия (Phase 12).
//
// Ҳар рӯйхати ин файл нусхаи ЯГОНАи қарордоди backend аст ва тести
// `packages/api-client/src/integrations/__tests__/contract.test.ts` онро бо
// худи манбаи Python муқоиса мекунад — яъне ҷойивазкунӣ ё коди фаромӯшшуда
// хомӯшона намегузарад.
//
// *** ЧАРО ҲАМАИ РӮЙХАТҲО `as const` ҲАСТАНД ***
// Онҳо на танҳо тип медиҳанд, балки дар ҷараёни иҷро низ лозиманд: UI аз рӯи
// ҳамин тартиб филтр, гурӯҳ ва тарҷума месозад. `enum`-и TypeScript ин корро
// намекунад — вай ба JS-и иловагӣ табдил мешавад ва тартиби эълонро дар
// runtime намедиҳад.

/**
 * Доираҳои калиди API — `backend/apps/integrations/scope_registry.py`.
 *
 * Тартиб МАЪНОДОР аст (`API_SCOPES` ҳамин тартибро дорад ва UI ҳаминро нишон
 * медиҳад): аввал доменҳои кории мизоҷ, дар охир идораи худи webhook.
 *
 * `documents.read` дар реестр ҚАСДАН НЕСТ — ниг. шарҳи дарози
 * `scope_registry.ApiScope`. Илова кардани он ба ин ҷо scope-и «фурӯхташудаи
 * холӣ» месохт: мизоҷ онро дар UI мебинад, ба калид мемонад — ва ҳеҷ
 * endpoint онро истифода намебарад.
 */
export const INTEGRATION_SCOPE_CODES = [
  "projects.read",
  "properties.read",
  "crm.read",
  "crm.write",
  "construction.read",
  "procurement.read",
  "warehouse.read",
  "finance.read",
  "workforce.read",
  "customers.read",
  "webhooks.read",
  "webhooks.manage",
] as const;

export type IntegrationScopeCode = (typeof INTEGRATION_SCOPE_CODES)[number];

/**
 * Коди доира, ки метавонад НАВ бошад.
 *
 * Backend реестрро васеъ карда метавонад ва мизоҷи кӯҳна набояд аз коди
 * ношинос биафтад: `GET /scopes/` манбаи ҲАҚИҚАТ аст, ин рӯйхат танҳо барои
 * тартиб ва тести қарордод.
 */
export type IntegrationScopeCodeLike = IntegrationScopeCode | (string & {});

export function isKnownIntegrationScope(code: string): code is IntegrationScopeCode {
  return (INTEGRATION_SCOPE_CODES as readonly string[]).includes(code);
}

/** Модулҳои доираҳо бо тартиби реестр — гурӯҳбандии интихобкунандаи доира. */
export const INTEGRATION_SCOPE_MODULES = [
  "projects",
  "properties",
  "crm",
  "construction",
  "procurement",
  "warehouse",
  "finance",
  "workforce",
  "customers",
  "webhooks",
] as const;

export type IntegrationScopeModule = (typeof INTEGRATION_SCOPE_MODULES)[number];

/**
 * Доменҳои каталоги рӯйдод — `event_catalog.EVENT_DOMAINS`, бо ҳамон тартиби
 * эълони `_SOURCES` (на алифбоӣ).
 *
 * `properties` домен аст, вале кодҳои он бо `unit.` сар мешаванд, ва
 * `executive` ҳам `executive.`, ҳам `project.` дорад. Аз ин рӯ UI ҳеҷ гоҳ
 * доменро аз коди рӯйдод ҲИСОБ намекунад — он ҳамеша аз майдони `domain`-и
 * ҷавоби `GET /events/` меояд.
 */
export const WEBHOOK_EVENT_DOMAINS = [
  "construction",
  "procurement",
  "warehouse",
  "equipment",
  "finance",
  "workforce",
  "portal",
  "executive",
  "properties",
  "crm",
  "reservations",
  // Phase 13 — рӯйдодҳои делегатсияи тасдиқ (`apps/documents/events.py`).
  "documents",
  // Phase 14 — маркази иртибот (`apps/notifications/events.py`). Домен ДУ
  // префикс дорад — `message.` ва `automation.` — ҳамон ҳолати `executive`.
  "notifications",
] as const;

export type WebhookEventDomain = (typeof WEBHOOK_EVENT_DOMAINS)[number];
export type WebhookEventDomainLike = WebhookEventDomain | (string & {});

/**
 * Ҳамаи 139 коди каталог, бо тартиби АЛИФБОӢ дар доираи ҳар домен.
 *
 * *** ИН РӮЙХАТ МАНБАИ РУНТАЙМ НЕСТ ***
 * Интихобкунандаи рӯйдод ҳамеша аз `GET /api/v1/integrations/events/` кор
 * мекунад: каталог метавонад аз мизоҷи насбшуда пеш равад ва рӯйхати сахти
 * клиент рӯйдоди навро пинҳон мекард. Ин собит ду вазифаи ДИГАР дорад:
 *
 *   1. тести қарордоди `api-client` онро бо `apps/<app>/events.py`-и ВОҚЕӢ
 *      муқоиса мекунад — рӯйдоди нав бе қарори ошкор намегузарад;
 *   2. тести луғат месанҷад, ки ҳар коди каталог дар ҳар се забон ном дорад —
 *      вагарна корбар дар рӯйхати 136-сатра коди хом медид (§127).
 */
export const WEBHOOK_EVENT_CODES = [
  // --- construction (25) ---
  "construction.daily_report.approved",
  "construction.daily_report.rejected",
  "construction.daily_report.submitted",
  "construction.defect.assigned",
  "construction.defect.created",
  "construction.defect.reopened",
  "construction.defect.resolved",
  "construction.defect.verified",
  "construction.document.approved",
  "construction.document.issued",
  "construction.document.review_requested",
  "construction.inspection.failed",
  "construction.inspection.passed",
  "construction.inspection.scheduled",
  "construction.milestone.achieved",
  "construction.milestone.at_risk",
  "construction.milestone.missed",
  "construction.progress.approved",
  "construction.progress.updated",
  "construction.task.assigned",
  "construction.task.blocked",
  "construction.task.completed",
  "construction.task.created",
  "construction.task.updated",
  "construction.task.verified",
  // --- procurement (13) ---
  "procurement.delivery.delayed",
  "procurement.delivery.expected",
  "procurement.purchase_order.approval_required",
  "procurement.purchase_order.approved",
  "procurement.purchase_order.issued",
  "procurement.purchase_order.overdue",
  "procurement.purchase_request.approval_required",
  "procurement.purchase_request.approved",
  "procurement.purchase_request.rejected",
  "procurement.purchase_request.submitted",
  "procurement.quotation.awarded",
  "procurement.quotation.received",
  "procurement.rfq.issued",
  // --- warehouse (12) ---
  "warehouse.goods_receipt.inspection_required",
  "warehouse.goods_receipt.posted",
  "warehouse.goods_receipt.rejected",
  "warehouse.material_issue.approval_required",
  "warehouse.material_issue.issued",
  "warehouse.material_transfer.dispatched",
  "warehouse.material_transfer.received",
  "warehouse.stock.expiry_near",
  "warehouse.stock.low",
  "warehouse.stock.negative_attempt",
  "warehouse.stock.out",
  "warehouse.stock_count.variance",
  // --- equipment (5) ---
  // `equipment.maintenance_due` ҳамагӣ ДУ порча дорад ва ин дуруст аст:
  // каталог танҳо ПРЕФИКСРО талаб мекунад, на шакли сепорчаро.
  "equipment.assigned",
  "equipment.assignment_overdue",
  "equipment.downtime_started",
  "equipment.maintenance_due",
  "equipment.maintenance_overdue",
  // --- finance (14) ---
  "finance.budget.approval_required",
  "finance.budget.approved",
  "finance.budget.rejected",
  "finance.budget.threshold_exceeded",
  "finance.change_order.approval_required",
  "finance.change_order.approved",
  "finance.contract.approval_required",
  "finance.contract.approved",
  "finance.forecast.overrun",
  "finance.invoice.approval_required",
  "finance.invoice.approved",
  "finance.invoice.overdue",
  "finance.invoice.rejected",
  "finance.payment.recorded",
  // --- workforce (17) ---
  "workforce.attendance.absence_detected",
  "workforce.attendance.missing_checkout",
  "workforce.certification.expired",
  "workforce.certification.expiring",
  "workforce.leave.approved",
  "workforce.leave.rejected",
  "workforce.leave.submitted",
  "workforce.overtime.approval_required",
  "workforce.site_access.blocked",
  "workforce.team.assignment_changed",
  "workforce.timesheet.approval_required",
  "workforce.timesheet.rejected",
  "workforce.timesheet.submitted",
  "workforce.worker.assigned",
  "workforce.worker.assignment_ended",
  "workforce.worker_document.expired",
  "workforce.worker_document.expiring",
  // --- portal (12) ---
  "portal.contract.available",
  "portal.document.available",
  "portal.handover.ready",
  "portal.handover.scheduled",
  "portal.installment.due_soon",
  "portal.installment.overdue",
  "portal.payment.confirmed",
  "portal.payment.rejected",
  "portal.progress.updated",
  "portal.request.replied",
  "portal.request.resolved",
  "portal.warranty.updated",
  // --- executive (5) ---
  // `project.health.changed` префикси `project` дорад, вале домени он
  // `executive` аст — ниг. `event_catalog._SOURCES`.
  "executive.alert.created",
  "executive.alert.resolved",
  "executive.risk.created",
  "executive.risk.updated",
  "project.health.changed",
  // --- properties (8) ---
  "unit.archived",
  "unit.bulk_changed",
  "unit.created",
  "unit.import_completed",
  "unit.price_changed",
  "unit.restored",
  "unit.sale_reversed",
  "unit.status_changed",
  // --- crm (19) ---
  "crm.activity.assigned",
  "crm.activity.cancelled",
  "crm.activity.completed",
  "crm.activity.created",
  "crm.activity.reopened",
  "crm.activity.rescheduled",
  "crm.note.archived",
  "crm.note.created",
  "crm.note.revised",
  "crm.showing.cancelled",
  "crm.showing.completed",
  "crm.showing.confirmed",
  "crm.showing.no_show",
  "crm.showing.rescheduled",
  "crm.showing.scheduled",
  "crm_unit_interest.created",
  "crm_unit_interest.made_primary",
  "crm_unit_interest.rejected",
  "crm_unit_interest.restored",
  // --- reservations (6) ---
  "reservation.cancelled",
  "reservation.confirmed",
  // Банд ба шартнома гузашт — `apps/reservations/events.py:62`
  // (`LIFECYCLE_EVENTS`, ниг. `:64`). Объект `booked` мемонад.
  "reservation.converted",
  "reservation.created",
  "reservation.expired",
  "reservation.extended",
  "reservation.released",
  // --- documents (3) — Phase 13 ---
  //
  // ИСТИСНО: домени каталог `documents` аст, вале ҳамаи кодҳо бо `approval.`
  // оғоз мешаванд. Ин ҳамон ҳолати `project.health.changed`-и `executive` аст:
  // префикс номи ОБЪЕКТ аст, на номи апп. Мавзӯи ҳар се рӯйдод худи
  // тасдиқ/делегатсия мебошад ва муҳаррики тасдиқ дар `apps/procurement`
  // зиндагӣ мекунад — номи `documents.approval.*` дурӯғ мегуфт.
  "approval.delegated_decision",
  "approval.delegation_created",
  "approval.delegation_revoked",
  // Phase 14 — маркази иртибот (`apps/notifications/events.py`). Ҳамон
  // қоида: префикс мавзӯъро мегӯяд (`message.`, `automation.`), на номи
  // аппро — «notifications.message.sent» такрори бемаънӣ мешуд.
  "automation.triggered",
  "message.bulk_completed",
  "message.failed",
  "message.sent",
] as const;

export type WebhookEventCode = (typeof WEBHOOK_EVENT_CODES)[number];

/** Калиди i18n-и номи рӯйдод — ҳамон қоидае, ки `event_catalog` месозад. */
export function webhookEventNameKey(code: string): string {
  return `integrations.events.${code}.name`;
}

/** Калиди i18n-и номи доира — ҳамон қоидаи `scope_registry`. */
export function integrationScopeNameKey(code: string): string {
  return `integrations.scopes.${code}.name`;
}

/** Калиди i18n-и тавсифи доира. */
export function integrationScopeDescriptionKey(code: string): string {
  return `integrations.scopes.${code}.description`;
}

/**
 * Кодҳои хатои ДОМЕНИИ Phase 12 — блоки
 * `# --- Phase 12: интегратсияҳо ва API ---`-и
 * `backend/apps/common/api/errors.py`, бо ҳамон тартиб.
 */
export const INTEGRATION_ERROR_CODES = [
  "api_key_not_found",
  "api_key_invalid",
  "api_key_expired",
  "api_key_revoked",
  "api_scope_denied",
  "api_scope_unknown",
  "api_rate_limit_exceeded",
  "integration_not_found",
  "integration_disabled",
  "integration_wrong_tenant",
  "integration_stale_version",
  "webhook_not_found",
  "webhook_url_forbidden",
  "webhook_event_unknown",
  "webhook_disabled",
  "webhook_delivery_not_found",
  "webhook_replay_not_allowed",
  "webhook_secret_rotation_failed",
] as const;

export type IntegrationErrorCode = (typeof INTEGRATION_ERROR_CODES)[number];

export function isIntegrationErrorCode(code: string): code is IntegrationErrorCode {
  return (INTEGRATION_ERROR_CODES as readonly string[]).includes(code);
}

/**
 * Сабабҳои `webhook_url_forbidden` — `ssrf.ForbidReason`, бо ҳамон тартиби
 * эълони синф.
 *
 * *** ЧАРО ҲАМААШ, НА ҲАШТИ «МАЪМУЛӢ» ***
 * Дарвоза ҳар яке аз инҳоро бармегардонад ва тартиби санҷиш дар Python қасдан
 * ҷудокунанда аст (`loopback` пеш аз `private_ip`, `link_local` пеш аз
 * `private_ip`). Агар UI танҳо ҳашти маъмулро медонист, боқимонда ба паёми
 * умумии «URL қабул нашуд» меафтод — маҳз он ҷое, ки корбар бояд ФАРҚИ
 * «metadata-и cloud» ва «шабакаи дафтар»-ро бифаҳмад.
 */
export const WEBHOOK_FORBID_REASONS = [
  "url_empty",
  "url_too_long",
  "url_malformed",
  "scheme",
  "userinfo",
  "host_missing",
  "port",
  "dns_failed",
  "loopback",
  "link_local",
  "private_ip",
  "unspecified",
  "multicast",
  "reserved",
  // `100.64.0.0/10` (RFC 6598). Python онро на `is_private` ва на
  // `is_reserved` мешуморад, бинобар ин дарвоза онро ИҶОЗАТ медод — дар ҳоле
  // ки маҳз ҳамин диапазон дар AWS VPC CNI, шабакаи pod-и Kubernetes ва CGNAT
  // шабакаи ДОХИЛӢ аст.
  "shared_address_space",
  // Тӯри охирин: ҳар чизе, ки `is_global` нест ва ба категорияҳои боло
  // намеафтад. Бе он ҳар диапазони нави махсуси IANA хомӯшона мегузашт.
  "not_global",
  "redirect",
] as const;

export type WebhookForbidReason = (typeof WEBHOOK_FORBID_REASONS)[number];

export function isWebhookForbidReason(reason: string): reason is WebhookForbidReason {
  return (WEBHOOK_FORBID_REASONS as readonly string[]).includes(reason);
}

/**
 * `details`-и `422 webhook_url_forbidden`.
 *
 * `field` ҳамеша `"url"` аст (`ssrf._forbid` онро собит мегузорад), вале он
 * ҳамчун сатр эълон мешавад: майдони нав дар оянда мизоҷро нашиканад.
 */
export interface WebhookUrlForbiddenDetail {
  field: string;
  reason: WebhookForbidReason | (string & {});
}

/**
 * `details`-и `422 api_scope_unknown` — `services_api_key.validate_scopes`.
 *
 * `known` реестри ПУРРАи backend аст; UI онро ҳамчун манбаи ҳақиқат мегирад,
 * агар каталоги `GET /scopes/` то ин лаҳза бор нашуда бошад.
 */
export interface ApiScopeUnknownDetail {
  field: string;
  unknown: string[];
  known: string[];
}

/** `details`-и `422 webhook_event_unknown` — `services_webhook.validate_events`. */
export interface WebhookEventUnknownDetail {
  field: string;
  unknown: string[];
}

/**
 * `details`-и `403 api_scope_denied` — `permissions_api.HasApiKeyScope`.
 *
 * Ин хато ба СОҲИБИ калид дар сарҳади БЕРУНӢ мерасад, на ба саҳифаи мо. Тип
 * ҳамоно ин ҷост, зеро саҳифаи ҳуҷҷат маҳз ҳамин сохтро ҳамчун намуна чоп
 * мекунад.
 */
export interface ApiScopeDeniedDetail {
  required_scopes: string[];
  scopes: string[];
}
