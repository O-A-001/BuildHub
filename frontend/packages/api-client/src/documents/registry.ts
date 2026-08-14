// Каталог, феҳрист ва ҷустуҷӯи маркази ҳуҷҷат — `apps/documents/views.py`.
//
// Ҳар се метод ТАНҲО-ХОНИШанд. Ин ҷо ҳеҷ `post`/`patch` нест ва ин НУҚСОН
// нест: сохтан/таҳрири ҳуҷҷат ҳамеша дар endpoint-и ДОМЕН мемонад
// (`/construction/documents/`, `/units/{id}/documents/`…), вагарна ду роҳи
// навиштан ба як сатр пайдо мешуд ва қоидаҳои кории домен (ревизия, тасдиқ,
// квотаи план) аз назар дур мемонданд.

import type {
  DocumentExportFilters,
  DocumentExportResult,
  DocumentIndexEntry,
  DocumentKind,
  DocumentListFilters,
  DocumentSearchFilters,
  Paginated,
} from "@buildhub/types";
import {
  DOCUMENT_EXPORT_HEADERS,
  DOCUMENT_EXPORT_TRUNCATION_MARKER,
} from "@buildhub/types";
import type { QueryParams } from "../index";
import {
  DOCUMENTS_EXPORT_ROOT,
  DOCUMENTS_KINDS_ROOT,
  DOCUMENTS_ROOT,
  DOCUMENTS_SEARCH_ROOT,
  type DocumentsHttp,
  type DocumentsRawFile,
} from "./http";

export function createDocumentsRegistryApi(http: DocumentsHttp) {
  return {
    /**
     * `GET /documents/kinds/` — каталоги навъҳои РАВОи корбар.
     *
     * Ҷавоб массиви ОДДӢ аст, на саҳифабандӣ (`DocumentKindListView` як
     * `APIView`-и сода мебошад) — бинобар ин `get`, на `getList`.
     *
     * Навъе, ки корбар `view_permission`-и онро надорад, дар ҷавоб УМУМАН
     * НЕСТ. Яъне дарозии массив худаш маълумот аст ва UI набояд рӯйхати
     * «ҳамаи 25 навъ»-и худро нишон диҳад: филтри навъ маҳз аз ҳамин ҷавоб
     * сохта мешавад.
     */
    kinds: () => http.get<DocumentKind[]>(DOCUMENTS_KINDS_ROOT),

    /**
     * `GET /documents/` — феҳристи федератсияшуда.
     *
     * Ҳар сатр `url`-и саҳифаи ДОМЕНИ худро дорад. Мизоҷ ҳеҷ гоҳ роҳро худаш
     * намесозад: шаблон дар backend ЯК ҷадвал дорад ва нусхаи дуюм дар
     * frontend рӯзе аз он ҷудо мешуд.
     */
    list: (params?: DocumentListFilters) =>
      http.getList<DocumentIndexEntry>(DOCUMENTS_ROOT, params as QueryParams),

    /**
     * `GET /documents/search/?q=` — ҷустуҷӯи cross-domain.
     *
     * *** ЧӢ ҶУСТУҶӮ МЕШАВАД ***
     * `search_vector` аз `title`, `number`, `filename` ва `owner_label` сохта
     * мешавад — яъне МЕТАДАННАи ҳуҷҷат. Мазмуни файл (PDF, скан) индекс
     * НАМЕШАВАД: дар лоиҳа истихроҷи матн вуҷуд надорад ва ваъдаи «ҷустуҷӯи
     * мазмун» дурӯғ мебуд.
     *
     * *** THROTTLE ***
     * Сарҳад `CompanyScopedRateThrottle`-и ҷудо дорад (`document_search`).
     * `429` ҳатмист ва мизоҷ бояд онро ҳамчун ҳолати ФАҲМО коркард кунад, на
     * ҳамчун «хатои номаълум» — ниг. `documentsErrorMessage`.
     */
    search: (params: DocumentSearchFilters) =>
      http.getList<DocumentIndexEntry>(DOCUMENTS_SEARCH_ROOT, params as QueryParams),

    /**
     * `GET /documents/export/` — ҲАМОН феҳрист ҳамчун CSV (`document.export`).
     *
     * *** ЧАРО НАТИҶА ТАҲЛИЛШУДА БАРМЕГАРДАД, НА `Blob`-и ХОМ ***
     * Буридан ДУ бор эълон мешавад — дар сарлавҳаҳо ва дар САТРИ ОХИРини худи
     * CSV. Сабаб: `CORS_EXPOSE_HEADERS` дар танзимот НЕСТ, яъне сарлавҳаи
     * хусусӣ ба JS-и cross-origin умуман намерасад. Агар ин метод `Blob`-и хом
     * медод, ҳар саҳифа маҷбур мешуд маркерро худаш таҳлил кунад — ва аввалин
     * саҳифае, ки инро фаромӯш мекард, ба корбар файли буридашударо ҳамчун
     * «пурра» медод. Маҳз ҳамон дурӯғи хомӯше, ки backend онро манъ мекунад.
     *
     * `parseExport` ҳарду каналро мехонад ва натиҷаи ЯГОНАи фаҳмо медиҳад.
     * Мазмуни хом (`content`) низ бармегардад — файлро худи саҳифа нигоҳ
     * медорад.
     */
    export: async (params: DocumentExportFilters = {}): Promise<DocumentExportResult> =>
      parseExport(await http.download(DOCUMENTS_EXPORT_ROOT, params as QueryParams)),
  };
}

