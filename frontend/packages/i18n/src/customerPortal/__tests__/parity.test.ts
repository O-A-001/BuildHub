import { describe, expect, it } from "vitest";

import { DOMAIN_DICTIONARIES, LOCALES, translate, type Locale } from "../../index";
import {
  customerPortalErrorMessage,
  customerPortalMessages,
  customerPortalNamespaces,
  mergeCustomerPortalNamespaces,
} from "../index";
import type { CustomerPortalNamespace } from "../types";

// ============================================================================
// Ҳамаи рӯйхатҳои зер ДАСТӢ навишта шудаанд (дарси Phase 4.5): агар онҳо аз
// худи луғат сохта мешуданд, тест ҳамеша сабз мешуд ва калиди фаромӯшшударо
// ҳеҷ гоҳ ошкор намекард. Сарчашмаи ҳар рӯйхат нишон дода шудааст.
// ============================================================================

/**
 * 32 коди хатои домении портали муштарӣ.
 * Сарчашма: `backend/apps/common/api/errors.py`, блоки
 * «Phase 9: customer portal» — ТАРТИБ ҳамон тартиби Python аст.
 * Ҳамин рӯйхат дар `api-client/src/customerPortal/__tests__/contract.test.ts`
 * бо худи Python дуҷониба муқоиса мешавад.
 */
const PORTAL_ERROR_CODES = [
  "customer_not_found",
  "customer_portal_disabled",
  "customer_invitation_invalid",
  "customer_invitation_expired",
  "customer_property_not_found",
  "customer_property_access_denied",
  "customer_contract_not_found",
  "customer_contract_not_available",
  "installment_plan_not_found",
  "installment_schedule_invalid",
  "installment_already_paid",
  "installment_overpayment",
  "customer_payment_not_found",
  "customer_payment_invalid",
  "customer_payment_already_reversed",
  "payment_proof_invalid",
  "customer_document_not_found",
  "customer_request_not_found",
  "customer_request_transition_invalid",
  "handover_not_ready",
  "handover_not_found",
  "handover_transition_invalid",
  "warranty_expired",
  "warranty_request_invalid",
  "customer_wrong_tenant",
  "customer_stale_version",
  "customer_access_denied",
  "customer_already_active",
  "customer_plan_not_editable",
  "customer_progress_not_published",
  "customer_handover_already_accepted",
  "customer_request_rate_limited",
];

/** Кодҳои умумии транспорт, ки ҳар экрани портал мебинад. */
const SHARED_ERROR_CODES = [
  "stale_version",
  "expected_version_required",
  "invalid_expected_version",
  "cross_tenant_reference",
  "invalid_state_transition",
  "business_rule_violation",
  "conflict",
  "validation_error",
  "permission_denied",
  "not_found",
  "internal_error",
  "rate_limited",
  "rate_limit_exceeded",
  "idempotency_in_progress",
  "immutable_record",
  "unknown",
];

/**
 * Калидҳои namespace-и `common` (сарчашма: `../common.ts`).
 *
 * ДУ префикс дорад — `customerPortal.common.` ва `customerPortal.nav.`.
 * Префикси сеюм (`customerPortal.dashboard.`) дар мавҷи 9.9 ба namespace-и
 * ХУДАШ кӯчид: саҳифаи «Асосӣ» дигар placeholder нест, балки экрани пурраи
 * домен аст.
 */
const COMMON_KEYS = [
  "customerPortal.common.appName",
  "customerPortal.common.appSubtitle",
  "customerPortal.common.action.retry",
  "customerPortal.common.action.refresh",
  "customerPortal.common.action.back",
  "customerPortal.common.action.close",
  "customerPortal.common.action.logout",
  "customerPortal.common.action.save",
  "customerPortal.common.action.details",
  "customerPortal.common.state.loading",
  "customerPortal.common.state.empty",
  "customerPortal.common.state.error",
  "customerPortal.common.state.comingSoon",
  "customerPortal.common.value.none",
  "customerPortal.common.value.squareMeters",
  "customerPortal.common.language.label",
  "customerPortal.common.language.tg",
  "customerPortal.common.language.ru",
  "customerPortal.common.language.en",
  // Забон дар профили СЕРВЕР нигоҳ дошта мешавад, бинобар ин интихоб
  // метавонад ноком шавад — ва он гоҳ харидор сабабро мебинад, на танҳо
  // интихобкунаки «баргаштаистода».
  "customerPortal.common.language.saveFailed",
  "customerPortal.common.help.title",
  "customerPortal.common.help.text",
  // навигатсияи мобилӣ — 11 бахши қарордоди Phase 9 + номи худи меню.
  // Банди ягонаи «Қабул» ба ДУ банд тақсим шуд: раванди супоридан ва
  // кафолати баъдӣ ду ҷараёни ГУНОГУНи харидоранд ва дар як экран ҷамъ
  // кардани онҳо саволи «кафолати ман кай тамом мешавад»-ро пинҳон мекард.
  "customerPortal.nav.label",
  "customerPortal.nav.dashboard",
  "customerPortal.nav.units",
  "customerPortal.nav.contracts",
  "customerPortal.nav.installments",
  "customerPortal.nav.payments",
  "customerPortal.nav.progress",
  "customerPortal.nav.documents",
  "customerPortal.nav.requests",
  "customerPortal.nav.handover",
  "customerPortal.nav.warranty",
  "customerPortal.nav.profile",
];

/**
 * Калидҳои namespace-и `properties` (сарчашма: `../properties.ts`).
 *
 * Ҳолатҳо ва нақшҳо ЯК ба ЯК ба `PropertyLinkStatus`/`PropertyRole`-и
 * `backend/apps/portal/models_property.py` мувофиқанд. Ҳамон рӯйхат дар
 * `api-client/src/customerPortal/__tests__/contract.test.ts` бо худи Python
 * муқоиса мешавад — агар backend ҳолати нав илова кунад, он тест сурх
 * мешавад ва ҳамин ҷо низ бояд матни нав пайдо шавад.
 */
