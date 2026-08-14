// Ёварони муштараки тестҳои МАРКАЗИ ҲУҶҶАТ (Phase 13).
//
// Дубли `client.documents.*` маҳз ҳамон шаклро дорад, ки `createDocumentsApi`
// месозад — методи фаромӯшшуда хатои возеҳ медиҳад, на
// `undefined is not a function` дар мобайни тест.
//
// Дар ин ҷо ҳеҷ дубли `useEntitlements` НЕСТ: маркази ҳуҷҷат гейти план надорад
// ва ба `features/saas` вобаста нест — фарқи ошкор аз Phase 12.

import type { AuthState } from "@buildhub/auth";
import { ApiClientError } from "@buildhub/api-client";
import type {
  ApiError,
  ApprovalDelegation,
  ApprovalInbox,
  ApprovalInboxItem,
  ApprovalKind,
  DocumentExportResult,
  DocumentIndexEntry,
  DocumentKind,
  Membership,
  Paginated,
} from "@buildhub/types";
import { DOCUMENT_EXPORT_TRUNCATION_MARKER } from "@buildhub/types";
import { makeAuthState } from "../../../components/__tests__/_harness/stubs";

// =============================================================================
// 1. Хато
// =============================================================================

export function apiError(
  status: number,
  code: string,
  options: { message?: string; requestId?: string; details?: ApiError["details"] } = {}
): ApiClientError {
  return new ApiClientError(status, {
    code,
    message: options.message ?? code,
    details: options.details ?? null,
    request_id: options.requestId ?? "req-test-1",
  });
}

/** `429` — ҳадди throttle-и ҷустуҷӯ (`document_search`). */
export function throttledError(): ApiClientError {
  return apiError(429, "rate_limited");
}

/** `422 approval_delegation_invalid` бо сабаби мушаххас. */
export function delegationInvalidError(
  reason: string,
  extra: Record<string, unknown> = {}
): ApiClientError {
  return apiError(422, "approval_delegation_invalid", {
    details: { reason, field: "ends_at", ...extra },
  });
}

/** `422 approval_delegation_cycle` бо занҷири ошкор. */
export function delegationCycleError(chain: string[] = ["m-1", "m-2"]): ApiClientError {
  return apiError(422, "approval_delegation_cycle", {
    details: { chain, delegator_id: chain[0] ?? "", delegate_id: chain[1] ?? "" },
  });
}

/** `409 stale_version` — қулфи оптимистии `PATCH /delegations/{id}/`. */
export function staleVersionError(): ApiClientError {
  return apiError(409, "stale_version", { details: { current_version: 7 } });
}

export function paginated<T>(results: T[], count = results.length): Paginated<T> {
  return { count, next: null, previous: null, results };
}

// =============================================================================
// 2. Фабрикаҳо — ҳамаи майдонҳо аз serializer-и ВОҚЕӢ
// =============================================================================

export function makeKind(overrides: Partial<DocumentKind> = {}): DocumentKind {
  const code = overrides.code ?? "unit_document";
  return {
    code,
    label_key: `documents.kinds.${code}.label`,
    module: "properties",
    view_permission: "unit_document.view",
    confidential_permission: "unit_document.view_confidential",
    url_template: "/inventory/units/{owner_id}?doc={id}",
    has_approval: false,
    can_view_confidential: true,
    ...overrides,
  };
}

/**
 * Каталоги хурд — СЕ модул, то гурӯҳбандии филтр воқеан санҷида шавад.
 *
 * `construction_document` қасдан дар каталоги пешфарз аст: ҳар тесте, ки
 * феҳристро мекушояд, бесадо ҳамон навъро низ render мекунад ва регрессияи
 * «маркази нав саҳифаи худро сохт» дар ҳамон ҷо ошкор мешавад.
 */
