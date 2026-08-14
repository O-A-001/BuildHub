// Доимиҳои МАРКАЗИ ҲУҶҶАТ (Phase 13) — иҷозатҳо, роҳҳо, namespace-ҳои нишонаҳо
// ва ёварони ФОРМАТ.
//
// Ин файл ҲЕҶ дархост намефиристад ва ҳеҷ компонент намесозад — танҳо қиматҳои
// собит ва функсияҳои СОФ, то ҳам саҳифа ва ҳам тест онро бе дарахти React
// ворид кунанд (ҳамон нақшаи `features/integrations/shared/constants.ts`).
//
// *** ҚАБАТИ ДОМЕН ТАКРОРӢ АСТ, НА МУШТАРАК ***
// Ин ҷо аз `features/construction/shared` ва `features/integrations/shared` ҳеҷ
// чиз ворид намешавад. Намунаҳо такрор мешаванд, вале луғат (`documents.*`) ва
// префикси синфҳои CSS (`bhd-`) аз они худи домен мебошанд — ҳамон қоидаи
// сарҳади Phase 5–12.
//
// *** МАРКАЗИ ҲУҶҶАТ ГЕЙТИ ПЛАН НАДОРАД ***
// Дар ин файл ҳеҷ `FEATURE_CODE` нест ва ин ҚАСДАН аст: сарҳад рӯи ҳамаи
// модулҳо кор мекунад ва `apps/documents/views.py` ошкоро `RequiresFeature`-ро
// эълон намекунад. Бастани саҳифа ба як имконият маънои «бе плани сохтмон
// ҳуҷҷатҳои CRM-ро ҳам намебинӣ»-ро медошт. Навъе, ки модули он дар план нест,
// сатр ҳам надорад ва худ ба худ дар ҷавоб намеояд.

import { formatDate, formatDateTime, type Locale } from "@buildhub/i18n";

// =============================================================================
// 1. Иҷозатҳо
// =============================================================================
//
// Гейти UI қарори ниҳоӣ НЕСТ — сервер ҳамонро аз нав месанҷад. Ин рӯйхат
// сарҳади НАМОИШ аст.
//
// *** ЧАРО ЧОР КОДИ ҶУДО, НА ЯК «documents.view» ***
// Backend онҳоро ҷудо эълон мекунад ва ҳар яке дари ДИГАРро мекушояд:
// `document.register_view` феҳрист, `document.search` ҷустуҷӯ (throttle-и
// гаронтар), `approval.inbox_view` сабад, `approval.delegate_manage`
// делегатсия. Як коди умумӣ корбари дорои сабадро маҷбур мекард, ки феҳристи
// пурраи ширкатро низ бубинад.

export const DOCUMENT_PERMISSIONS = {
  /** Дари вуруди феҳрист ва каталоги навъҳо. */
  registerView: "document.register_view",
  /** Ҷустуҷӯи матнӣ — сарҳади ҷудо бо throttle-и худ. */
  search: "document.search",
  /**
   * Содироти CSV — сарҳади ҷудо бо throttle-и САХТТАР (10/дақиқа).
   *
   * Он аз `register_view` ҶУДОСТ ва ин қасдан аст: дидани як саҳифаи феҳрист
   * ва кашидани ТАМОМИ маҷмӯа ба як файл ду амали гуногунанд. Корбаре, ки
   * феҳристро мебинад, набояд худ ба худ ҳуқуқи содироти оммавӣ гирад.
   */
  export: "document.export",
  /** Сабади ягонаи тасдиқ. */
  inboxView: "approval.inbox_view",
  /** Идораи делегатсияи ХУД. */
  delegateManage: "approval.delegate_manage",
  /**
   * Делегатсия аз номи КАСИ ДИГАР — коди пурқувват.
   *
   * Бе он майдони «делегатор» дар форма БАСТА мемонад ва танҳо худи корбар
   * интихоб мешавад: `_ensure_may_delegate_for` ҳамон дарвозаро дар сервер
   * такрор мекунад ва тугмаи кушода танҳо ба 403 мебурд.
   */
  delegateForOthers: "approval.delegate_for_others",
} as const;

export type DocumentPermission =
  (typeof DOCUMENT_PERMISSIONS)[keyof typeof DOCUMENT_PERMISSIONS];

// =============================================================================
// 2. Роҳҳо
// =============================================================================
//
// Ҳеҷ саҳифа сатри роҳро дастӣ намесозад: тағйири суроға дар ЯК ҷо мешавад.
//
// *** ЧАРО РОҲИ ДЕТАЛ НЕСТ ***
// Маркази ҳуҷҷат саҳифаи детали ХУДРО надорад. Ҳар сатр ба саҳифаи ДОМЕНИ худ
// мебарад ва роҳи он аз `DocumentIndexEntry.url`-и сервер меояд — на аз ин
// ҷадвал. Сохтани роҳи домен дар мизоҷ нусхаи дуюми
// `DocumentKind.url_template` месохт ва рӯзе аз он ҷудо мешуд.