const PROPERTIES_KEYS = [
  "customerPortal.properties.title",
  "customerPortal.properties.subtitle",
  "customerPortal.properties.empty",
  "customerPortal.properties.error",
  "customerPortal.properties.open",
  "customerPortal.properties.field.project",
  "customerPortal.properties.field.building",
  "customerPortal.properties.field.address",
  "customerPortal.properties.field.floor",
  "customerPortal.properties.field.unit",
  "customerPortal.properties.field.rooms",
  "customerPortal.properties.field.totalArea",
  "customerPortal.properties.field.livingArea",
  "customerPortal.properties.field.finishing",
  "customerPortal.properties.field.role",
  "customerPortal.properties.field.share",
  "customerPortal.properties.field.status",
  "customerPortal.properties.field.startedAt",
  "customerPortal.properties.plan.title",
  "customerPortal.properties.plan.alt",
  "customerPortal.properties.plan.missing",
  "customerPortal.properties.detail.title",
  "customerPortal.properties.detail.error",
  "customerPortal.properties.section.contract",
  "customerPortal.properties.section.finance",
  "customerPortal.properties.section.progress",
  "customerPortal.properties.section.handover",
  "customerPortal.properties.section.pending",
  "customerPortal.properties.contract.empty",
  "customerPortal.properties.contract.error",
  // 7 ҳолати `PropertyLinkStatus`
  "customerPortal.properties.status.reserved",
  "customerPortal.properties.status.contract_pending",
  "customerPortal.properties.status.contracted",
  "customerPortal.properties.status.active",
  "customerPortal.properties.status.handover_pending",
  "customerPortal.properties.status.handed_over",
  "customerPortal.properties.status.cancelled",
  // 4 нақши `PropertyRole`
  "customerPortal.properties.role.buyer",
  "customerPortal.properties.role.co_buyer",
  "customerPortal.properties.role.authorized_person",
  "customerPortal.properties.role.future_owner",
];

/**
 * Калидҳои namespace-и `contracts` (сарчашма: `../contracts.ts`).
 *
 * Навъҳо ва ҳолатҳо ЯК ба ЯК ба `CustomerContractType`/
 * `CustomerContractStatus`/`ContractPartyRole`-и
 * `backend/apps/portal/models_contract.py` мувофиқанд — ҳамон рӯйхат дар
 * `api-client/src/customerPortal/__tests__/contract.test.ts` бо худи Python
 * муқоиса мешавад.
 */
const CONTRACTS_KEYS = [
  "customerPortal.contracts.title",
  "customerPortal.contracts.subtitle",
  "customerPortal.contracts.empty",
  "customerPortal.contracts.error",
  "customerPortal.contracts.open",
  "customerPortal.contracts.detail.title",
  "customerPortal.contracts.detail.error",
  "customerPortal.contracts.field.number",
  "customerPortal.contracts.field.externalNumber",
  "customerPortal.contracts.field.type",
  "customerPortal.contracts.field.status",
  "customerPortal.contracts.field.value",
  "customerPortal.contracts.field.signedDate",
  "customerPortal.contracts.field.effectiveDate",
  "customerPortal.contracts.field.version",
  "customerPortal.contracts.field.unit",
  "customerPortal.contracts.field.project",
  "customerPortal.contracts.parties.title",
  "customerPortal.contracts.parties.empty",
  // 5 нақши `ContractPartyRole`
  "customerPortal.contracts.party.buyer",
  "customerPortal.contracts.party.co_buyer",
  "customerPortal.contracts.party.seller",
  "customerPortal.contracts.party.guarantor",
  "customerPortal.contracts.party.representative",
  "customerPortal.contracts.documents.title",
  "customerPortal.contracts.documents.empty",
  "customerPortal.contracts.documents.count",
  // 6 навъи `CustomerContractType`
  "customerPortal.contracts.type.reservation_agreement",
  "customerPortal.contracts.type.sale_contract",
  "customerPortal.contracts.type.installment_agreement",
  "customerPortal.contracts.type.handover_agreement",
  "customerPortal.contracts.type.addendum",
  "customerPortal.contracts.type.other",
  // 9 ҳолати `CustomerContractStatus`
  "customerPortal.contracts.status.draft",
  "customerPortal.contracts.status.prepared",
  "customerPortal.contracts.status.sent_to_customer",
  "customerPortal.contracts.status.awaiting_signature",
  "customerPortal.contracts.status.signed",
  "customerPortal.contracts.status.active",
  "customerPortal.contracts.status.completed",
  "customerPortal.contracts.status.cancelled",
  "customerPortal.contracts.status.superseded",
];

/** Калидҳои namespace-и `documents` (сарчашма: `../documents.ts`). */
const DOCUMENTS_KEYS = [
  "customerPortal.documents.title",
  "customerPortal.documents.subtitle",
  "customerPortal.documents.empty",
  "customerPortal.documents.error",
  "customerPortal.documents.download",
  "customerPortal.documents.downloading",
  "customerPortal.documents.downloadError",
  "customerPortal.documents.downloadHint",
  "customerPortal.documents.field.title",
  "customerPortal.documents.field.type",
  "customerPortal.documents.field.issuedAt",
  "customerPortal.documents.field.createdAt",
  "customerPortal.documents.field.size",
  // 10 навъи `CustomerDocumentType`
  "customerPortal.documents.type.contract",
  "customerPortal.documents.type.addendum",
  "customerPortal.documents.type.payment_schedule",
  "customerPortal.documents.type.receipt",
  "customerPortal.documents.type.floor_plan",
  "customerPortal.documents.type.handover_act",
  "customerPortal.documents.type.technical_passport",
  "customerPortal.documents.type.certificate",
  "customerPortal.documents.type.warranty",
  "customerPortal.documents.type.other",
  // 3 ҳолати `DocumentVisibility`
  "customerPortal.documents.visibility.internal",
  "customerPortal.documents.visibility.customer_visible",
  "customerPortal.documents.visibility.customer_required",
];

/**
 * Калидҳои namespace-и `installments` (сарчашма: `../installments.ts`).
 *
 * Ҳамаи барчаспҳои `summary.*` танҳо МАТНанд — рақамро сервер медиҳад (§42).
 */
