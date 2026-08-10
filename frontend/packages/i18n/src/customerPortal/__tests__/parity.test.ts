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
 * Се префикс дорад — ниг. эзоҳи «НОМИ NAMESPACE ≠ ПРЕФИКСИ КАЛИД».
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
  "customerPortal.common.help.title",
  "customerPortal.common.help.text",
  // навигатсияи мобилӣ — 9 бахши қарордоди Phase 9 + номи худи меню
  "customerPortal.nav.label",
  "customerPortal.nav.dashboard",
  "customerPortal.nav.units",
  "customerPortal.nav.contracts",
  "customerPortal.nav.installments",
  "customerPortal.nav.payments",
  "customerPortal.nav.progress",
  "customerPortal.nav.documents",
  "customerPortal.nav.requests",
  "customerPortal.nav.acceptance",
  "customerPortal.nav.profile",
  // саҳифаи «Асосӣ» (ҳоло placeholder)
  "customerPortal.dashboard.title",
  "customerPortal.dashboard.greeting",
  "customerPortal.dashboard.subtitle",
  "customerPortal.dashboard.card.units",
  "customerPortal.dashboard.card.contracts",
  "customerPortal.dashboard.card.payments",
  "customerPortal.dashboard.card.progress",
  "customerPortal.dashboard.card.requests",
  "customerPortal.dashboard.card.acceptance",
  "customerPortal.dashboard.placeholder",
  "customerPortal.dashboard.units.count",
  "customerPortal.dashboard.units.empty",
  "customerPortal.dashboard.units.link",
  // кортҳои МОЛИЯВӢ — рақамҳо аз `GET /portal/balance/` меоянд
  "customerPortal.dashboard.finance.nextDue",
  "customerPortal.dashboard.finance.nextDueNone",
  "customerPortal.dashboard.finance.paid",
  "customerPortal.dashboard.finance.outstanding",
  "customerPortal.dashboard.finance.overdue",
  "customerPortal.dashboard.finance.error",
  "customerPortal.dashboard.finance.link",
  "customerPortal.dashboard.contracts.count",
  "customerPortal.dashboard.contracts.empty",
  "customerPortal.dashboard.contracts.link",
  "customerPortal.dashboard.documents.latest",
  "customerPortal.dashboard.documents.empty",
  "customerPortal.dashboard.documents.link",
  // кортҳои 9.6/9.7 — акнун маълумоти ВОҚЕӢ доранд, на `placeholder`
  "customerPortal.dashboard.progress.latest",
  "customerPortal.dashboard.progress.empty",
  "customerPortal.dashboard.progress.link",
  "customerPortal.dashboard.requests.count",
  "customerPortal.dashboard.requests.empty",
  "customerPortal.dashboard.requests.link",
  "customerPortal.dashboard.requests.new",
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
  // 9 рӯйдоди `EVENT_TITLES`-и backend (9.8/9.9 ҳанӯз намеоянд)
  "customerPortal.notifications.event.portal.contract.available",
  "customerPortal.notifications.event.portal.document.available",
  "customerPortal.notifications.event.portal.installment.due_soon",
  "customerPortal.notifications.event.portal.installment.overdue",
  "customerPortal.notifications.event.portal.payment.confirmed",
  "customerPortal.notifications.event.portal.payment.rejected",
  "customerPortal.notifications.event.portal.progress.updated",
  "customerPortal.notifications.event.portal.request.replied",
  "customerPortal.notifications.event.portal.request.resolved",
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
  ...PROFILE_KEYS,
  ...[...PORTAL_ERROR_CODES, ...SHARED_ERROR_CODES].map(
    (code) => `customerPortal.errors.${code}`
  ),
];

/** Кадом namespace кадом префиксро дорад — санҷиши «дар ҷои худ будан». */
const NAMESPACE_PREFIXES: Record<string, readonly string[]> = {
  common: ["customerPortal.common.", "customerPortal.nav.", "customerPortal.dashboard."],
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