export const documentRoutes = {
  registry: "/documents",
  search: "/documents/search",
  approvals: "/documents/approvals",
  delegations: "/documents/delegations",
} as const;

export type DocumentRoute = (typeof documentRoutes)[keyof typeof documentRoutes];

// =============================================================================
// 3. Namespace-ҳои луғат
// =============================================================================
//
// Нишонаҳо ва рӯйхатҳо коди хом нишон намедиҳанд (§127): ҳар enum префикси
// худро дорад ва компонент маҳз ҳаминро ба `t()` медиҳад.

export const DOCUMENT_NAMESPACES = {
  module: "documents.modules",
  approvalDecision: "documents.approvalDecision",
} as const;

/**
 * Калидҳои реестрҳои backend.
 *
 * `registry.py` ва `services_inbox.py` калидро аз рӯи ҚОИДА месозанд ва онро
 * дар `label_key`-и ҷавоб мефиристанд. Агар frontend шакли ДИГАР месохт,
 * `label_key`-и сервер ба ҳеҷ тарҷума намерасид ва корбар коди хомро медид
 * (§127). Ин ду функсия ҳамон қоидаро дар як ҷо мебанданд.
 *
 * ДУ функсия аст, на як: реестри феҳрист ва реестри сабад ду рӯйхати ГУНОГУН
 * доранд (`purchase_request` файл надорад, `customer_contract` дар феҳрист
 * `customer_contract_document` ном дорад).
 */
export function documentKindKey(code: string): string {
  return `documents.kinds.${code}.label`;
}

export function approvalKindKey(code: string): string {
  return `documents.approvals.${code}.label`;
}

/** Калиди номи модул — гурӯҳи филтр ва сарлавҳаи бахш. */
export function documentModuleKey(code: string): string {
  return `documents.modules.${code}`;
}

// =============================================================================
// 4. Ёварони ФОРМАТ (ҳисоб НЕ — танҳо намоиш)
// =============================================================================

/** Матни холии ягона — дар ҳама ҷадвалҳо ва кортҳо айнан ҳамин аломат. */
export const EMPTY_TEXT = "—";

/** Сана барои намоиш. */
export function dateText(
  locale: Locale,
  value: string | null | undefined,
  fallback: string = EMPTY_TEXT
): string {
  if (value === null || value === undefined || value === "") return fallback;
  return formatDate(locale, value);
}

/**
 * Сана ВА вақт.
 *
 * Дар сабад ва дар `indexed_at` вақт аз сана муҳимтар аст: реиндексатсия ва
 * қарорҳо дар як рӯз чанд бор рух медиҳанд ва «14.08.2026»-и танҳо ба корбар
 * ҳеҷ чиз намегуфт.
 */
export function dateTimeText(
  locale: Locale,
  value: string | null | undefined,
  fallback: string = EMPTY_TEXT
): string {
  if (value === null || value === undefined || value === "") return fallback;
  return formatDateTime(locale, value);
}

/**
 * Маблағ ҳамчун МАТН — ҳеҷ ҳисоби молиявӣ дар мизоҷ.
 *
 * Backend `amount`-ро ҳамчун сатри Decimal мефиристад. Табдили он ба `number`
 * дақиқиро мешикаст (`0.1 + 0.2`), бинобар ин сатр ҳамон тавр бо код нишон
 * дода мешавад.
 */
export function amountText(
  amount: string | null | undefined,
  currency: string,
  fallback: string = EMPTY_TEXT
): string {
  if (amount === null || amount === undefined || amount === "") return fallback;
  return currency === "" ? amount : `${amount} ${currency}`;
}

/**
 * UUID-и версияи 4 барои сарлавҳаи `Idempotency-Key`.
 *
 * `POST /delegations/` ва `POST /approvals/…/decide/` `@idempotent(...,
 * required=False)` доранд — калид ҲАТМӢ нест, вале мефиристем: такрори
 * шабакавии қарори тасдиқ метавонад ду сабти қарор созад.
 *
 * `crypto.randomUUID` дар браузерҳои ҳадафӣ ҳаст, вале дар jsdom ва дар
 * контексти ғайри-secure метавонад набошад — ва набудани он набояд амалро
 * вайрон кунад. Fallback сифати криптографӣ надорад ва ба он ниёз ҳам нест:
 * калид танҳо бояд ЯГОНА бошад, на пешгӯинашаванда.
 */
export function newIdempotencyKey(): string {
  const cryptoRef = globalThis.crypto as Crypto | undefined;
  if (cryptoRef !== undefined && typeof cryptoRef.randomUUID === "function") {
    return cryptoRef.randomUUID();
  }
  const random = () => Math.floor(Math.random() * 0x100000000).toString(16);
  return `bhd-${Date.now().toString(16)}-${random()}-${random()}`;
}