const INSTALLMENTS_KEYS = [
  "customerPortal.installments.title",
  "customerPortal.installments.subtitle",
  "customerPortal.installments.empty",
  "customerPortal.installments.error",
  "customerPortal.installments.summary.title",
  "customerPortal.installments.summary.hint",
  "customerPortal.installments.summary.contractValue",
  "customerPortal.installments.summary.downPayment",
  "customerPortal.installments.summary.paid",
  "customerPortal.installments.summary.outstanding",
  "customerPortal.installments.summary.overdue",
  "customerPortal.installments.summary.nextDue",
  "customerPortal.installments.summary.nextDueAmount",
  "customerPortal.installments.summary.nextDueNone",
  "customerPortal.installments.summary.error",
  "customerPortal.installments.plan.title",
  "customerPortal.installments.plan.number",
  "customerPortal.installments.plan.status",
  "customerPortal.installments.plan.frequency",
  "customerPortal.installments.plan.start",
  "customerPortal.installments.plan.end",
  "customerPortal.installments.plan.unit",
  "customerPortal.installments.plan.project",
  "customerPortal.installments.plan.itemsCount",
  "customerPortal.installments.schedule.title",
  "customerPortal.installments.schedule.caption",
  "customerPortal.installments.schedule.sequence",
  "customerPortal.installments.schedule.dueDate",
  "customerPortal.installments.schedule.amount",
  "customerPortal.installments.schedule.paid",
  "customerPortal.installments.schedule.outstanding",
  "customerPortal.installments.schedule.status",
  "customerPortal.installments.schedule.empty",
  "customerPortal.installments.schedule.overdueMark",
  // 6 ҳолати `InstallmentItemStatus`
  "customerPortal.installments.status.upcoming",
  "customerPortal.installments.status.due",
  "customerPortal.installments.status.partially_paid",
  "customerPortal.installments.status.paid",
  "customerPortal.installments.status.overdue",
  "customerPortal.installments.status.cancelled",
  // 5 ҳолати `InstallmentPlanStatus`
  "customerPortal.installments.planStatus.draft",
  "customerPortal.installments.planStatus.active",
  "customerPortal.installments.planStatus.completed",
  "customerPortal.installments.planStatus.cancelled",
  "customerPortal.installments.planStatus.restructured",
  // 3 қимати `InstallmentFrequency`
  "customerPortal.installments.frequency.monthly",
  "customerPortal.installments.frequency.quarterly",
  "customerPortal.installments.frequency.custom",
  // 6 қимати `InstallmentAdjustmentKind` — сарчашма:
  // `backend/apps/portal/models_installment.py:322`. Онҳо аз майдони `kind`-и
  // `POST …/installment-plans/{id}/adjust` меоянд ва дар таърихи нақша
  // мемонанд, яъне ба экрани ПУЛИ муштарӣ мебароянд.
  "customerPortal.installments.adjustmentKind.due_date_shift",
  "customerPortal.installments.adjustmentKind.amount_change",
  "customerPortal.installments.adjustmentKind.fee_waiver",
  "customerPortal.installments.adjustmentKind.discount",
  "customerPortal.installments.adjustmentKind.write_off",
  "customerPortal.installments.adjustmentKind.other",
];

/**
 * Калидҳои namespace-и `payments` (сарчашма: `../payments.ts`).
 * Се префикс дорад — ниг. эзоҳи «НОМИ NAMESPACE ≠ ПРЕФИКСИ КАЛИД».
 */
const PAYMENTS_KEYS = [
  "customerPortal.payments.title",
  "customerPortal.payments.subtitle",
  "customerPortal.payments.empty",
  "customerPortal.payments.error",
  "customerPortal.payments.field.number",
  "customerPortal.payments.field.date",
  "customerPortal.payments.field.amount",
  "customerPortal.payments.field.method",
  "customerPortal.payments.field.status",
  "customerPortal.payments.field.confirmedAt",
  // 4 ҳолати `CustomerPaymentStatus`
  "customerPortal.payments.status.pending",
  "customerPortal.payments.status.confirmed",
  "customerPortal.payments.status.rejected",
  "customerPortal.payments.status.reversed",
  // 4 усули `CustomerPaymentMethod`
  "customerPortal.payments.method.bank_transfer",
  "customerPortal.payments.method.cash",
  "customerPortal.payments.method.card_manual",
  "customerPortal.payments.method.other",
  // расид (саҳифаи чоп)
  "customerPortal.receipts.action",
  "customerPortal.receipts.title",
  "customerPortal.receipts.subtitle",
  "customerPortal.receipts.print",
  "customerPortal.receipts.error",
  "customerPortal.receipts.number",
  "customerPortal.receipts.issuedAt",
  "customerPortal.receipts.paymentNumber",
  "customerPortal.receipts.paymentDate",
  "customerPortal.receipts.amount",
  "customerPortal.receipts.method",
  "customerPortal.receipts.customerNumber",
  "customerPortal.receipts.property",
  "customerPortal.receipts.allocations",
  "customerPortal.receipts.allocation.plan",
  "customerPortal.receipts.allocation.sequence",
  "customerPortal.receipts.allocation.dueDate",
  "customerPortal.receipts.allocation.amount",
  "customerPortal.receipts.allocation.empty",
  "customerPortal.receipts.notFiscal",
  // далели пардохт (ЯГОНА амали навиштани муштарӣ)
  "customerPortal.proofs.title",
  "customerPortal.proofs.subtitle",
  "customerPortal.proofs.action",
  "customerPortal.proofs.empty",
  "customerPortal.proofs.error",
  "customerPortal.proofs.field.file",
  "customerPortal.proofs.field.amount",
  "customerPortal.proofs.field.paidAt",
  "customerPortal.proofs.field.status",
  "customerPortal.proofs.field.createdAt",
  "customerPortal.proofs.field.reviewNote",
  "customerPortal.proofs.submit",
  "customerPortal.proofs.submitting",
  "customerPortal.proofs.success",
  "customerPortal.proofs.error.required",
  "customerPortal.proofs.error.upload",
  "customerPortal.proofs.error.failed",
  "customerPortal.proofs.hint",
  // 4 ҳолати `PaymentProofStatus`
  "customerPortal.proofs.status.submitted",
  "customerPortal.proofs.status.under_review",
  "customerPortal.proofs.status.accepted",
  "customerPortal.proofs.status.rejected",
];

