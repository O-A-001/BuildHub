// ТЕСТИ ҚАРОРДОД: типҳо, роҳҳо, реестрҳо ва кодҳои хатои МАРКАЗИ ҲУҶҶАТ бо
// BACKEND як хел мебошанд (Phase 13).
//
// Ҳамон услуби `integrations/__tests__/contract.test.ts`: ҳар рӯйхат ЛИТЕРАЛИ
// МУСТАҚИЛ аст ва ду бор муқоиса мешавад —
//   1. литерал == манбаи ВОҚЕИИ Python (backend drift);
//   2. литерал == собити `@buildhub/types` (frontend drift).
// Файлҳои Python ҳамчун МАТН хонда мешаванд (бе иҷро, бе Python) — CI-и
// frontend Django надорад ва `registry.py` ҳангоми import 25 моделро бор
// мекунад.
//
// *** ГЕЙТИ ХОСИ ИН ДОМЕН: 25 НАВЪ ***
// Маркази ҳуҷҷат қабати ФЕДЕРАТСИЯ аст ва арзиши он маҳз дар ПУРРАГӢ мебошад:
// як навъи фаромӯшшуда маънои онро дорад, ки як гурӯҳи ҳуҷҷат аз феҳристи
// «ягона» бесадо берун мемонад ва ҳеҷ кас инро намебинад — на корбар (ӯ
// намедонад, ки чӣ гум аст), на тест (ҳарду тараф сабзанд).

import { describe, expect, it } from "vitest";

import {
  APPROVAL_INBOX_DECISIONS,
  APPROVAL_KIND_CODES,
  APPROVAL_KIND_SOURCES,
  DOCUMENT_ERROR_CODES,
  DOCUMENT_EXPORT_COLUMNS,
  DOCUMENT_EXPORT_HEADERS,
  DOCUMENT_EXPORT_TRUNCATION_MARKER,
  DOCUMENT_KIND_CODES,
  DOCUMENT_MODULES,
  approvalKindLabelKey,
  documentKindLabelKey,
} from "@buildhub/types";

import {
  backendFile,
  clientFile,
  commonApiFile,
  declaredPaths,
  documentKindCodes,
  documentModules,
  errorCodesAfter,
  inboxKindCodes,
  interfaceKeys,
  modelSerializerFields,
  readSource,
  serializerFields,
  typesFile,
  withoutPythonComments,
} from "./backendSource";
import { join } from "node:path";
import { REPO_ROOT } from "../../construction/__tests__/backendSource";
import { isExportTruncated, exportHeadersVisible, parseExport } from "../registry";

// =============================================================================
// Манбаъҳо
// =============================================================================

const REGISTRY = backendFile("registry.py");
const URLS = backendFile("urls.py");
const VIEWS = backendFile("views.py");
const VIEWS_INBOX = backendFile("views_inbox.py");
const SERIALIZERS = withoutPythonComments(backendFile("serializers.py"));
const SERIALIZERS_INBOX = withoutPythonComments(backendFile("serializers_inbox.py"));
const SERVICES_INBOX = backendFile("services_inbox.py");
const SERVICES_DELEGATION = backendFile("services_delegation.py");
const SERVICES_EXPORT = backendFile("services_export.py");
const SERVICES_APPROVALS = readSource(
  join(REPO_ROOT, "backend", "apps", "procurement", "services_approvals.py")
);
const ERRORS = commonApiFile("errors.py");

const TYPES = [
  typesFile("common.ts"),
  typesFile("registry.ts"),
  typesFile("approval.ts"),
].join("\n");

const CLIENT_HTTP = clientFile("http.ts");
const CLIENT_REGISTRY = clientFile("registry.ts");
const CLIENT_APPROVALS = clientFile("approvals.ts");
const CLIENT_DELEGATIONS = clientFile("delegations.ts");

// =============================================================================
// 1. Реестри 25 навъ
// =============================================================================