/**
 * Таъхири ҷустуҷӯ — 300 мс.
 *
 * Сарҳади ҷустуҷӯ throttle-и ҷудо дорад (`document_search`, 60/дақиқа) ва ҳар
 * зарбаи клавиатура як дархост мефиристод: панҷ ҳарф = панҷ дархост, ва
 * корбари фаъол ҳадди дақиқаро дар понздаҳ сония пур мекард. 300 мс маҳз он
 * фосилаест, ки навиштани муқаррариро халалдор намекунад.
 */
export const SEARCH_DEBOUNCE_MS = 300;

/** Ҳадди ақали дарозии ҷустуҷӯ — камтар аз он дархост умуман намеравад. */
export const SEARCH_MIN_LENGTH = 2;

/**
 * Калиди номи НАМОИШИИ як сутуни CSV.
 *
 * Файл сарлавҳаи МОШИНХОН дорад (`kind`, `title`…) — қарордоди устувори
 * `services_export`, то интегратсияҳо аз тарҷума вобаста набошанд. Ин функсия
 * ҳамон кодро барои САҲИФА ба матн мебарорад: корбар бояд бидонад, дар файл чӣ
 * мешавад, вале худи файл набояд забон дошта бошад.
 */
export function exportColumnKey(code: string): string {
  return `documents.export.columns.${code}`;
}

/**
 * Файлро ба компютери корбар нигоҳ медорад.
 *
 * *** ЧАРО ИН ҶО, НА ДАР VIEW ***
 * Ҳамон механизм барои ҳар содироти ояндаи домен лозим мешавад, ва нусхаи
 * дуюми он ногузир `revokeObjectURL`-ро фаромӯш мекард — яъне ҳар содирот як
 * blob-и абадӣ дар хотираи браузер мемонд.
 *
 * *** ЧАРО `Blob` БО BOM ДАСТ НАМЕХӮРАД ***
 * Мазмун аллакай аз сервер бо `utf-8-sig` меояд (Excel дар Windows бе BOM
 * матни кириллиро вайрон мекунад). Илова кардани BOM-и дуюм ду аломати ноаён
 * дар аввали файл мегузошт ва сутуни аввалро дар Excel мешикаст.
 *
 * Дар jsdom `URL.createObjectURL` вуҷуд надорад — функсия дар чунин муҳит
 * `false` бармегардонад ва ҲЕҶ ГОҲ намепартояд, то тест ва браузери кӯҳна
 * саҳифаро нашикананд.
 */
export function saveTextFile(content: string, filename: string, mime: string): boolean {
  const urlApi = globalThis.URL as (typeof URL & { createObjectURL?: unknown }) | undefined;
  if (
    typeof document === "undefined" ||
    urlApi === undefined ||
    typeof urlApi.createObjectURL !== "function"
  ) {
    return false;
  }
  const href = urlApi.createObjectURL(new Blob([content], { type: mime }));
  const anchor = document.createElement("a");
  anchor.href = href;
  anchor.download = filename;
  anchor.rel = "noopener";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  urlApi.revokeObjectURL(href);
  return true;
}

/** Навъи MIME-и файли содирот — ҳамон `services_export.CSV_CONTENT_TYPE`. */
export const CSV_MIME = "text/csv; charset=utf-8";

/**
 * Номи файли ЗАХИРАВӢ, агар `Content-Disposition` нарасад.
 *
 * Сарлавҳаи `Content-Disposition` низ метавонад дар cross-origin ноаён бошад —
 * ҳамон сабаби `X-Export-*`. Файли бе ном дар браузер `download.csv` мешуд ва
 * ду содироти паиҳам ҳамдигарро мепӯшонданд.
 */
export function fallbackExportFilename(now: Date): string {
  const stamp = now.toISOString().slice(0, 19).replace(/[:T-]/g, "");
  return `documents-${stamp}.csv`;
}

/**
 * Майдоне, ки матни ҷустуҷӯ ба он мувофиқ омад — ҲИСОБИ МИЗОҶ.
 *
 * *** ЧАРО ИН ТАХМИН АСТ ВА ЧАРО ОШКОРО ГУФТА МЕШАВАД ***
 * PostgreSQL `ts_rank`-ро бармегардонад, вале НАМЕГӮЯД, кадом майдон мувофиқ
 * омад. Ин функсия ҳамон корро содда мекунад ва натиҷаи он танҳо РОҲНАМОИСТ —
 * матни `documents.search.matchHint` маҳз ҳаминро ба корбар мегӯяд. Тартиби
 * натиҷа ҳамеша аз сервер меояд ва ин функсия ба он ҳеҷ таъсир надорад.
 */
export function matchedField(
  entry: { title: string; number: string; filename: string; owner_label: string },
  query: string
): "title" | "number" | "filename" | "owner" | "none" {
  const needle = query.trim().toLocaleLowerCase();
  if (needle === "") return "none";
  const has = (value: string): boolean => value.toLocaleLowerCase().includes(needle);
  if (has(entry.title)) return "title";
  if (has(entry.number)) return "number";
  if (has(entry.filename)) return "filename";
  if (has(entry.owner_label)) return "owner";
  return "none";
}