/**
 * Калидҳои namespace-и `progress` (сарчашма: `../progress.ts`).
 *
 * ҲЕҶ калиди `status.*` ин ҷо НЕСТ ва ин ҚАСДАН аст: барои муштарӣ танҳо
 * нашри `published` вуҷуд дорад (`CUSTOMER_VISIBLE_PUBLICATION_STATUSES` дар
 * backend як элемент дорад). Матни ҳолате, ки ҳеҷ гоҳ намоиш дода намешавад,
 * як роҳи иловагии ошкор шудани маълумоти дохилӣ мебуд.
 */
const PROGRESS_KEYS = [
  "customerPortal.progress.title",
  "customerPortal.progress.subtitle",
  "customerPortal.progress.empty",
  "customerPortal.progress.error",
  "customerPortal.progress.open",
  "customerPortal.progress.latest",
  "customerPortal.progress.hint",
  "customerPortal.progress.detail.title",
  "customerPortal.progress.detail.error",
  "customerPortal.progress.field.period",
  "customerPortal.progress.field.stage",
  "customerPortal.progress.field.asOf",
  "customerPortal.progress.field.publishedAt",
  "customerPortal.progress.field.project",
  "customerPortal.progress.field.building",
  "customerPortal.progress.field.percent",
  "customerPortal.progress.field.buildingPercent",
  "customerPortal.progress.field.forecastMonth",
  "customerPortal.progress.forecast.hint",
  "customerPortal.progress.milestones.title",
  "customerPortal.progress.milestones.empty",
  "customerPortal.progress.photos.title",
  "customerPortal.progress.photos.empty",
  "customerPortal.progress.photos.alt",
  "customerPortal.progress.property.title",
  "customerPortal.progress.property.empty",
  "customerPortal.progress.property.error",
];

/**
 * Калидҳои namespace-и `requests` (сарчашма: `../requests.ts`).
 *
 * Навъҳо, дараҷаҳо ва ҳолатҳо ЯК ба ЯК ба `CustomerRequestType`/
 * `CustomerRequestPriority`/`CustomerRequestStatus`-и
 * `backend/apps/portal/models_request.py` мувофиқанд — ҳамон рӯйхат дар
 * `api-client/src/customerPortal/__tests__/contract.test.ts` бо худи Python
 * муқоиса мешавад.
 */
const REQUESTS_KEYS = [
  "customerPortal.requests.title",
  "customerPortal.requests.subtitle",
  "customerPortal.requests.empty",
  "customerPortal.requests.error",
  "customerPortal.requests.open",
  "customerPortal.requests.new",
  "customerPortal.requests.unread",
  "customerPortal.requests.closed",
  "customerPortal.requests.detail.title",
  "customerPortal.requests.detail.error",
  "customerPortal.requests.field.number",
  "customerPortal.requests.field.subject",
  "customerPortal.requests.field.type",
  "customerPortal.requests.field.priority",
  "customerPortal.requests.field.status",
  "customerPortal.requests.field.createdAt",
  "customerPortal.requests.field.lastMessageAt",
  "customerPortal.requests.field.resolvedAt",
  "customerPortal.requests.field.unit",
  "customerPortal.requests.field.description",
  // форма
  "customerPortal.requests.form.title",
  "customerPortal.requests.form.hint",
  "customerPortal.requests.form.subject",
  "customerPortal.requests.form.description",
  "customerPortal.requests.form.type",
  "customerPortal.requests.form.priority",
  "customerPortal.requests.form.property",
  "customerPortal.requests.form.propertyNone",
  "customerPortal.requests.form.submit",
  "customerPortal.requests.form.submitting",
  "customerPortal.requests.form.success",
  "customerPortal.requests.form.error.required",
  "customerPortal.requests.form.error.failed",
  // 429 матни ХУДРО дорад — «хатои номаълум» ин ҷо мамнӯъ аст
  "customerPortal.requests.form.error.rateLimited",
  // мукотиба
  "customerPortal.requests.messages.title",
  "customerPortal.requests.messages.empty",
  "customerPortal.requests.messages.error",
  "customerPortal.requests.messages.you",
  "customerPortal.requests.messages.company",
  "customerPortal.requests.messages.system",
  "customerPortal.requests.messages.new",
  "customerPortal.requests.messages.placeholder",
  "customerPortal.requests.messages.send",
  "customerPortal.requests.messages.sending",
  "customerPortal.requests.messages.error.required",
  "customerPortal.requests.messages.error.failed",
  "customerPortal.requests.messages.attach",
  "customerPortal.requests.messages.attachments",
  "customerPortal.requests.messages.uploading",
  "customerPortal.requests.messages.error.upload",
  // бекор кардан
  "customerPortal.requests.cancel.action",
  "customerPortal.requests.cancel.reason",
  "customerPortal.requests.cancel.submit",
  "customerPortal.requests.cancel.submitting",
  "customerPortal.requests.cancel.error.required",
  "customerPortal.requests.cancel.error.failed",
  "customerPortal.requests.cancel.unavailable",
  // 9 навъи `CustomerRequestType`
  "customerPortal.requests.type.general",
  "customerPortal.requests.type.document_request",
  "customerPortal.requests.type.payment_question",
  "customerPortal.requests.type.contract_question",
  "customerPortal.requests.type.property_question",
  "customerPortal.requests.type.handover_question",
  "customerPortal.requests.type.defect_warranty",
  "customerPortal.requests.type.appointment",
  "customerPortal.requests.type.other",
  // 4 дараҷаи `CustomerRequestPriority`
  "customerPortal.requests.priority.low",
  "customerPortal.requests.priority.normal",
  "customerPortal.requests.priority.high",
  "customerPortal.requests.priority.urgent",
  // 6 ҳолати `CustomerRequestStatus`
  "customerPortal.requests.status.open",
  "customerPortal.requests.status.in_progress",
  "customerPortal.requests.status.waiting_customer",
  "customerPortal.requests.status.resolved",
  "customerPortal.requests.status.closed",
  "customerPortal.requests.status.cancelled",
];