describe("қарордоди реестри навъҳо", () => {
  it("литерали мизоҷ АЙНАН 27 навъ дорад ва такрор надорад", () => {
    // 25 → 27 дар Phase 18: замимаҳои корношоямии таҷҳизот ва қабули мол дар
    // Phase 15 сохта шуданд, вале ба реестр нарасиданд ва
    // `test_every_file_fk_is_registered_or_excluded`-и backend онҳоро гирифт.
    expect(DOCUMENT_KIND_CODES).toHaveLength(27);
    expect(new Set(DOCUMENT_KIND_CODES).size).toBe(27);
  });

  it("рӯйхат ва ТАРТИБи он бо `registry.py::_KINDS` мувофиқ аст", () => {
    // Тартиб низ санҷида мешавад: он дар backend маънои НАМОИШ дорад ва UI
    // гурӯҳҳои филтрро маҳз аз рӯи он месозад.
    expect([...DOCUMENT_KIND_CODES]).toEqual(documentKindCodes(REGISTRY));
  });

  it("модулҳо бо тартиби эълони реестр мувофиқанд", () => {
    expect([...DOCUMENT_MODULES]).toEqual(documentModules(REGISTRY));
  });

  it("ҳар навъи реестр ба ЯКЕ аз модулҳои эълоншуда тааллуқ дорад", () => {
    const known = new Set<string>(DOCUMENT_MODULES);
    expect(documentModules(REGISTRY).filter((module) => !known.has(module))).toEqual([]);
  });

  it("қоидаи `label_key` ҳамон қоидаи `registry._kind` аст", () => {
    // Python: `label_key=f"{_LABEL_PREFIX}{code}.label"` бо
    // `_LABEL_PREFIX = "documents.kinds."`.
    expect(REGISTRY).toContain('_LABEL_PREFIX: Final = "documents.kinds."');
    expect(REGISTRY).toContain('label_key=f"{_LABEL_PREFIX}{code}.label"');
    expect(documentKindLabelKey("unit_document")).toBe("documents.kinds.unit_document.label");
  });

  it("қоидаи `label_key`-и САБАД ҷудост ва бо `services_inbox` мувофиқ аст", () => {
    expect(SERVICES_INBOX).toContain('_LABEL_PREFIX: Final = "documents.approvals."');
    expect(approvalKindLabelKey("purchase_request")).toBe(
      "documents.approvals.purchase_request.label"
    );
  });

  it("`construction_document` дар реестр ҳаст ва ба саҳифаи ДОМЕН мебарад", () => {
    // Маркази нав саҳифаи детали худро НАМЕСОЗАД — ин қарори меъморист.
    expect(DOCUMENT_KIND_CODES).toContain("construction_document");
    expect(REGISTRY).toContain('url_template="/construction/documents/{id}"');
  });
});

// =============================================================================
// 2. Роҳҳо
// =============================================================================

describe("қарордоди роҳҳо", () => {
  const paths = declaredPaths(URLS);

  it("ҳар роҳи эълоншудаи backend дар мизоҷ ҳаст", () => {
    expect(paths).toEqual([
      "kinds/",
      "search/",
      "export/",
      "approval-kinds/",
      "delegations/",
      "delegations/<uuid:pk>/",
      "delegations/<uuid:pk>/revoke/",
      "approvals/inbox/",
      "approvals/<str:kind>/<uuid:document_id>/decide/",
      "",
    ]);
  });

  it("роҳҳои СОБИТ ПЕШ аз роҳи холӣ меистанд", () => {
    // Доми Phase 4/5: роҳи «холӣ» дар боло `kinds`-ро ҳамчун `pk` мехонд.
    expect(paths[paths.length - 1]).toBe("");
  });

  it("решаи мизоҷ ва ҳар зерроҳ бо `/` тамом мешаванд", () => {
    const roots = Array.from(CLIENT_HTTP.matchAll(/^export const DOCUMENTS_\w+ = ([^;]+);$/gm)).map(
      (match) => match[1] ?? ""
    );
    expect(roots.length).toBeGreaterThan(0);
    // `DOCUMENTS_IDEMPOTENCY_HEADER` сарлавҳа аст, на роҳ — истисно.
    for (const literal of roots) {
      if (literal.includes("Idempotency-Key")) continue;
      expect(literal.trimEnd().endsWith('/"') || literal.trimEnd().endsWith("/`")).toBe(true);
    }
  });

  it("роҳҳои мизоҷ ба роҳҳои backend мувофиқанд", () => {
    expect(CLIENT_HTTP).toContain('export const DOCUMENTS_ROOT = "/documents/";');
    expect(CLIENT_HTTP).toContain("${DOCUMENTS_ROOT}kinds/");
    expect(CLIENT_HTTP).toContain("${DOCUMENTS_ROOT}search/");
    expect(CLIENT_HTTP).toContain("${DOCUMENTS_ROOT}delegations/");
    expect(CLIENT_HTTP).toContain("${DOCUMENTS_ROOT}approvals/inbox/");
    expect(CLIENT_HTTP).toContain("${DOCUMENTS_ROOT}export/");
    expect(CLIENT_HTTP).toContain("${DOCUMENTS_ROOT}approval-kinds/");
    expect(CLIENT_DELEGATIONS).toContain("revoke/");
    expect(CLIENT_APPROVALS).toContain("/decide/");
  });

  it("феҳрист ва каталог ду методи ГУНОГУНи транспорт мегиранд", () => {
    // `kinds/` массиви оддӣ медиҳад (`APIView`) — `getList` дар он ҷо
    // `data.results`-и ҳамеша `undefined` медод.
    expect(CLIENT_REGISTRY).toContain("http.get<DocumentKind[]>(DOCUMENTS_KINDS_ROOT)");
    expect(CLIENT_REGISTRY).toContain("http.getList<DocumentIndexEntry>(DOCUMENTS_ROOT");
    expect(CLIENT_APPROVALS).toContain("http.get<ApprovalInbox>(DOCUMENTS_APPROVALS_INBOX_ROOT");
  });
});