/**
 * Ҷавоби хоми содиротро ба натиҷаи фаҳмо табдил медиҳад.
 *
 * ФУНКСИЯИ СОФ ва содиршаванда: тести қарордод ва тести саҳифа ҳарду онро бе
 * шабака даъват мекунанд.
 *
 * *** ЧАРО МАРКЕР МАНБАИ АСОСӢ АСТ ***
 * Сарлавҳа метавонад НАРАСАД (cross-origin), сатри охирини CSV — ҳеҷ гоҳ:
 * он дар БАДАН аст. Аз ин рӯ `markerTruncated` ҳамеша ҳисоб мешавад ва
 * рақамҳо низ аз худи маркер бароварда мешаванд, агар сарлавҳа набошад.
 */
export function parseExport(file: DocumentsRawFile): DocumentExportResult {
  const marker = readTruncationMarker(file.content);
  return {
    content: file.content,
    filename: file.filename,
    rows: readNumber(file.headers, DOCUMENT_EXPORT_HEADERS.rows),
    total: readNumber(file.headers, DOCUMENT_EXPORT_HEADERS.total),
    rowLimit: readNumber(file.headers, DOCUMENT_EXPORT_HEADERS.rowLimit),
    headerTruncated: readBoolean(file.headers, DOCUMENT_EXPORT_HEADERS.truncated),
    markerTruncated: marker !== null,
    markerRows: marker?.rows ?? null,
    markerTotal: marker?.total ?? null,
  };
}

/**
 * Оё содирот ВОҚЕАН бурида шуд.
 *
 * Ҳарду сигнал ба ҳисоб мераванд ва ҳар яке ба танҳоӣ КОФИСТ: сарлавҳа
 * метавонад набошад (CORS), вале агар бошад ва `true` гӯяд — бовар мекунем;
 * маркер ҳамеша ҳаст ва ҳамеша ҳақиқатро мегӯяд. `false`-и хомӯш вуҷуд надорад.
 */
export function isExportTruncated(result: DocumentExportResult): boolean {
  return result.headerTruncated === true || result.markerTruncated;
}

/**
 * Оё сарлавҳаҳои содирот ба JS расиданд.
 *
 * `false` маънои «дархост cross-origin буд ва `CORS_EXPOSE_HEADERS` танзим
 * нашудааст»-ро дорад. UI дар чунин ҳолат набояд рақами сатрҳоро аз сарлавҳа
 * ваъда диҳад — вале ҳамоно ҳақиқати буриданро аз маркер медонад.
 */
export function exportHeadersVisible(result: DocumentExportResult): boolean {
  return result.headerTruncated !== null;
}

function readNumber(headers: Record<string, string>, name: string): number | null {
  const raw = headers[name];
  if (raw === undefined || raw.trim() === "") return null;
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}

function readBoolean(headers: Record<string, string>, name: string): boolean | null {
  const raw = headers[name];
  if (raw === undefined || raw.trim() === "") return null;
  return raw.trim().toLowerCase() === "true";
}

/**
 * Сатри ОХИРини CSV, агар он маркери буридан бошад.
 *
 * Сатр бо `QUOTE_ALL` навишта мешавад, бинобар ин майдони аввал ҳамеша
 * `"__truncated__"` аст. Майдони сеюм `rows/total` дорад
 * (`services_export._truncation_row`) — маҳз он рақамҳоро ҳатто бе сарлавҳа
 * медиҳад.
 */
function readTruncationMarker(content: string): { rows: number; total: number } | null {
  const lines = content.split(/\r?\n/).filter((line) => line.trim() !== "");
  const last = lines[lines.length - 1];
  if (last === undefined) return null;
  if (!last.startsWith(`"${DOCUMENT_EXPORT_TRUNCATION_MARKER}"`)) return null;
  const fields = last.split('","');
  const counts = (fields[2] ?? "").replace(/"/g, "");
  const [rows, total] = counts.split("/").map((part) => Number(part.trim()));
  return {
    rows: Number.isFinite(rows) ? (rows as number) : 0,
    total: Number.isFinite(total) ? (total as number) : 0,
  };
}

export type DocumentsRegistryApi = ReturnType<typeof createDocumentsRegistryApi>;