/**
 * Калидҳои namespace-и `notifications` (сарчашма: `../notifications.ts`).
 *
 * `event.*` рӯйдодҳои `portal/events.py`-ро мепӯшонанд. Сервер `title`-ро ба
 * ЯК забон нигоҳ медорад, бинобар ин экран аз рӯи КОДи `type` тарҷума
 * мекунад; агар код нашиносад, `title`-и сервер намоиш дода мешавад — коди
 * хом ҳеҷ гоҳ.
 */
const NOTIFICATIONS_KEYS = [
  "customerPortal.notifications.title",
  "customerPortal.notifications.subtitle",
  "customerPortal.notifications.empty",
  "customerPortal.notifications.error",
  "customerPortal.notifications.nav",
  "customerPortal.notifications.unread",
  "customerPortal.notifications.readAll",
  "customerPortal.notifications.readAllDone",
  "customerPortal.notifications.readAllError",
  "customerPortal.notifications.markRead",
  "customerPortal.notifications.field.createdAt",
  // 12 рӯйдоди `events.py`-и backend (`EVENTS` — манбаи ЯГОНА)
  "customerPortal.notifications.event.portal.contract.available",
  "customerPortal.notifications.event.portal.document.available",
  "customerPortal.notifications.event.portal.installment.due_soon",
  "customerPortal.notifications.event.portal.installment.overdue",
  "customerPortal.notifications.event.portal.payment.confirmed",
  "customerPortal.notifications.event.portal.payment.rejected",
  "customerPortal.notifications.event.portal.progress.updated",
  "customerPortal.notifications.event.portal.request.replied",
  "customerPortal.notifications.event.portal.request.resolved",
  // 3 рӯйдоди НАВИ 9.8 (`events.py`: `HANDOVER_EVENTS`, `WARRANTY_EVENTS`)
  "customerPortal.notifications.event.portal.handover.scheduled",
  "customerPortal.notifications.event.portal.handover.ready",
  "customerPortal.notifications.event.portal.warranty.updated",
];

/**
 * Калидҳои namespace-и `handover` (сарчашма: `../handover.ts`).
 *
 * Ҳолатҳо, натиҷаҳо ва навъҳо ЯК ба ЯК ба `HandoverStatus`/
 * `HandoverAppointmentStatus`/`HandoverChecklistItemResult`/
 * `HandoverDocumentType`/`HandoverDefectReporter`-и
 * `backend/apps/portal/models_handover.py` мувофиқанд — ҳамон рӯйхат дар
 * `api-client/src/customerPortal/__tests__/contract.test.ts` бо худи Python
 * муқоиса мешавад.
 *
 * *** ЧАРО `blocker.*` ҲАСТ, ГАРЧАНДЕ САРҲАДИ МУШТАРӢ КОДРО НАМЕДИҲАД ***
 * `evaluate_handover_readiness` ҳар blocker-ро ҳамчун `{code, message}`
 * месозад ва `message` барои КОРМАНД навишта шудааст. Портал танҳо ШУМОРАи
 * blocker-ҳоро мегирад, вале худи КОДҲО дар домен вуҷуд доранд (мизи кории
 * корманд `readiness/`-ро мехонад). Ин луғат ЯГОНА сарчашмаи матн барои он
 * кодҳост — то ҳеҷ экран `payment_overdue`-ро ҳамчун код нанависад (§96).
 */
const HANDOVER_KEYS = [
  "customerPortal.handover.title",
  "customerPortal.handover.subtitle",
  "customerPortal.handover.empty",
  "customerPortal.handover.error",
  "customerPortal.handover.open",
  "customerPortal.handover.detail.title",
  "customerPortal.handover.detail.error",
  "customerPortal.handover.field.number",
  "customerPortal.handover.field.status",
  "customerPortal.handover.field.unit",
  "customerPortal.handover.field.project",
  "customerPortal.handover.field.createdAt",
  "customerPortal.handover.field.acceptedAt",
  "customerPortal.handover.field.completedAt",
  "customerPortal.handover.readiness.title",
  "customerPortal.handover.readiness.ready",
  "customerPortal.handover.readiness.notReady",
  "customerPortal.handover.readiness.blockers",
  "customerPortal.handover.readiness.hint",
  "customerPortal.handover.appointment.title",
  "customerPortal.handover.appointment.none",
  "customerPortal.handover.appointment.date",
  "customerPortal.handover.appointment.location",
  "customerPortal.handover.appointment.status",
  "customerPortal.handover.checklist.title",
  "customerPortal.handover.checklist.empty",
  "customerPortal.handover.checklist.reading",
  "customerPortal.handover.defects.title",
  "customerPortal.handover.defects.empty",
  "customerPortal.handover.defects.open",
  "customerPortal.handover.defects.closed",
  "customerPortal.handover.defects.reportedBy",
  "customerPortal.handover.documents.title",
  "customerPortal.handover.documents.empty",
  "customerPortal.handover.documents.hint",
  "customerPortal.handover.accept.action",
  "customerPortal.handover.accept.title",
  "customerPortal.handover.accept.hint",
  "customerPortal.handover.accept.note",
  "customerPortal.handover.accept.confirm",
  "customerPortal.handover.accept.cancel",
  "customerPortal.handover.accept.submitting",
  "customerPortal.handover.accept.success",
  "customerPortal.handover.accept.already",
  "customerPortal.handover.accept.unavailable",
  "customerPortal.handover.accept.error.failed",
  "customerPortal.handover.accepted.customer",
  "customerPortal.handover.accepted.staff",
  "customerPortal.handover.property.empty",
  "customerPortal.handover.property.error",
  "customerPortal.handover.status.not_ready",
  "customerPortal.handover.status.preparing",
  "customerPortal.handover.status.ready",
  "customerPortal.handover.status.scheduled",
  "customerPortal.handover.status.inspection_in_progress",
  "customerPortal.handover.status.issues_found",
  "customerPortal.handover.status.awaiting_resolution",
  "customerPortal.handover.status.ready_for_acceptance",
  "customerPortal.handover.status.accepted",
  "customerPortal.handover.status.completed",
  "customerPortal.handover.status.cancelled",
  "customerPortal.handover.appointmentStatus.proposed",
  "customerPortal.handover.appointmentStatus.confirmed",
  "customerPortal.handover.appointmentStatus.rescheduled",
  "customerPortal.handover.appointmentStatus.completed",
  "customerPortal.handover.appointmentStatus.cancelled",
  "customerPortal.handover.result.pending",
  "customerPortal.handover.result.ok",
  "customerPortal.handover.result.issue",
  "customerPortal.handover.result.not_applicable",
  "customerPortal.handover.documentType.handover_act",
  "customerPortal.handover.documentType.keys_receipt",
  "customerPortal.handover.documentType.technical_passport",
  "customerPortal.handover.documentType.meter_readings",
  "customerPortal.handover.documentType.warranty",
  "customerPortal.handover.documentType.other",
  "customerPortal.handover.reporter.customer",
  "customerPortal.handover.reporter.staff",
  "customerPortal.handover.blocker.contract_missing",
  "customerPortal.handover.blocker.payment_outstanding",
  "customerPortal.handover.blocker.payment_overdue",
  "customerPortal.handover.blocker.construction_not_ready",
  "customerPortal.handover.blocker.documents_missing",
  "customerPortal.handover.blocker.open_defects",
];