// =============================================================================
// 3. Иҷозатҳо
// =============================================================================

describe("қарордоди иҷозат", () => {
  it("иҷозатҳои сарҳад ҳамонанд, ки backend эълон мекунад", () => {
    expect(VIEWS).toContain('VIEW_PERMISSION = "document.register_view"');
    expect(VIEWS).toContain('SEARCH_PERMISSION = "document.search"');
    expect(VIEWS_INBOX).toContain('INBOX_PERMISSION = "approval.inbox_view"');
    expect(SERVICES_DELEGATION).toContain('MANAGE_PERMISSION: Final = "approval.delegate_manage"');
    expect(SERVICES_DELEGATION).toContain(
      'FOR_OTHERS_PERMISSION: Final = "approval.delegate_for_others"'
    );
  });

  // ҲАР ДУ санҷиши поён рӯи КОДи иҷроӣ мераванд, на рӯи матни файл: docstring-и
  // ҳарду view маҳз шарҳ медиҳад, ЧАРО `RequiresFeature` ва
  // `allow_customer_membership` нестанд — ва ҷустуҷӯи сода дар матн айнан ҳамон
  // шарҳро ҳамчун «васл» мехонд.
  const assigns = (source: string, name: string): boolean =>
    new RegExp(`^\\s*${name}\\s*(?::[^=]+)?=`, "m").test(source);

  it("маркази ҳуҷҷат гейти МОДУЛ надорад, вале СОДИРОТ дорад", () => {
    // ХОНИШ рӯи ҲАМАИ модулҳо кор мекунад; бастани он ба як имконият маънои
    // «бе плани сохтмон ҳуҷҷатҳои CRM-ро ҳам намебинӣ»-ро медошт.
    expect(assigns(VIEWS, "required_feature")).toBe(false);
    expect(assigns(VIEWS_INBOX, "required_feature")).toBe(false);

    // Пештар ин ҷо `not.toContain("from apps.subscriptions")` буд — санҷиши
    // сатрии дағал ҳамчун ивазкунандаи «гейти план нест». Он дарвозаи
    // СОДИРОТро низ мегирифт, ки қасдан илова шуд: `exports` имконияти
    // ҷудогонаи фурӯхташаванда аст (`starter` онро надорад), дар ҳоле ки
    // ХОНДАНИ феҳрист кушода мемонад.
    //
    // Ҳоло қарордод ошкоро сабт мешавад, на бо набудани як сатри import.
    expect(VIEWS).toContain("@require_feature_gate(Feature.EXPORTS)");
    const exportGates = VIEWS.match(/@require_feature_gate\(/g) ?? [];
    expect(exportGates).toHaveLength(1);
  });

  it("узвияти МУШТАРӢ ба маркази ҳуҷҷат роҳ надорад", () => {
    expect(assigns(VIEWS, "allow_customer_membership")).toBe(false);
    expect(assigns(VIEWS_INBOX, "allow_customer_membership")).toBe(false);
  });
});

// =============================================================================
// 4. Майдонҳои ҷавоб
// =============================================================================

describe("қарордоди майдонҳо", () => {
  it("`DocumentKind` айнан майдонҳои `DocumentKindSerializer`-ро дорад", () => {
    expect(interfaceKeys(TYPES, "DocumentKind").sort()).toEqual(
      serializerFields(SERIALIZERS, "DocumentKindSerializer").sort()
    );
  });

  it("`DocumentIndexEntry` айнан майдонҳои `Meta.fields`-ро дорад", () => {
    expect(interfaceKeys(TYPES, "DocumentIndexEntry").sort()).toEqual(
      modelSerializerFields(SERIALIZERS, "DocumentIndexEntrySerializer").sort()
    );
  });

  it("`ApprovalDelegation` айнан майдонҳои serializer-и хонишро дорад", () => {
    expect(interfaceKeys(TYPES, "ApprovalDelegation").sort()).toEqual(
      modelSerializerFields(SERIALIZERS_INBOX, "ApprovalDelegationSerializer").sort()
    );
  });

  it("`ApprovalInboxItem` айнан майдонҳои serializer-и банди сабадро дорад", () => {
    // `on_behalf_of = _MembershipRefSerializer(...)` бо ЗЕРХАТ оғоз мешавад ва
    // таҳлилгари муштарак онро намебинад (он `serializers.` ё синфи бо ҲАРФИ
    // КАЛОН интизор аст). Ба ҷои «сустар кардани» таҳлилгари ҳамаи доменҳо, ин
    // ЯК истиснои ошкор ин ҷо сабт мешавад — ва он худаш санҷида мешавад:
    // сатри serializer бояд ВОҚЕАН чунин бошад.
    expect(SERIALIZERS_INBOX).toContain("on_behalf_of = _MembershipRefSerializer(");
    const fromBackend = [
      ...serializerFields(SERIALIZERS_INBOX, "ApprovalInboxItemSerializer"),
      "on_behalf_of",
    ];
    expect(interfaceKeys(TYPES, "ApprovalInboxItem").sort()).toEqual(fromBackend.sort());
  });

  it("`ApprovalInbox` айнан майдонҳои лифофаро дорад", () => {
    expect(interfaceKeys(TYPES, "ApprovalInbox").sort()).toEqual(
      serializerFields(SERIALIZERS_INBOX, "ApprovalInboxSerializer").sort()
    );
  });

  it("баданҳои навиштан бо serializer-ҳои воридот мувофиқанд", () => {
    expect(interfaceKeys(TYPES, "ApprovalDelegationCreateBody").sort()).toEqual(
      serializerFields(SERIALIZERS_INBOX, "ApprovalDelegationCreateSerializer").sort()
    );
    expect(interfaceKeys(TYPES, "ApprovalDelegationUpdateBody").sort()).toEqual(
      serializerFields(SERIALIZERS_INBOX, "ApprovalDelegationUpdateSerializer").sort()
    );
    expect(interfaceKeys(TYPES, "ApprovalDelegationRevokeBody").sort()).toEqual(
      serializerFields(SERIALIZERS_INBOX, "ApprovalDelegationRevokeSerializer").sort()
    );
    expect(interfaceKeys(TYPES, "ApprovalDecideBody").sort()).toEqual(
      serializerFields(SERIALIZERS_INBOX, "ApprovalDecideSerializer").sort()
    );
  });

  it("`expected_version` дар `PATCH` ҲАТМИСТ ва дар `revoke` ихтиёрӣ", () => {
    // Ин фарқ дар типҳо низ сабт шудааст: `?` танҳо дар яке ҳаст.
    expect(TYPES).toContain("export interface ApprovalDelegationUpdateBody {\n  expected_version: number;");
    expect(TYPES).toContain("export interface ApprovalDelegationRevokeBody {\n  expected_version?: number;");
  });

  it("филтрҳои феҳрист аз `filterset_fields`-и backend берун намераванд", () => {
    // `is_confidential` дар `search/` ҚАСДАН НЕСТ — `DocumentSearchView` онро
    // эълон намекунад ва фиристодани он параметри бесадои нодидагирифта мешуд.
    expect(interfaceKeys(TYPES, "DocumentSearchFilters")).not.toContain("is_confidential");
    expect(interfaceKeys(TYPES, "DocumentListFilters")).toContain("is_confidential");
  });
});

// =============================================================================
// 5. Кодҳои хато ва қарорҳо
// =============================================================================

describe("қарордоди кодҳои хато", () => {
  it("ҳашт коди домен АЙНАН аз блоки Phase 13-и `errors.py` меоянд", () => {
    expect([...DOCUMENT_ERROR_CODES]).toEqual(
      errorCodesAfter(ERRORS, "# --- Phase 13: маркази ҳуҷҷат ва тасдиқ ---")
    );
  });

  it("қарорҳои сабад ҳамонанд, ки диспетчер қабул мекунад", () => {
    expect(SERVICES_INBOX).toContain('DECISION_APPROVED: Final = "approved"');
    expect(SERVICES_INBOX).toContain('DECISION_REJECTED: Final = "rejected"');
    expect([...APPROVAL_INBOX_DECISIONS]).toEqual(["approved", "rejected"]);
  });

  it("сабабҳои `approval_delegation_invalid` дар манбаи сервис ҳастанд", () => {
    // Ҳар сабаб паёми ҶУДО мегирад — ниг. `DELEGATION_INVALID_REASONS`.
    for (const reason of ["self", "dates", "duration", "scope", "inactive"]) {
      expect(SERVICES_DELEGATION).toContain(`"reason": "${reason}"`);
    }
  });

  it("`ApprovalDelegationCycle` `details.chain`-ро мефиристад", () => {
    expect(SERVICES_DELEGATION).toContain("err.ApprovalDelegationCycle(");
    expect(SERVICES_DELEGATION).toContain('"chain":');
  });

  it("сабаби `not_delegatable` дар сервис ҳаст ва дар собити мизоҷ низ", () => {
    // W3-A: коди ШИНОС, вале делегатсиянопазир. То он вақт чунин код БЕ ХАТО
    // ба база меафтод ва делегатсия хомӯшона ҳеҷ кор намекард.
    expect(SERVICES_DELEGATION).toContain('"reason": "not_delegatable"');
    expect(SERVICES_DELEGATION).toContain('"not_delegatable": blocked');
    expect(SERVICES_DELEGATION).toContain('"delegatable": delegatable');
  });
});

// =============================================================================
// 6. Реестри навъҳои САБАД — `GET /documents/approval-kinds/` (W3-A)
// =============================================================================

describe("қарордоди реестри навъҳои тасдиқ", () => {
  it("литерали мизоҷ АЙНАН нӯҳ навъ дорад ва такрор надорад", () => {
    expect(APPROVAL_KIND_CODES).toHaveLength(9);
    expect(new Set(APPROVAL_KIND_CODES).size).toBe(9);
  });

  it("рӯйхат бо ду манбаи Python мувофиқ аст (муҳаррик + домен)", () => {
    expect([...APPROVAL_KIND_CODES].sort()).toEqual(
      inboxKindCodes(SERVICES_INBOX, SERVICES_APPROVALS).sort()
    );
  });

  it("реестри САБАД аз реестри ФЕҲРИСТ ҶУДОСТ — ва ин қасдан аст", () => {
    // Ҳафт навъи муҳаррики марказӣ дар феҳрист умуман нестанд (онҳо файл
    // надоранд), ва `customer_contract` дар феҳрист номи ДИГАР дорад.
    const registryCodes = new Set<string>(DOCUMENT_KIND_CODES);
    expect(APPROVAL_KIND_CODES.filter((code) => !registryCodes.has(code))).toEqual([
      "purchase_request",
      "purchase_order",
      "project_budget",
      "estimate",
      "vendor_invoice",
      "change_order",
      "customer_contract",
    ]);
  });

  it("`supports_delegation` аз `DELEGATABLE_SOURCES` ҳосил мешавад, на аз майдон", () => {
    // Манбаи ЯГОНАи ҳақиқат — рӯйхат. Майдони эълоншуда метавонист бо `source`
    // аз ҳам фарқ кунад ва «навъи интихобшаванда, вале беэътибор» бармегардонд.
    expect(SERVICES_INBOX).toContain("DELEGATABLE_SOURCES: Final[tuple[str, ...]] = (SOURCE_ENGINE,)");
    expect(SERVICES_INBOX).toContain("return self.source in DELEGATABLE_SOURCES");
  });

  it("манбаъҳои эълоншуда бо собити мизоҷ мувофиқанд", () => {
    for (const source of APPROVAL_KIND_SOURCES) {
      expect(SERVICES_INBOX).toContain(`= "${source}"`);
    }
  });

  it("`ApprovalKind` айнан майдонҳои serializer-ро дорад", () => {
    expect(interfaceKeys(TYPES, "ApprovalKind").sort()).toEqual(
      serializerFields(SERIALIZERS_INBOX, "ApprovalKindSerializer").sort()
    );
  });

  it("каталог аз рӯи иҷозат ФИЛТР НАМЕШАВАД — ду байрақи ошкор", () => {
    expect(SERIALIZERS_INBOX).toContain('"can_view": bool(has_permission(row.view_permission))');
    expect(SERIALIZERS_INBOX).toContain(
      '"can_decide": bool(has_permission(row.decide_permission))'
    );
  });
});

// =============================================================================
// 7. Содироти CSV — `GET /documents/export/` (W3-A)
// =============================================================================

describe("қарордоди содирот", () => {
  it("сутунҳои CSV бо `services_export.CSV_COLUMNS` як хеланд, бо ТАРТИБ", () => {
    const anchor = SERVICES_EXPORT.indexOf("CSV_COLUMNS: Final[tuple[str, ...]] = (");
    expect(anchor).toBeGreaterThan(-1);
    const body = SERVICES_EXPORT.slice(anchor, SERVICES_EXPORT.indexOf("\n)\n", anchor));
    const columns = Array.from(body.matchAll(/^\s{4}"([a-z_]+)",/gm)).map((m) => m[1] ?? "");
    expect(columns).toEqual([...DOCUMENT_EXPORT_COLUMNS]);
  });

  it("маркери буридан бо константаи Python як хел аст", () => {
    expect(SERVICES_EXPORT).toContain(
      `TRUNCATION_MARKER: Final = "${DOCUMENT_EXPORT_TRUNCATION_MARKER}"`
    );
  });

  it("ҳар чор сарлавҳаи содирот дар view гузошта мешавад", () => {
    const VIEWS_SOURCE = backendFile("views.py");
    for (const header of Object.values(DOCUMENT_EXPORT_HEADERS)) {
      // Дар Python сарлавҳа бо ҲАРФИ КАЛОН навишта мешавад; мизоҷ онро
      // хурдҳарф нигоҳ медорад (ниг. `downloadFile`).
      const pythonName = header
        .split("-")
        .map((part) => (part === "x" ? "X" : part.charAt(0).toUpperCase() + part.slice(1)))
        .join("-");
      expect(VIEWS_SOURCE).toContain(`response["${pythonName}"]`);
    }
  });

  it("буридан ДУ бор эълон мешавад — сарлавҳа ва сатри охирини CSV", () => {
    expect(SERVICES_EXPORT).toContain("def _truncation_row(");
    expect(SERVICES_EXPORT).toContain("if total > limit:");
  });

  it("`parseExport` ҳарду каналро мехонад", () => {
    const csv =
      '﻿"kind","title","number","module","owner","document_date","is_confidential","status","url"\r\n' +
      '"unit_document","Акт","UD-1","properties","Объект","2026-08-01","False","active","/x"\r\n' +
      `"${DOCUMENT_EXPORT_TRUNCATION_MARKER}","Содирот бурида шуд: 1 сатр аз 5.","1/5","","","","","",""\r\n`;

    // 1. Сарлавҳа ҲАСТ — рақамҳо аз он гирифта мешаванд.
    const withHeaders = parseExport({
      content: csv,
      filename: "documents-demo.csv",
      headers: {
        "x-export-rows": "1",
        "x-export-total": "5",
        "x-export-row-limit": "1",
        "x-export-truncated": "true",
      },
    });
    expect(withHeaders.rows).toBe(1);
    expect(withHeaders.total).toBe(5);
    expect(isExportTruncated(withHeaders)).toBe(true);
    expect(exportHeadersVisible(withHeaders)).toBe(true);

    // 2. Сарлавҳа НАРАСИД (cross-origin) — маркер ҳамоно ҳақиқатро мегӯяд.
    const withoutHeaders = parseExport({ content: csv, filename: "", headers: {} });
    expect(withoutHeaders.rows).toBeNull();
    expect(withoutHeaders.headerTruncated).toBeNull();
    expect(exportHeadersVisible(withoutHeaders)).toBe(false);
    expect(isExportTruncated(withoutHeaders)).toBe(true);
    expect(withoutHeaders.markerRows).toBe(1);
    expect(withoutHeaders.markerTotal).toBe(5);
  });

  it("файли ПУРРА ҳеҷ маркер надорад ва ҳамчун бурида хонда намешавад", () => {
    const csv =
      '﻿"kind","title","number","module","owner","document_date","is_confidential","status","url"\r\n' +
      '"unit_document","Акт","UD-1","properties","Объект","2026-08-01","False","active","/x"\r\n';
    const result = parseExport({
      content: csv,
      filename: "documents-demo.csv",
      headers: { "x-export-truncated": "false", "x-export-rows": "1", "x-export-total": "1" },
    });
    expect(result.markerTruncated).toBe(false);
    expect(isExportTruncated(result)).toBe(false);
  });
});