export function makeKindCatalog(): DocumentKind[] {
  return [
    makeKind({
      code: "construction_document",
      module: "construction",
      view_permission: "construction.view",
      confidential_permission: "construction.approve",
      url_template: "/construction/documents/{id}",
      has_approval: true,
    }),
    makeKind({ code: "quality_certificate", module: "construction", has_approval: false }),
    makeKind({ code: "unit_document", module: "properties" }),
    makeKind({
      code: "supplier_contract",
      module: "procurement",
      view_permission: "procurement.view",
      confidential_permission: null,
      url_template: "/procurement/suppliers/{owner_id}/contracts/{id}",
    }),
  ];
}

export function makeEntry(overrides: Partial<DocumentIndexEntry> = {}): DocumentIndexEntry {
  const kind = overrides.kind ?? "unit_document";
  return {
    id: "idx-1",
    kind,
    label_key: `documents.kinds.${kind}.label`,
    object_id: "obj-1",
    module: "properties",
    title: "Шартномаи объекти 705",
    number: "UD-705",
    filename: "scan_001.pdf",
    owner_id: "own-1",
    owner_label: "Объект 705",
    status: "active",
    document_date: "2026-08-01",
    is_confidential: false,
    file_id: "file-1",
    url: "/inventory/units/own-1?doc=obj-1",
    indexed_at: "2026-08-13T09:00:00Z",
    ...overrides,
  };
}

export function makeApprovalKind(overrides: Partial<ApprovalKind> = {}): ApprovalKind {
  const code = overrides.code ?? "purchase_request";
  return {
    code,
    label_key: `documents.approvals.${code}.label`,
    module: "procurement",
    source: "engine",
    supports_delegation: true,
    view_permission: "procurement.view",
    decide_permission: "procurement.approve",
    decisions: ["approved", "rejected"],
    needs_expected_version: false,
    can_view: true,
    can_decide: true,
    ...overrides,
  };
}

/**
 * Каталоги хурди навъҳои САБАД — ҳамон тартиби backend.
 *
 * Аввал навъҳои ДЕЛЕГАТСИЯДОР, сипас ду навъи домен бо
 * `supports_delegation: false` (`approval_kind_catalog` маҳз ҳамин тавр
 * мураттаб мекунад). Ҳар тесте, ки формаи делегатсияро мекушояд, бесадо
 * ҳолати «ғайрифаъол»-ро низ render мекунад ва регрессия дар ҳамон ҷо ошкор
 * мешавад.
 */
export function makeApprovalKindCatalog(): ApprovalKind[] {
  return [
    makeApprovalKind({ code: "purchase_request" }),
    makeApprovalKind({
      code: "vendor_invoice",
      module: "finance",
      view_permission: "finance.view",
      decide_permission: "finance.approve_invoice",
      // Корбар ин навъро НАМЕБИНАД — вале он аз каталог берун намешавад.
      can_view: false,
      can_decide: false,
    }),
    makeApprovalKind({
      code: "construction_document",
      module: "construction",
      source: "construction",
      supports_delegation: false,
      view_permission: "construction.view",
      decide_permission: "construction.approve",
      needs_expected_version: true,
    }),
    makeApprovalKind({
      code: "customer_contract",
      module: "portal",
      source: "portal",
      supports_delegation: false,
      view_permission: "customers.view",
      decide_permission: "customers.manage_contracts",
    }),
  ];
}

/** `422 approval_delegation_invalid` бо `reason: "not_delegatable"`. */
export function notDelegatableError(
  blocked: string[] = ["construction_document"],
  allowed: string[] = ["purchase_request"]
): ApiClientError {
  return apiError(422, "approval_delegation_invalid", {
    details: {
      reason: "not_delegatable",
      field: "document_types",
      not_delegatable: blocked,
      delegatable: allowed,
    },
  });
}

/**
 * Натиҷаи содирот — ҳамон шакли `parseExport`.
 *
 * `truncated` ду канали ошкорро якбора месозад: маркер дар МАЗМУН ва
 * сарлавҳаҳо. `headersVisible: false` ҳолати cross-origin-ро тақлид мекунад,
 * ки дар он `CORS_EXPOSE_HEADERS` набудани сарлавҳаро маънӣ мекунад.
 */