/**
 * Калидҳои namespace-и `warranty` (сарчашма: `../warranty.ts`).
 *
 * Категорияҳо, ҳолатҳо ва навъҳо ЯК ба ЯК ба `WarrantyRequestCategory`/
 * `WarrantyRequestStatus`/`WarrantyType`-и
 * `backend/apps/portal/models_warranty.py` мувофиқанд.
 *
 * `timeline.*` аз САНАҲОи ХУДИ даъво сохта мешавад, на аз
 * `/customers/warranty-requests/{id}/history/`: он роҳи КОРМАНД аст ва
 * `reason`-и он метавонад матни дохилӣ дошта бошад.
 */
const WARRANTY_KEYS = [
  "customerPortal.warranty.title",
  "customerPortal.warranty.subtitle",
  "customerPortal.warranty.empty",
  "customerPortal.warranty.error",
  "customerPortal.warranty.open",
  "customerPortal.warranty.new",
  "customerPortal.warranty.detail.title",
  "customerPortal.warranty.detail.error",
  "customerPortal.warranty.field.number",
  "customerPortal.warranty.field.category",
  "customerPortal.warranty.field.description",
  "customerPortal.warranty.field.location",
  "customerPortal.warranty.field.status",
  "customerPortal.warranty.field.createdAt",
  "customerPortal.warranty.field.scheduledAt",
  "customerPortal.warranty.field.resolvedAt",
  "customerPortal.warranty.field.rejectReason",
  "customerPortal.warranty.periods.title",
  "customerPortal.warranty.periods.empty",
  "customerPortal.warranty.periods.error",
  "customerPortal.warranty.periods.range",
  "customerPortal.warranty.periods.active",
  "customerPortal.warranty.periods.expired",
  "customerPortal.warranty.periods.terms",
  "customerPortal.warranty.form.title",
  "customerPortal.warranty.form.hint",
  "customerPortal.warranty.form.property",
  "customerPortal.warranty.form.category",
  "customerPortal.warranty.form.description",
  "customerPortal.warranty.form.location",
  "customerPortal.warranty.form.contact",
  "customerPortal.warranty.form.photo",
  "customerPortal.warranty.form.photoHint",
  "customerPortal.warranty.form.submit",
  "customerPortal.warranty.form.submitting",
  "customerPortal.warranty.form.uploading",
  "customerPortal.warranty.form.success",
  "customerPortal.warranty.form.error.required",
  "customerPortal.warranty.form.error.failed",
  "customerPortal.warranty.form.error.expired",
  "customerPortal.warranty.form.error.notHandedOver",
  "customerPortal.warranty.form.error.upload",
  "customerPortal.warranty.timeline.title",
  "customerPortal.warranty.timeline.created",
  "customerPortal.warranty.timeline.scheduled",
  "customerPortal.warranty.timeline.resolved",
  "customerPortal.warranty.timeline.hint",
  "customerPortal.warranty.evidence.title",
  "customerPortal.warranty.evidence.add",
  "customerPortal.warranty.evidence.hint",
  "customerPortal.warranty.evidence.uploading",
  "customerPortal.warranty.evidence.success",
  "customerPortal.warranty.evidence.error.failed",
  "customerPortal.warranty.evidence.unavailable",
  "customerPortal.warranty.category.plumbing",
  "customerPortal.warranty.category.electrical",
  "customerPortal.warranty.category.heating",
  "customerPortal.warranty.category.waterproofing",
  "customerPortal.warranty.category.finishing",
  "customerPortal.warranty.category.joinery",
  "customerPortal.warranty.category.facade",
  "customerPortal.warranty.category.structural",
  "customerPortal.warranty.category.equipment",
  "customerPortal.warranty.category.other",
  "customerPortal.warranty.status.submitted",
  "customerPortal.warranty.status.under_review",
  "customerPortal.warranty.status.accepted",
  "customerPortal.warranty.status.rejected",
  "customerPortal.warranty.status.scheduled",
  "customerPortal.warranty.status.in_progress",
  "customerPortal.warranty.status.resolved",
  "customerPortal.warranty.status.closed",
  "customerPortal.warranty.type.structure",
  "customerPortal.warranty.type.finishing",
  "customerPortal.warranty.type.engineering",
  "customerPortal.warranty.type.equipment",
  "customerPortal.warranty.type.other",
];

/**
 * Калидҳои namespace-и `dashboard` (сарчашма: `../dashboard.ts`).
 *
 * Ҳамаи рақамҳо аз `GET /portal/dashboard/` меоянд — ин ҷо ТАНҲО барчасп
 * аст ва ҳеҷ ҷумла рақамро дар худ надорад (§42). Калидҳои `contracts.*` ва
 * `placeholder`, ки то мавҷи 9.9 дар `common` буданд, БАРОВАРДА шуданд:
 * ҷавоби backend блоки шартнома надорад ва матни бе маълумот танҳо як ҷои
 * дигари гумроҳ кардани харидор мебуд.
 */