export function makeExportResult(
  options: { truncated?: boolean; headersVisible?: boolean } = {}
): DocumentExportResult {
  const { truncated = false, headersVisible = true } = options;
  // `﻿` — BOM, ки backend бо `utf-8-sig` мегузорад (Excel дар Windows бе
  // он матни кириллиро вайрон мекунад). Дар fixture он ошкоро навишта мешавад,
  // то тест ҳамон шакли ВОҚЕИИ файлро бубинад.
  const header =
    '﻿"kind","title","number","module","owner","document_date","is_confidential","status","url"\r\n';
  const row =
    '"unit_document","Акт","UD-1","properties","Объект","2026-08-01","False","active","/x"\r\n';
  const marker =
    `"${DOCUMENT_EXPORT_TRUNCATION_MARKER}",` +
    '"Содирот бурида шуд: 1 сатр аз 5.","1/5","","","","","",""\r\n';
  return {
    content: truncated ? header + row + marker : header + row,
    filename: "documents-demo-20260814-090000.csv",
    rows: headersVisible ? 1 : null,
    total: headersVisible ? (truncated ? 5 : 1) : null,
    rowLimit: headersVisible ? (truncated ? 1 : 50000) : null,
    headerTruncated: headersVisible ? truncated : null,
    markerTruncated: truncated,
    markerRows: truncated ? 1 : null,
    markerTotal: truncated ? 5 : null,
  };
}

export function makeInboxItem(overrides: Partial<ApprovalInboxItem> = {}): ApprovalInboxItem {
  const kind = overrides.kind ?? "purchase_request";
  return {
    kind,
    label_key: `documents.approvals.${kind}.label`,
    module: "procurement",
    document_id: "doc-1",
    title: "Дархости харид PR-100",
    number: "PR-100",
    requested_at: "2026-08-10T09:00:00Z",
    requested_by: { user_id: "u-1", display_name: "Аҳмад Раҳимов" },
    amount: "12500.00",
    currency: "TJS",
    project_id: null,
    status: "submitted",
    step_sequence: 1,
    url: "/procurement/requests/doc-1",
    on_behalf_of: null,
    overdue: false,
    can_decide: true,
    available_decisions: ["approved", "rejected"],
    needs_expected_version: false,
    row_version: 3,
    decision_endpoint: `/api/v1/documents/approvals/${kind}/doc-1/decide/`,
    ...overrides,
  };
}

export function makeInbox(items: ApprovalInboxItem[]): ApprovalInbox {
  const counts: Record<string, number> = {};
  for (const item of items) counts[item.module] = (counts[item.module] ?? 0) + 1;
  return {
    generated_at: "2026-08-14T09:00:00Z",
    count: items.length,
    counts_by_module: counts,
    items,
  };
}

export function makeDelegation(
  overrides: Partial<ApprovalDelegation> = {}
): ApprovalDelegation {
  return {
    id: "del-1",
    delegator: { membership_id: "m-1", user_id: "u-1", display_name: "Аҳмад Раҳимов" },
    delegate: { membership_id: "m-2", user_id: "u-2", display_name: "Сафар Ҷӯраев" },
    starts_at: "2026-08-10T00:00:00Z",
    ends_at: "2026-08-20T00:00:00Z",
    document_types: [],
    reason: "рухсатӣ",
    is_active: true,
    is_live: true,
    revoked_at: null,
    row_version: 4,
    created_at: "2026-08-01T10:00:00Z",
    updated_at: "2026-08-01T10:00:00Z",
    ...overrides,
  };
}