const DASHBOARD_KEYS = [
  "customerPortal.dashboard.title",
  "customerPortal.dashboard.greeting",
  "customerPortal.dashboard.subtitle",
  "customerPortal.dashboard.error",
  "customerPortal.dashboard.card.units",
  "customerPortal.dashboard.card.progress",
  "customerPortal.dashboard.card.documents",
  "customerPortal.dashboard.card.requests",
  "customerPortal.dashboard.card.acceptance",
  "customerPortal.dashboard.units.primary",
  "customerPortal.dashboard.units.count",
  "customerPortal.dashboard.units.empty",
  "customerPortal.dashboard.units.link",
  "customerPortal.dashboard.finance.nextDue",
  "customerPortal.dashboard.finance.nextDueNone",
  "customerPortal.dashboard.finance.paid",
  "customerPortal.dashboard.finance.outstanding",
  "customerPortal.dashboard.finance.overdue",
  "customerPortal.dashboard.finance.link",
  "customerPortal.dashboard.documents.latest",
  "customerPortal.dashboard.documents.empty",
  "customerPortal.dashboard.documents.link",
  "customerPortal.dashboard.documents.requiresAction",
  "customerPortal.dashboard.progress.latest",
  "customerPortal.dashboard.progress.percent",
  "customerPortal.dashboard.progress.empty",
  "customerPortal.dashboard.progress.link",
  "customerPortal.dashboard.requests.count",
  "customerPortal.dashboard.requests.unread",
  "customerPortal.dashboard.requests.empty",
  "customerPortal.dashboard.requests.link",
  "customerPortal.dashboard.requests.new",
  "customerPortal.dashboard.acceptance.empty",
  "customerPortal.dashboard.acceptance.status",
  "customerPortal.dashboard.acceptance.ready",
  "customerPortal.dashboard.acceptance.notReady",
  "customerPortal.dashboard.acceptance.appointment",
  "customerPortal.dashboard.acceptance.link",
];

/** Калидҳои namespace-и `profile` (сарчашма: `../profile.ts`). */
const PROFILE_KEYS = [
  "customerPortal.profile.title",
  "customerPortal.profile.subtitle",
  "customerPortal.profile.customerNumber",
  "customerPortal.profile.name",
  "customerPortal.profile.properties",
  "customerPortal.profile.language",
  "customerPortal.profile.languageHint",
  "customerPortal.profile.notifications.title",
  "customerPortal.profile.notifications.hint",
  "customerPortal.profile.notifications.inApp",
  "customerPortal.profile.notifications.email",
  "customerPortal.profile.notifications.sms",
  // Огоҳии ростқавлона: «дар кабинет» хомӯш аст, хабарҳо ин ҷо пайдо
  // намешаванд. Ниг. `ProfileSettings` ва `Notification.hidden_in_app`.
  "customerPortal.profile.notifications.inAppOffHint",
  "customerPortal.profile.save",
  "customerPortal.profile.saving",
  "customerPortal.profile.saved",
  "customerPortal.profile.error",
  "customerPortal.settings.title",
  "customerPortal.settings.subtitle",
];

/** Калидҳои namespace-и `auth` (сарчашма: `../auth.ts`). */
const AUTH_KEYS = [
  "customerPortal.auth.login.title",
  "customerPortal.auth.login.subtitle",
  "customerPortal.auth.login.identifier",
  "customerPortal.auth.login.identifierHint",
  "customerPortal.auth.login.password",
  "customerPortal.auth.login.submit",
  "customerPortal.auth.login.submitting",
  "customerPortal.auth.login.error.required",
  "customerPortal.auth.login.error.failed",
  // Барқарорсозии парол (Phase 16): истиноди саҳифаи вуруд + ду зинаи ҷараён.
  "customerPortal.auth.login.forgotPassword",
  "customerPortal.auth.reset.request.title",
  "customerPortal.auth.reset.request.subtitle",
  "customerPortal.auth.reset.request.email",
  "customerPortal.auth.reset.request.emailHint",
  "customerPortal.auth.reset.request.submit",
  "customerPortal.auth.reset.request.submitting",
  "customerPortal.auth.reset.request.sent",
  "customerPortal.auth.reset.request.error.required",
  "customerPortal.auth.reset.request.error.rateLimited",
  "customerPortal.auth.reset.request.error.failed",
  "customerPortal.auth.reset.confirm.title",
  "customerPortal.auth.reset.confirm.subtitle",
  "customerPortal.auth.reset.confirm.password",
  "customerPortal.auth.reset.confirm.passwordConfirm",
  "customerPortal.auth.reset.confirm.submit",
  "customerPortal.auth.reset.confirm.submitting",
  "customerPortal.auth.reset.confirm.success",
  "customerPortal.auth.reset.confirm.error.required",
  "customerPortal.auth.reset.confirm.error.mismatch",
  "customerPortal.auth.reset.confirm.error.missingLink",
  "customerPortal.auth.reset.confirm.error.linkInvalid",
  "customerPortal.auth.reset.confirm.error.linkExpired",
  "customerPortal.auth.reset.confirm.error.linkBlocked",
  "customerPortal.auth.reset.confirm.error.weakPassword",
  "customerPortal.auth.reset.confirm.error.rateLimited",
  "customerPortal.auth.reset.confirm.error.failed",
  "customerPortal.auth.reset.backToLogin",
  "customerPortal.auth.activate.title",
  "customerPortal.auth.activate.subtitle",
  "customerPortal.auth.activate.password",
  "customerPortal.auth.activate.passwordConfirm",
  "customerPortal.auth.activate.submit",
  "customerPortal.auth.activate.submitting",
  "customerPortal.auth.activate.error.missingToken",
  "customerPortal.auth.activate.error.required",
  "customerPortal.auth.activate.error.mismatch",
  "customerPortal.auth.activate.error.failed",
  "customerPortal.auth.activate.success",
  "customerPortal.auth.session.restoring",
  "customerPortal.auth.session.expired",
  "customerPortal.auth.logout.action",
];

/** Ҳамаи калидҳои интизоршаванда (ҳамаи namespace-ҳо + кодҳои хато). */
const ALL_EXPECTED_KEYS = [
  ...COMMON_KEYS,
  ...AUTH_KEYS,
  ...PROPERTIES_KEYS,
  ...CONTRACTS_KEYS,
  ...DOCUMENTS_KEYS,
  ...INSTALLMENTS_KEYS,
  ...PAYMENTS_KEYS,
  ...PROGRESS_KEYS,
  ...REQUESTS_KEYS,
  ...NOTIFICATIONS_KEYS,
  ...HANDOVER_KEYS,
  ...WARRANTY_KEYS,
  ...DASHBOARD_KEYS,
  ...PROFILE_KEYS,
  ...[...PORTAL_ERROR_CODES, ...SHARED_ERROR_CODES].map(
    (code) => `customerPortal.errors.${code}`
  ),
];