export function makeMembership(overrides: Partial<Membership> = {}): Membership {
  return {
    id: "m-1",
    user: { id: "u-1", email: "ahmad@demo.local", full_name: "Аҳмад Раҳимов" },
    branch: null,
    status: "active",
    job_title: "",
    roles: [],
    joined_at: null,
    suspended_at: null,
    created_at: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

// =============================================================================
// 3. `AuthState` бо домени `documents`
// =============================================================================

/** Танҳо ҳамон қисми `client.documents`, ки саҳифаҳо даъват мекунанд. */
export interface DocumentsClientStub {
  registry?: {
    kinds?: () => Promise<DocumentKind[]>;
    list?: (params?: unknown) => Promise<Paginated<DocumentIndexEntry>>;
    search?: (params: unknown) => Promise<Paginated<DocumentIndexEntry>>;
    export?: (params?: unknown) => Promise<DocumentExportResult>;
  };
  approvals?: {
    kinds?: () => Promise<ApprovalKind[]>;
    inbox?: (params?: unknown) => Promise<ApprovalInbox>;
    decide?: (
      kind: string,
      documentId: string,
      body: unknown,
      key?: string
    ) => Promise<unknown>;
  };
  delegations?: {
    list?: (params?: unknown) => Promise<Paginated<ApprovalDelegation>>;
    get?: (id: string) => Promise<ApprovalDelegation>;
    create?: (body: unknown, key?: string) => Promise<ApprovalDelegation>;
    update?: (id: string, body: unknown) => Promise<ApprovalDelegation>;
    revoke?: (id: string, body?: unknown, key?: string) => Promise<ApprovalDelegation>;
    remove?: (id: string, body?: unknown) => Promise<void>;
  };
}

export interface DocumentsAuthOptions {
  permissions?: readonly string[];
  documents?: DocumentsClientStub;
  /** `client.memberships()` — интихобкунандаи делегат онро мехонад. */
  memberships?: () => Promise<Paginated<Membership>>;
  /** Корбари ҶОРӢ — барои пешфарзи «делегатор = ман». */
  currentUserId?: string;
}

/** `AuthState` бо `client.documents`-и дубл. */
export function makeDocumentsAuth(options: DocumentsAuthOptions = {}): AuthState {
  const {
    permissions = [],
    documents = {},
    memberships = async () => paginated<Membership>([makeMembership()]),
    currentUserId = "u-1",
  } = options;
  const base = makeAuthState({ permissions });
  // Каталогҳо (`registry.kinds`, `approvals.kinds`) пешфарзи ошкор мегиранд.
  //
  // *** ЧАРО МАҲЗ ОНҲО ***
  // Қоидаи умумии дублҳо «методи эълоннашуда бояд хатои возеҳ диҳад» аст ва он
  // бетағйир мемонад барои амалҳо (`list`, `decide`, `create`). Вале ду каталог
  // инфрасохторанд: ҳар саҳифаи домен онҳоро мехонад ва такрори дастии онҳо дар
  // бист тест ҳеҷ регрессияро намегирифт — танҳо садо илова мекард. Тесте, ки
  // маҳз каталогро месанҷад, онро ОШКОРО иваз мекунад.
  const documentsWithCatalogs: DocumentsClientStub = {
    ...documents,
    registry: { kinds: async () => makeKindCatalog(), ...documents.registry },
    approvals: { kinds: async () => makeApprovalKindCatalog(), ...documents.approvals },
  };
  return {
    ...base,
    me: {
      user: { id: currentUserId, email: "ahmad@demo.local", full_name: "Аҳмад Раҳимов" },
      companies: [],
    } as unknown as AuthState["me"],
    client: {
      documents: documentsWithCatalogs,
      memberships,
    } as unknown as AuthState["client"],
  };
}

/** Ҳамаи панҷ иҷозати модул — барои тестҳое, ки гейтро намесанҷанд. */
export const ALL_DOCUMENT_PERMISSIONS = [
  "document.register_view",
  "document.search",
  "approval.inbox_view",
  "approval.delegate_manage",
  "approval.delegate_for_others",
  "document.export",
] as const;