/** Кадом namespace кадом префиксро дорад — санҷиши «дар ҷои худ будан». */
const NAMESPACE_PREFIXES: Record<string, readonly string[]> = {
  common: ["customerPortal.common.", "customerPortal.nav."],
  auth: ["customerPortal.auth."],
  properties: ["customerPortal.properties."],
  contracts: ["customerPortal.contracts."],
  documents: ["customerPortal.documents."],
  installments: ["customerPortal.installments."],
  // Се префикс: таърих, расид ва далел — як ҷараёни корбар.
  payments: [
    "customerPortal.payments.",
    "customerPortal.receipts.",
    "customerPortal.proofs.",
  ],
  progress: ["customerPortal.progress."],
  requests: ["customerPortal.requests."],
  notifications: ["customerPortal.notifications."],
  handover: ["customerPortal.handover."],
  warranty: ["customerPortal.warranty."],
  dashboard: ["customerPortal.dashboard."],
  profile: ["customerPortal.profile.", "customerPortal.settings."],
  errors: ["customerPortal.errors."],
};

describe("customer portal dictionary parity", () => {
  it("has exactly 32 domain error codes", () => {
    expect(PORTAL_ERROR_CODES).toHaveLength(32);
    expect(new Set(PORTAL_ERROR_CODES).size).toBe(32);
  });

  it("defines every expected key in every locale", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const key of ALL_EXPECTED_KEYS) {
        if (customerPortalMessages[locale][key] === undefined) missing.push(`${locale}: ${key}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("defines no key beyond the expected list", () => {
    const known = new Set(ALL_EXPECTED_KEYS);
    const unexpected: string[] = [];
    for (const locale of LOCALES) {
      for (const key of Object.keys(customerPortalMessages[locale])) {
        if (!known.has(key)) unexpected.push(`${locale}: ${key}`);
      }
    }
    expect(unexpected).toEqual([]);
  });

  it("keeps tg/ru/en key sets identical", () => {
    const tgKeys = Object.keys(customerPortalMessages.tg).sort();
    for (const locale of ["ru", "en"] as Locale[]) {
      expect(Object.keys(customerPortalMessages[locale]).sort()).toEqual(tgKeys);
    }
  });

  it("prefixes every key with customerPortal.", () => {
    const wrong: string[] = [];
    for (const locale of LOCALES) {
      for (const key of Object.keys(customerPortalMessages[locale])) {
        if (!key.startsWith("customerPortal.")) wrong.push(`${locale}: ${key}`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it("leaves no message empty in any locale", () => {
    const empty: string[] = [];
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(customerPortalMessages[locale])) {
        if (value.trim() === "") empty.push(`${locale}: ${key}`);
      }
    }
    expect(empty).toEqual([]);
  });

  it("keeps every key inside the namespace that owns it", () => {
    const owners = new Map(customerPortalNamespaces);
    const wrong: string[] = [];
    for (const [name, prefixes] of Object.entries(NAMESPACE_PREFIXES)) {
      const namespace = owners.get(name);
      if (namespace === undefined) {
        wrong.push(`namespace «${name}» нест`);
        continue;
      }
      for (const key of Object.keys(namespace.tg)) {
        if (!prefixes.some((prefix) => key.startsWith(prefix))) wrong.push(`${name}: ${key}`);
      }
    }
    expect(wrong).toEqual([]);
  });
});

describe("customer portal namespace merge", () => {
  it("throws on a duplicate key instead of silently overwriting", () => {
    const clashing: CustomerPortalNamespace = {
      tg: { "customerPortal.common.appName": "дубл" },
      ru: { "customerPortal.common.appName": "дубль" },
      en: { "customerPortal.common.appName": "dup" },
    };
    expect(() =>
      mergeCustomerPortalNamespaces([...customerPortalNamespaces, ["clash", clashing]], "tg")
    ).toThrow(/customerPortal\.common\.appName/);
  });
});

describe("customer portal error messages", () => {
  it("gives every code its own message in every locale", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const code of [...PORTAL_ERROR_CODES, ...SHARED_ERROR_CODES]) {
        if (customerPortalMessages[locale][`customerPortal.errors.${code}`] === undefined) {
          missing.push(`${locale}: ${code}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("never reuses the unknown message for a known code", () => {
    const generic: string[] = [];
    for (const locale of LOCALES) {
      const unknown = customerPortalMessages[locale]["customerPortal.errors.unknown"];
      for (const code of PORTAL_ERROR_CODES) {
        if (customerPortalErrorMessage(locale, code) === unknown) generic.push(`${locale}: ${code}`);
      }
    }
    expect(generic).toEqual([]);
  });

  it("falls back to the unknown message for an unmapped code", () => {
    expect(customerPortalErrorMessage("tg", "totally_unknown_code")).toBe(
      customerPortalMessages.tg["customerPortal.errors.unknown"]
    );
  });

  it("prefers an explicit fallback over the unknown message", () => {
    expect(customerPortalErrorMessage("ru", "totally_unknown_code", "backend text")).toBe(
      "backend text"
    );
  });
});

describe("customer portal wiring", () => {
  // Бе ин сатр `translate()` калиди хомро бармегардонд ва ҳар матни портал
  // ба корбар ҳамчун `customerPortal.nav.units` намоён мешуд — маҳз ҳамин
  // тавр `publicContent` ва `officeSettings` як бор берун монданд.
  it("registers customerPortal in DOMAIN_DICTIONARIES", () => {
    expect(DOMAIN_DICTIONARIES.map(([name]) => name)).toContain("customerPortal");
  });

  it("routes every portal key through translate()", () => {
    const unreachable: string[] = [];
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(customerPortalMessages[locale])) {
        if (translate(locale, key) !== value) unreachable.push(`${locale}: ${key}`);
      }
    }
    expect(unreachable).toEqual([]);
  });
});
