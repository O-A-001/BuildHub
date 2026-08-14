// Ёридиҳандаҳои E2E-и модули СОХТМОН (Phase 5).
//
// ЧАРО ФАЙЛИ ҶУДОГОНА. `helpers.ts`, `backend.ts`, `fixtures.ts` ва `text.ts`
// қарордоди Phase 2-ро мебаранд ва даҳҳо тести мавҷуда ба онҳо такя мекунанд.
// Ҳамон намунаи `support/crm.ts`-и Phase 3 такрор мешавад, вале сарҳади домен
// тоза мемонад: фикстураҳо ТАМДИД мешаванд (`base.extend`), на тағйир.
//
// *** СЕ ҚОИДАИ ЛОКАТОР (ҳамон қоидаи CRM) ***
//   1. РОҲ (`/construction/tasks/<id>`) — аз реестри `CONSTRUCTION_ROUTES`;
//   2. МАТНИ НАМОЁН — ҲАМЕША аз `@buildhub/i18n` бо КАЛИД (`tg("construction…")`),
//      ҳеҷ гоҳ ҳамчун сатри сахткодшуда;
//   3. МАЪЛУМОТИ ВОҚЕӢ, ки ҳамин тест аз API гирифт (номи вазифа, рамзи нуқс,
//      коди гиреҳи WBS).
//
// *** МАНБАИ ҲАҚИҚАТ ***
// Ҳамаи роҳҳо ва баданҳо аз `packages/api-client/src/construction/*` ва
// `packages/types/src/construction/*` гирифта шудаанд — ҳамон файлҳое, ки худи
// барнома истифода мебарад. Ин ҷо ҳеҷ шакли нав ихтироъ намешавад.
//
// *** ҲИМОЯ АЗ RACE ***
// Ҳеҷ `waitForTimeout`-и тахминӣ. Ҳар интизории UI ё ба ҷавоби ВОҚЕИИ шабака ё
// ба сарлавҳаи `<h1>`-и саҳифа баста аст, бинобар ин маҷмӯа бо
// `E2E_CPU_THROTTLE=20` низ мегузарад.

import { createHash, randomUUID } from "node:crypto";

import {
  expect,
  type APIRequestContext,
  type Locator,
  type Page,
} from "@playwright/test";
import { hasTranslation, translate, type Locale } from "@buildhub/i18n";
import { test as base } from "./fixtures";
import { API, apiLogin, type Session } from "./backend";
import type { Paginated, ProjectRow } from "./types";

// --- роҳҳои API --------------------------------------------------------------

/** Решаи API-и сохтмон (бе `/api/v1`-и такрорӣ — он дар `API` аст). */
export const CONSTRUCTION_API = `${API}/construction`;

/**
 * Корбари ДУЮМ барои ҷудоии вазифа (segregation of duties).
 *
 * Backend қасдан «муаллиф ҳисоботи худро тасдиқ намекунад» ва «ҳалкунандаи
 * нуқс онро худаш тасдиқ намекунад»-ро талаб мекунад — бинобар ин тасдиқ/қабул
 * бояд аз ҷониби корбари ДИГАР равад. Ин корбар дар ҳамон ширкати демо узви
 * фаъол бо нақши `owner` (иҷозати `construction.approve`) мебошад.
 */
export const APPROVER_USER = {
  identifier: process.env.E2E_APPROVER ?? "approver@demo.buildhub.local",
  password: process.env.E2E_APPROVER_PASSWORD ?? "DemoApprover!2026",
} as const;

/** Роҳи лоиҳа-scoped: `/construction/projects/{id}/…`. */
function projectApi(projectId: string, suffix: string): string {
  return `${CONSTRUCTION_API}/projects/${projectId}/${suffix}`;
}

// --- роҳҳои саҳифа (аз `features/construction/**/constants.ts`) ---------------

export const CONSTRUCTION_ROUTES = {
  root: "/construction",
  projects: "/construction/projects",
  templates: "/construction/templates",
  tasks: "/construction/tasks",
  taskNew: "/construction/tasks/new",
  dailyReports: "/construction/daily-reports",
  dailyReportNew: "/construction/daily-reports/new",
  defects: "/construction/defects",
  defectNew: "/construction/defects/new",
  documents: "/construction/documents",
  documentNew: "/construction/documents/new",
  inspections: "/construction/inspections",
  transmittals: "/construction/transmittals",
  analytics: "/construction/analytics",
  settings: "/construction/settings",
  project: (id: string): string => `/construction/projects/${id}`,
  wbs: (id: string): string => `/construction/projects/${id}/wbs`,
  schedule: (id: string): string => `/construction/projects/${id}/schedule`,
  milestones: (id: string): string => `/construction/projects/${id}/milestones`,
  task: (id: string): string => `/construction/tasks/${id}`,
  defect: (id: string): string => `/construction/defects/${id}`,
  document: (id: string): string => `/construction/documents/${id}`,
  dailyReport: (id: string): string => `/construction/daily-reports/${id}`,
} as const;

/** UUID дар охири роҳи тафсилот — барои гирифтани ID аз суроға. */
export const UUID_TAIL = /\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/;

/** ID-и объекти сохташуда аз суроғаи ҷорӣ. */
export function idFromUrl(url: string): string | null {
  return UUID_TAIL.exec(new URL(url).pathname)?.[1] ?? null;
}

// --- матни намоён (ЯГОНА САРЧАШМА — `@buildhub/i18n`) -------------------------
//
// `translate()`-и пакет барои калиди номавҷуд ХУДИ КАЛИДРО бармегардонад — дар
// барнома фолбэки дуруст, вале дар тест он камбудиро пинҳон мекард. Ин ҷо калиди
// хато ФАВРАН ва бо номи худаш маълум мешавад.

function message(locale: Locale, key: string): string {
  if (!hasTranslation(locale, key)) {
    throw new Error(
      `Калиди i18n «${key}» дар забони "${locale}" вуҷуд надорад. ` +
        `Калидро дар packages/i18n/src/construction/*.ts тафтиш кунед.`
    );
  }
  return translate(locale, key);
}

/** Матни тоҷикӣ (забони пешфарзи барнома) аз рӯи калид. */
export function tg(key: string): string {
  return message("tg", key);
}

/** Матни русӣ — барои сенарияи ивазкунии забон. */
export function ru(key: string): string {
  return message("ru", key);
}

/**
 * Тоҷикӣ — матнҳои МУШТАРАК, ки дар зиёда аз як spec такрор мешаванд.
 *
 * Танҳо `construction.common.*` — матни хоси домен дар худи spec бо
 * `tg("construction.<домен>.…")` гирифта мешавад, вагарна ин файл ба луғати
 * дуюми тамоми барнома табдил меёфт.
 */
export const TG_C = {
  moduleTitle: tg("construction.common.moduleTitle"),
  create: tg("construction.common.create"),
  save: tg("construction.common.save"),
  cancel: tg("construction.common.cancel"),
  confirm: tg("construction.common.confirm"),
  submit: tg("construction.common.submit"),
  approve: tg("construction.common.approve"),
  reject: tg("construction.common.reject"),
  assign: tg("construction.common.assign"),
  actions: tg("construction.common.actions"),
  retry: tg("construction.common.retry"),
  navTasks: tg("construction.common.navTasks"),
  navDefects: tg("construction.common.navDefects"),
  navDailyReports: tg("construction.common.navDailyReports"),
  navDocuments: tg("construction.common.navDocuments"),
  navInspections: tg("construction.common.navInspections"),
  navAnalytics: tg("construction.common.navAnalytics"),
  navWbs: tg("construction.common.navWbs"),
  navSchedule: tg("construction.common.navSchedule"),
} as const;

// --- ёридиҳандаҳои умумӣ ------------------------------------------------------

export type QueryValue = string | number | boolean;

/**
 * Тартиби КАНОНИИ пешрафти ҳолати вазифа (аз `ConstructionTask.Status`).
 *
 * Ҳолатҳои канорӣ (`blocked`, `on_hold`, `cancelled`) қасдан НЕСТанд: `driveTaskTo`
 * танҳо бо ин меҳвар пеш меравад ва ба бунбаст намеафтад.
 */
const CONSTRUCTION_TASK_ORDER = ["draft", "planned", "ready", "in_progress", "completed", "verified"];

/** Ҷавоби хом — барои сенарияҳое, ки маҳз ХАТОи API-ро интизоранд. */
export interface RawResponse {
  status: number;
  ok: boolean;
  text: string;
  json: Record<string, unknown> | null;
}

/** Ҳадди кӯшишҳо ҳангоми `rate_limited`. */
const THROTTLE_ATTEMPTS = 6;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/** Таъхири тавсияшудаи худи сервер (`details.retry_after`, сония). */
function retryAfterMs(response: RawResponse): number {
  const envelope = response.json?.["error"];
  const details =
    envelope !== null && typeof envelope === "object"
      ? (envelope as Record<string, unknown>)["details"]
      : null;
  const hinted =
    details !== null && typeof details === "object"
      ? (details as Record<string, unknown>)["retry_after"]
      : null;
  const seconds = typeof hinted === "number" && hinted > 0 ? hinted : 1;
  return seconds * 1000 + 250;
}

function withQuery(path: string, params?: Record<string, QueryValue | undefined>): string {
  if (!params) return path;
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") search.set(key, String(value));
  }
  const qs = search.toString();
  return qs ? `${path}?${qs}` : path;
}

/** Идентификатори кӯтоҳи такрорнашаванда барои маълумоти тестӣ. */
export function e2eSuffix(prefix: string): string {
  const stamp = Date.now().toString(36).toUpperCase();
  const noise = Math.floor(Math.random() * 46656)
    .toString(36)
    .toUpperCase()
    .padStart(3, "0");
  return `${prefix}-${stamp}${noise}`;
}

/** Санаи имрӯз ҳамчун `YYYY-MM-DD` (ISO date, бе вақт). */
export function isoDate(offsetDays = 0): string {
  const date = new Date(Date.now() + offsetDays * 86_400_000);
  return date.toISOString().slice(0, 10);
}

/** ISO-и вақт бо иловаи соатҳо — барои `scheduled_at` ва ғ. */
export function isoInHours(hours: number): string {
  return new Date(Date.now() + hours * 3_600_000).toISOString();
}

/** Коди хатои лифофаи стандартӣ (`{"error":{code,…}}`). */
export function constructionErrorCodeOf(body: string): string | null {
  try {
    const parsed: unknown = JSON.parse(body);
    if (parsed === null || typeof parsed !== "object") return null;
    const envelope = (parsed as Record<string, unknown>)["error"];
    if (envelope === null || typeof envelope !== "object") return null;
    const code = (envelope as Record<string, unknown>)["code"];
    return typeof code === "string" ? code : null;
  } catch {
    return null;
  }
}

// --- сохти ҳадди ақали ҷавобҳо (қуттии сиёҳ) ---------------------------------
//
// Ин интерфейсҳо танҳо майдонҳои ИСТИФОДАШАВАНДАро тавсиф мекунанд. Ҳамон сабаби
// `support/types.ts`: маҷмӯа стеки ҶОБАҶОШУДАро месанҷад, на manorepo-ро.

interface Versioned {
  id: string;
  row_version: number;
}

export interface MembershipRow {
  id: string;
  user: { id: string; email: string; full_name: string };
}

export interface WbsNodeRow extends Versioned {
  project: string;
  parent: string | null;
  node_type: string;
  code: string;
  name: string;
  status: string;
}

export interface ScheduleRow extends Versioned {
  project: string;
  status: string;
}

export interface ScheduleEntryRow extends Versioned {
  node: string;
  node_code: string;
}

export interface DependencyRow extends Versioned {
  predecessor: string;
  successor: string;
}

export interface MilestoneRow extends Versioned {
  code: string;
  name: string;
  status: string;
  is_critical: boolean;
  allowed_transitions: string[];
}

export interface TaskRow extends Versioned {
  project: string;
  title: string;
  status: string;
  allowed_transitions: { to_status: string; requires_reason?: boolean }[];
  checklist_items: { id: string; text: string; is_completed?: boolean }[];
}

export interface ChecklistItemRow extends Versioned {
  text: string;
}

export interface DailyReportRow extends Versioned {
  project: string;
  status: string;
  report_date: string;
}

export interface LocationRow extends Versioned {
  project: string;
  kind: string;
  label: string;
}

export interface MeasurementRow extends Versioned {
  wbs_node: string;
  status: string;
}

export interface ProgressUpdateRow extends Versioned {
  wbs_node: string;
  status: string;
}

export interface InspectionTemplateRow extends Versioned {
  code: string;
  name: string;
  items: { id: string; code: string; title: string; is_critical: boolean }[];
}

export interface InspectionRow extends Versioned {
  project: string;
  title: string;
  status: string;
  template_snapshot: Record<string, unknown>;
  item_results: { id: string; item_key: string; title: string; is_critical: boolean }[];
}

export interface DefectRow extends Versioned {
  project: string;
  short_code: string;
  title: string;
  status: string;
  location: string;
}

export interface DefectActionRow {
  action: string;
}

export interface DocumentRow extends Versioned {
  project: string;
  document_number: string;
  title: string;
  status: string;
}

export interface RevisionCreatedRow {
  revision: Versioned & { revision_code: string };
  upload: { method: string; url: string; headers: Record<string, string> };
}

export interface DocumentRevisionRow extends Versioned {
  revision_code: string;
}

export interface TransmittalRow extends Versioned {
  transmittal_number: string;
  status: string;
}

export interface CertificateRow extends Versioned {
  number: string;
  status: string;
}

export interface SummaryRow {
  cached?: boolean;
  [key: string]: unknown;
}

// --- клиенти API-и сохтмон ----------------------------------------------------

/**
 * Клиенти сохтмон бо сессияи ҶУДОГОНА.
 *
 * Ҳамаи дархостҳо бо `Authorization: Bearer` ва `X-Company-ID` мераванд,
 * бинобар ин сессияи саҳифаи тестшаванда даст нахӯрда мемонад.
 */
export class ConstructionApi {
  private readonly createdTasks: string[] = [];
  private readonly createdDefects: string[] = [];
  private readonly createdDocuments: string[] = [];
  private readonly createdInspectionTemplates: string[] = [];
  private readonly createdWbsNodes: string[] = [];
  private projectCache: Promise<ProjectRow> | null = null;
  private membersCache: Promise<MembershipRow[]> | null = null;
  private approverCache: Promise<{ access: string; companyId: string }> | null = null;

  private constructor(
    private readonly request: APIRequestContext,
    private currentSession: Session
  ) {}

  get session(): Session {
    return this.currentSession;
  }

  static async connect(request: APIRequestContext): Promise<ConstructionApi> {
    return new ConstructionApi(request, await apiLogin(request));
  }

  private headers(): Record<string, string> {
    return {
      Authorization: `Bearer ${this.currentSession.access}`,
      "X-Company-ID": this.currentSession.companyId,
      "Content-Type": "application/json",
    };
  }

  /** Ба бадан `expected_version` илова мекунад (optimistic locking). */
  withVersion<T extends object>(body: T, expectedVersion: number): T & { expected_version: number } {
    return { ...body, expected_version: expectedVersion };
  }

  /**
   * Дархости ХОМ — ҳеҷ гоҳ намеафтад, ҳатто ҳангоми 4xx/5xx.
   *
   * `token_expired` ЯК бор навсозӣ мешавад ва `rate_limited` (429) бо таъхири
   * тавсияшудаи сервер такрор мешавад — ҳамон қоидаи `CrmApi.raw`.
   */
  async raw(
    method: "GET" | "POST" | "PATCH" | "DELETE",
    path: string,
    data?: Record<string, unknown>
  ): Promise<RawResponse> {
    let renewed = false;
    for (let attempt = 1; ; attempt += 1) {
      const response = await this.send(method, path, data);
      if (response.status === 401 && !renewed && ConstructionApi.isExpiredToken(response)) {
        renewed = true;
        this.currentSession = await apiLogin(this.request);
        continue;
      }
      if (response.status !== 429 || attempt >= THROTTLE_ATTEMPTS) return response;
      await sleep(retryAfterMs(response));
    }
  }

  private static isExpiredToken(response: RawResponse): boolean {
    const envelope = response.json?.["error"];
    if (envelope === null || typeof envelope !== "object") return false;
    const details = (envelope as Record<string, unknown>)["details"];
    if (details === null || typeof details !== "object") return false;
    return (details as Record<string, unknown>)["reason"] === "token_expired";
  }

  private async send(
    method: "GET" | "POST" | "PATCH" | "DELETE",
    path: string,
    data?: Record<string, unknown>
  ): Promise<RawResponse> {
    const options = { headers: this.headers(), ...(data === undefined ? {} : { data }) };
    const response =
      method === "GET"
        ? await this.request.get(path, options)
        : method === "POST"
          ? await this.request.post(path, options)
          : method === "PATCH"
            ? await this.request.patch(path, options)
            : await this.request.delete(path, options);
    const text = await response.text();
    let json: Record<string, unknown> | null = null;
    try {
      const parsed: unknown = JSON.parse(text);
      if (parsed !== null && typeof parsed === "object") {
        json = parsed as Record<string, unknown>;
      }
    } catch {
      /* ҷавоб JSON нест — матни хом мемонад */
    }
    return { status: response.status(), ok: response.ok(), text, json };
  }

  async get<T>(path: string, params?: Record<string, QueryValue | undefined>): Promise<T> {
    const response = await this.raw("GET", withQuery(path, params));
    if (!response.ok) throw new Error(`GET ${path} -> ${response.status} ${response.text}`);
    return JSON.parse(response.text) as T;
  }

  async post<T>(path: string, data: Record<string, unknown>): Promise<T> {
    const response = await this.raw("POST", path, data);
    if (!response.ok) throw new Error(`POST ${path} -> ${response.status} ${response.text}`);
    return JSON.parse(response.text) as T;
  }

  async patch<T>(path: string, data: Record<string, unknown>): Promise<T> {
    const response = await this.raw("PATCH", path, data);
    if (!response.ok) throw new Error(`PATCH ${path} -> ${response.status} ${response.text}`);
    return JSON.parse(response.text) as T;
  }

  async del(path: string, data?: Record<string, unknown>): Promise<void> {
    const response = await this.raw("DELETE", path, data);
    if (!response.ok && response.status !== 404) {
      throw new Error(`DELETE ${path} -> ${response.status} ${response.text}`);
    }
  }

  // --- контекст: лоиҳа ва аъзоён ---------------------------------------------

  /**
   * Лоиҳаи демо (аз `/projects/`). Модули сохтмон лоиҳаро аз URL мегирад
   * (`/construction/projects/{id}/…`), бинобар ин ҳамаи занҷир як лоиҳаи воқеӣ
   * лозим дорад.
   */
  project(): Promise<ProjectRow> {
    this.projectCache ??= this.get<Paginated<ProjectRow>>(`${API}/projects/`, {
      page_size: 1,
    }).then((page) => {
      const project = page.results[0];
      if (!project) throw new Error("маълумоти демо ягон лоиҳа надорад (seed_foundation --demo?)");
      return project;
    });
    return this.projectCache;
  }

  async projectId(): Promise<string> {
    return (await this.project()).id;
  }

  members(): Promise<MembershipRow[]> {
    this.membersCache ??= this.get<Paginated<MembershipRow>>(`${API}/memberships/`, {
      page_size: 50,
    }).then((page) => page.results);
    return this.membersCache;
  }

  async firstMemberUserId(): Promise<string> {
    const member = (await this.members())[0];
    if (!member) throw new Error("ширкати демо ягон узв надорад");
    return member.user.id;
  }

  /**
   * Корбаре, ки метавонад инспектор бошад.
   *
   * `validate_inspector` (services_inspection) аз инспектор иҷозати
   * `construction.manage`-ро талаб мекунад. Корбари ҶОРИИ сессия (owner) онро
   * дорад — бинобар ин узве, ки почтааш ба сессия мувофиқ аст, интихоб мешавад,
   * вагарна ба узви аввал бармегардем.
   */
  /** ID-и корбари ҶОРИИ сессия (owner) — узве, ки почтааш ба сессия мувофиқ аст. */
  async currentUserId(): Promise<string> {
    const members = await this.members();
    const mine = members.find((row) => row.user.email === this.currentSession.email);
    const chosen = mine ?? members[0];
    if (!chosen) throw new Error("ширкати демо ягон узв надорад");
    return chosen.user.id;
  }

  /**
   * Корбаре, ки метавонад инспектор бошад — корбари ҷорӣ (owner), ки иҷозати
   * `construction.manage`-ро дорад (ниг. `validate_inspector`).
   */
  inspectorUserId(): Promise<string> {
    return this.currentUserId();
  }

  /**
   * ID-и корбари ТАСДИҚКУНАНДА (`APPROVER_USER`) — корбари ДУЮМ.
   *
   * *** ЧАРО ИН ЛОЗИМ ШУД (Phase 13) ***
   * Ҳуҷҷати сохтмон акнун аз дарвозаи ЯГОНАИ лоиҳа мегузарад:
   * `services_document._decide` → `apps.common.approvals.ensure_decision_guards`
   * → `procurement.services_approvals.ensure_decision_guards`. Он ХУД-ТАСДИҚро
   * манъ мекунад ва `422 business_rule_violation` бо
   * `details.reason = "self_approval_forbidden"` мепартояд.
   *
   * То ин мавҷ занҷири E2E маҳз ба ҳамон холигоҳ такя мекард: он худи корбари
   * ҷориро ба рӯйхати тасдиқкунандагон мемонд ва баъд бо ҳамон сессия
   * `approve/` мезад. Ҳоло ин ғайриимкон аст — ва ин ҲУСН аст, на камбудӣ.
   *
   * Ҳамон нақшаи `approveDailyReportAsApprover`/`verifyDefectAsApprover`:
   * рӯйхати аъзоён аз рӯи почтаи `APPROVER_USER` ҷустуҷӯ мешавад.
   */
  async approverUserId(): Promise<string> {
    const members = await this.members();
    const row = members.find((member) => member.user.email === APPROVER_USER.identifier);
    if (!row) {
      throw new Error(
        `Корбари ${APPROVER_USER.identifier} узви ширкати демо нест. ` +
          "Занҷири тасдиқи ҳуҷҷат корбари ДУЮМро талаб мекунад (худ-тасдиқ манъ аст)."
      );
    }
    return row.user.id;
  }

  // --- сессияи ДУЮМ (тасдиқкунанда) ------------------------------------------
  //
  // Сессияи ҷудогонаи корбари `APPROVER_USER`. Кэш мешавад — як воридшавӣ барои
  // тамоми worker кофист.

  private approverSession(): Promise<{ access: string; companyId: string }> {
    this.approverCache ??= (async () => {
      const response = await this.request.post(`${API}/auth/login/`, { data: APPROVER_USER });
      if (!response.ok()) {
        throw new Error(
          `Воридшавии тасдиқкунанда ноком шуд -> ${response.status()} ${await response.text()}. ` +
            `Корбари ${APPROVER_USER.identifier} бояд узви фаъоли ширкати демо бошад.`
        );
      }
      const body = (await response.json()) as {
        access: string;
        companies: { id: string }[];
      };
      const company = body.companies[0];
      if (!company) throw new Error("тасдиқкунанда узви ягон ширкат нест");
      return { access: body.access, companyId: company.id };
    })();
    return this.approverCache;
  }

  private async postAsApprover<T>(path: string, data: Record<string, unknown>): Promise<T> {
    const session = await this.approverSession();
    const response = await this.request.post(path, {
      headers: {
        Authorization: `Bearer ${session.access}`,
        "X-Company-ID": session.companyId,
        "Content-Type": "application/json",
      },
      data,
    });
    const text = await response.text();
    if (!response.ok()) throw new Error(`POST ${path} (approver) -> ${response.status()} ${text}`);
    return JSON.parse(text) as T;
  }

  /**
   * Ҳисоботро аз номи корбари ДИГАР тасдиқ мекунад — «муаллиф худаш тасдиқ
   * намекунад» (ниг. `services_daily._ensure_not_self_approval`).
   */
  approveDailyReportAsApprover(report: DailyReportRow, reason = "e2e: тасдиқ"): Promise<DailyReportRow> {
    return this.postAsApprover<DailyReportRow>(
      `${CONSTRUCTION_API}/daily-reports/${report.id}/approve/`,
      this.withVersion({ reason }, report.row_version)
    );
  }

  /**
   * Нуқсро аз номи корбари ДИГАР тасдиқ/рад мекунад — «ҳалкунанда худаш қабул
   * намекунад» (ниг. `services_defect.verify_defect`).
   */
  verifyDefectAsApprover(row: DefectRow, passed: boolean): Promise<DefectRow> {
    return this.postAsApprover<DefectRow>(
      `${CONSTRUCTION_API}/defects/${row.id}/verify/`,
      this.withVersion({ passed, note: "e2e" }, row.row_version)
    );
  }

  /**
   * Санҷишро аз номи корбари ДИГАР тасдиқ мекунад — тасдиқкунанда набояд
   * инспектор бошад (ниг. `services_inspection`: `self_approval_forbidden`).
   */
  approveInspectionAsApprover(
    row: InspectionRow,
    decision: "approved" | "rejected"
  ): Promise<Record<string, unknown>> {
    return this.postAsApprover<Record<string, unknown>>(
      `${CONSTRUCTION_API}/inspections/${row.id}/approve/`,
      this.withVersion({ decision, comment: "e2e" }, row.row_version)
    );
  }

  // --- WBS -------------------------------------------------------------------

  /** Гиреҳи решагӣ (фаза) — ҳамеша `draft`. */
  async createWbsRoot(projectId: string, overrides: Record<string, unknown> = {}): Promise<WbsNodeRow> {
    const node = await this.post<WbsNodeRow>(projectApi(projectId, "wbs/"), {
      node_type: "phase",
      code: e2eSuffix("WBS"),
      name: "E2E фаза",
      ...overrides,
    });
    this.createdWbsNodes.push(node.id);
    return node;
  }

  /** Бастаи корӣ (work package) дар зери гиреҳи волид. */
  async createWorkPackage(projectId: string, parentId: string): Promise<WbsNodeRow> {
    const node = await this.post<WbsNodeRow>(projectApi(projectId, "wbs/"), {
      parent: parentId,
      node_type: "work_package",
      code: e2eSuffix("WP"),
      name: "E2E бастаи корӣ",
      weight: "10.00",
    });
    this.createdWbsNodes.push(node.id);
    return node;
  }

  wbsNode(nodeId: string): Promise<WbsNodeRow> {
    return this.get<WbsNodeRow>(`${CONSTRUCTION_API}/wbs/${nodeId}/`);
  }

  changeWbsStatus(node: WbsNodeRow, toStatus: string): Promise<WbsNodeRow> {
    return this.post<WbsNodeRow>(
      `${CONSTRUCTION_API}/wbs/${node.id}/status/`,
      this.withVersion({ to_status: toStatus }, node.row_version)
    );
  }

  moveWbs(node: WbsNodeRow, newParent: string | null): Promise<WbsNodeRow> {
    return this.post<WbsNodeRow>(
      `${CONSTRUCTION_API}/wbs/${node.id}/move/`,
      this.withVersion({ new_parent: newParent }, node.row_version)
    );
  }

  reorderWbs(projectId: string, parent: string | null, orderedIds: string[]): Promise<WbsNodeRow[]> {
    return this.post<WbsNodeRow[]>(projectApi(projectId, "wbs/reorder/"), {
      parent,
      ordered_ids: orderedIds,
    });
  }

  // --- Ҷадвал, вобастагӣ, marra, baseline ------------------------------------

  /** Ҷадвали лоиҳа — сохтан ИДЕМПОТЕНТ аст (`OneToOne`). */
  ensureSchedule(projectId: string): Promise<ScheduleRow> {
    return this.post<ScheduleRow>(projectApi(projectId, "schedule/"), {
      name: "E2E ҷадвал",
    });
  }

  createScheduleEntry(projectId: string, nodeId: string): Promise<ScheduleEntryRow> {
    return this.post<ScheduleEntryRow>(projectApi(projectId, "schedule/entries/"), {
      node: nodeId,
      planned_start: isoDate(0),
      planned_end: isoDate(14),
    });
  }

  /**
   * Камони нав дар граф. `expected_version` версияи ГРАФ (сатри ҷадвал) аст, на
   * худи вобастагӣ — бинобар ин версия аз `schedule` гирифта мешавад.
   */
  createDependency(
    projectId: string,
    predecessor: string,
    successor: string,
    scheduleVersion: number
  ): Promise<DependencyRow> {
    return this.post<DependencyRow>(
      projectApi(projectId, "dependencies/"),
      this.withVersion({ predecessor, successor, dependency_type: "finish_to_start" }, scheduleVersion)
    );
  }

  /** Кӯшиши сохтани камон — ҳатто ҳангоми давра намеафтад (барои санҷиши давра). */
  tryCreateDependency(
    projectId: string,
    predecessor: string,
    successor: string,
    scheduleVersion: number
  ): Promise<RawResponse> {
    return this.raw(
      "POST",
      projectApi(projectId, "dependencies/"),
      this.withVersion({ predecessor, successor, dependency_type: "finish_to_start" }, scheduleVersion)
    );
  }

  createMilestone(projectId: string, nodeId?: string): Promise<MilestoneRow> {
    return this.post<MilestoneRow>(projectApi(projectId, "milestones/"), {
      code: e2eSuffix("MS"),
      name: "E2E marra",
      planned_date: isoDate(30),
      is_critical: true,
      ...(nodeId ? { node: nodeId } : {}),
    });
  }

  changeMilestoneStatus(
    projectId: string,
    milestone: MilestoneRow,
    toStatus: string,
    actualDate?: string
  ): Promise<MilestoneRow> {
    // Гузариш ба `achieved` санаи ВОҚЕИРО ҲАТМӢ мехоҳад (ниг.
    // `services_schedule.change_milestone_status`) ва он набояд дар оянда бошад —
    // бинобар ин барои «расид» ба таври пешфарз санаи имрӯз фиристода мешавад.
    const resolvedActual =
      actualDate ?? (toStatus === "achieved" ? isoDate(0) : undefined);
    return this.post<MilestoneRow>(
      projectApi(projectId, `milestones/${milestone.id}/change-status/`),
      this.withVersion(
        { to_status: toStatus, ...(resolvedActual ? { actual_date: resolvedActual } : {}) },
        milestone.row_version
      )
    );
  }

  captureBaseline(projectId: string, scheduleVersion: number): Promise<Versioned> {
    // `reason` дар `ScheduleBaselineCaptureSerializer` ҲАТМист (майдони маҷбурӣ).
    return this.post<Versioned>(
      projectApi(projectId, "baselines/"),
      this.withVersion(
        { name: e2eSuffix("BL"), reason: "e2e: сабти baseline", supersede: true },
        scheduleVersion
      )
    );
  }

  compareBaseline(projectId: string, baselineId: string): Promise<Record<string, unknown>> {
    return this.post<Record<string, unknown>>(
      projectApi(projectId, `baselines/${baselineId}/compare/`),
      {}
    );
  }

  criticalPath(projectId: string): Promise<Record<string, unknown>> {
    return this.get<Record<string, unknown>>(projectApi(projectId, "schedule/critical-path/"));
  }

  // --- Вазифаҳо --------------------------------------------------------------

  async createTask(projectId: string, overrides: Record<string, unknown> = {}): Promise<TaskRow> {
    const task = await this.post<TaskRow>(`${CONSTRUCTION_API}/tasks/`, {
      project: projectId,
      title: `E2E вазифа ${e2eSuffix("T")}`,
      priority: "normal",
      ...overrides,
    });
    this.createdTasks.push(task.id);
    return task;
  }

  task(taskId: string): Promise<TaskRow> {
    return this.get<TaskRow>(`${CONSTRUCTION_API}/tasks/${taskId}/`);
  }

  /** Гузариши ҳолат — ҳадаф аз `allowed_transitions` гирифта мешавад. */
  transitionTask(task: TaskRow, toStatus: string, reason?: string): Promise<TaskRow> {
    return this.post<TaskRow>(
      `${CONSTRUCTION_API}/tasks/${task.id}/transition/`,
      this.withVersion({ to_status: toStatus, ...(reason ? { reason } : {}) }, task.row_version)
    );
  }

  /** Ҳамон гузариш, вале намеафтад — барои санҷиши блоки рӯйхати санҷиш ва ғ. */
  tryTransitionTask(task: TaskRow, toStatus: string, reason?: string): Promise<RawResponse> {
    return this.raw(
      "POST",
      `${CONSTRUCTION_API}/tasks/${task.id}/transition/`,
      this.withVersion({ to_status: toStatus, ...(reason ? { reason } : {}) }, task.row_version)
    );
  }

  /**
   * Занҷири гузаришҳоро пай дар пай татбиқ мекунад ва версияро ҳар бор аз
   * ҷавоби охирин мегирад — ҳамин тавр ягон `expected_version`-и кӯҳна намемонад.
   */
  async transitionTaskThrough(task: TaskRow, statuses: readonly string[]): Promise<TaskRow> {
    let current = task;
    for (const status of statuses) {
      current = await this.transitionTask(current, status, "e2e");
    }
    return current;
  }

  /**
   * Вазифаро бо роҳи ПЕШРАВАНДА то ҳолати ҳадаф мебарад.
   *
   * Дар ҳар қадам ҳадаф аз ХУДИ `allowed_transitions` (манбаи ягонаи ҳақиқат)
   * интихоб мешавад: гузариши бо индекси наздиктарин ба ҳадаф гирифта мешавад,
   * бинобар ин тест ба матритсаи сахткодшуда вобаста намемонад ва ба ҳолатҳои
   * канорӣ (`blocked`, `cancelled`) намеафтад.
   */
  async driveTaskTo(task: TaskRow, target: string): Promise<TaskRow> {
    const order = CONSTRUCTION_TASK_ORDER;
    const targetIndex = order.indexOf(target);
    let current = task;
    for (let step = 0; step < 10; step += 1) {
      if (current.status === target) return current;
      const currentIndex = order.indexOf(current.status);
      const forward = current.allowed_transitions
        .map((transition) => transition.to_status)
        .filter((status) => order.indexOf(status) > currentIndex && order.indexOf(status) <= targetIndex)
        .sort((a, b) => order.indexOf(b) - order.indexOf(a));
      const next = forward[0];
      if (next === undefined) {
        throw new Error(
          `аз ҳолати "${current.status}" ба "${target}" роҳи пешраванда нест ` +
            `(иҷозатдодашуда: ${current.allowed_transitions.map((t) => t.to_status).join(", ")})`
        );
      }
      current = await this.transitionTask(current, next, "e2e");
    }
    throw new Error(`ба ҳолати "${target}" дар 10 қадам нарасид (ҳолати ҷорӣ "${current.status}")`);
  }

  assignTask(task: TaskRow, responsibleUser: string, assignees: string[] = []): Promise<TaskRow> {
    return this.post<TaskRow>(
      `${CONSTRUCTION_API}/tasks/${task.id}/assign/`,
      this.withVersion({ responsible_user: responsibleUser, assignees }, task.row_version)
    );
  }

  addChecklistItem(task: TaskRow, text: string, isRequired = true): Promise<ChecklistItemRow> {
    return this.post<ChecklistItemRow>(
      `${CONSTRUCTION_API}/tasks/${task.id}/checklist/`,
      this.withVersion({ text, is_required: isRequired }, task.row_version)
    );
  }

  completeChecklistItem(task: TaskRow, itemId: string): Promise<ChecklistItemRow> {
    return this.post<ChecklistItemRow>(
      `${CONSTRUCTION_API}/tasks/${task.id}/checklist/${itemId}/complete/`,
      this.withVersion({}, task.row_version)
    );
  }

  taskAllowedActions(taskId: string): Promise<{ to_status: string }[]> {
    return this.get<{ to_status: string }[]>(`${CONSTRUCTION_API}/tasks/${taskId}/allowed-actions/`);
  }

  // --- Ҳисоботи рӯзона -------------------------------------------------------

  /**
   * Санаи БЕНАЗИРи гузашта барои ҳисоботи рӯзона.
   *
   * Калиди ягонагӣ `(project, report_date, shift)` аст; ду тест (ва ду worker)
   * бо санаи собити «имрӯз» ҳамон банро месохтанд ва дуюмаш 409 мегирифт.
   * Санаи тасодуфии гузашта (то ~10 сол) бархӯрдро амалан нест мекунад, ва
   * `createDailyReport` дар ҳолати нодир бо санаи нав такрор мекунад.
   */
  private uniqueReportDate(): string {
    return isoDate(-(1 + Math.floor(Math.random() * 3650)));
  }

  async createDailyReport(
    projectId: string,
    overrides: Record<string, unknown> = {}
  ): Promise<DailyReportRow> {
    const hasFixedDate = overrides["report_date"] !== undefined;
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const response = await this.raw("POST", `${CONSTRUCTION_API}/daily-reports/`, {
        project: projectId,
        report_date: this.uniqueReportDate(),
        shift: "day",
        worker_count: 12,
        site_conditions: "E2E: майдон омода",
        ...overrides,
      });
      if (response.ok) return JSON.parse(response.text) as DailyReportRow;
      // Бархӯрди банд танҳо ҳангоми санаи худсохт такрор карда мешавад.
      if (response.status === 409 && !hasFixedDate) continue;
      throw new Error(`POST /daily-reports/ -> ${response.status} ${response.text}`);
    }
    throw new Error("daily report: санаи беназир ёфт нашуд");
  }

  submitDailyReport(report: DailyReportRow, reason = "e2e: пешниҳод"): Promise<DailyReportRow> {
    return this.post<DailyReportRow>(
      `${CONSTRUCTION_API}/daily-reports/${report.id}/submit/`,
      this.withVersion({ reason }, report.row_version)
    );
  }

  approveDailyReport(report: DailyReportRow, reason = "e2e: тасдиқ"): Promise<DailyReportRow> {
    return this.post<DailyReportRow>(
      `${CONSTRUCTION_API}/daily-reports/${report.id}/approve/`,
      this.withVersion({ reason }, report.row_version)
    );
  }

  rejectDailyReport(report: DailyReportRow, reason = "e2e: рад"): Promise<DailyReportRow> {
    return this.post<DailyReportRow>(
      `${CONSTRUCTION_API}/daily-reports/${report.id}/reject/`,
      this.withVersion({ reason }, report.row_version)
    );
  }

  reopenDailyReport(report: DailyReportRow, reason = "e2e: бозкушоӣ"): Promise<DailyReportRow> {
    return this.post<DailyReportRow>(
      `${CONSTRUCTION_API}/daily-reports/${report.id}/reopen/`,
      this.withVersion({ reason }, report.row_version)
    );
  }

  dailyReport(id: string): Promise<DailyReportRow> {
    return this.get<DailyReportRow>(`${CONSTRUCTION_API}/daily-reports/${id}/`);
  }

  // --- Ҷойгиршавӣ ------------------------------------------------------------

  /** Ҷойгиршавии сатҳи лоиҳа — амал ИДЕМПОТЕНТ аст. */
  createLocation(projectId: string): Promise<LocationRow> {
    return this.post<LocationRow>(`${CONSTRUCTION_API}/locations/`, {
      project: projectId,
      kind: "project",
    });
  }

  // --- Пешрафт ва ченкунӣ ----------------------------------------------------

  createMeasurement(nodeId: string, overrides: Record<string, unknown> = {}): Promise<MeasurementRow> {
    return this.post<MeasurementRow>(`${CONSTRUCTION_API}/measurements/`, {
      wbs_node: nodeId,
      unit: "m3",
      planned_quantity: "100.00",
      completed_quantity: "40.00",
      note: "E2E ченкунӣ",
      idempotency_key: randomUUID(),
      ...overrides,
    });
  }

  submitMeasurement(row: MeasurementRow): Promise<MeasurementRow> {
    return this.post<MeasurementRow>(
      `${CONSTRUCTION_API}/measurements/${row.id}/submit/`,
      this.withVersion({}, row.row_version)
    );
  }

  approveMeasurement(row: MeasurementRow, reason = "e2e: тасдиқ"): Promise<MeasurementRow> {
    return this.post<MeasurementRow>(
      `${CONSTRUCTION_API}/measurements/${row.id}/approve/`,
      this.withVersion({ reason }, row.row_version)
    );
  }

  createProgressUpdate(nodeId: string, percent = "40.00"): Promise<ProgressUpdateRow> {
    return this.post<ProgressUpdateRow>(`${CONSTRUCTION_API}/progress-updates/`, {
      wbs_node: nodeId,
      method: "percent",
      percent,
      note: "E2E пешрафт",
    });
  }

  submitProgressUpdate(row: ProgressUpdateRow): Promise<ProgressUpdateRow> {
    return this.post<ProgressUpdateRow>(
      `${CONSTRUCTION_API}/progress-updates/${row.id}/submit/`,
      this.withVersion({}, row.row_version)
    );
  }

  approveProgressUpdate(row: ProgressUpdateRow, reason = "e2e: тасдиқ"): Promise<ProgressUpdateRow> {
    return this.post<ProgressUpdateRow>(
      `${CONSTRUCTION_API}/progress-updates/${row.id}/approve/`,
      this.withVersion({ reason }, row.row_version)
    );
  }

  projectProgress(projectId: string): Promise<Record<string, unknown>> {
    return this.get<Record<string, unknown>>(projectApi(projectId, "progress/"));
  }

  // --- Санҷиш ва сифат -------------------------------------------------------

  /** Шаблони санҷиш бо ду банд — яке критикӣ (барои сенарияи афтиш). */
  async createInspectionTemplate(): Promise<InspectionTemplateRow> {
    const template = await this.post<InspectionTemplateRow>(
      `${CONSTRUCTION_API}/inspection-templates/`,
      {
        code: e2eSuffix("IT"),
        name: "E2E шаблони санҷиш",
        inspection_type: "structural",
        items: [
          { code: "ITM-1", title: "Банди муқаррарӣ", is_critical: false, requires_evidence: false },
          { code: "ITM-2", title: "Банди критикӣ", is_critical: true, requires_evidence: false },
        ],
      }
    );
    this.createdInspectionTemplates.push(template.id);
    return template;
  }

  createInspection(
    projectId: string,
    templateId: string,
    locationId?: string
  ): Promise<InspectionRow> {
    return this.post<InspectionRow>(`${CONSTRUCTION_API}/inspections/`, {
      project: projectId,
      template: templateId,
      title: `E2E санҷиш ${e2eSuffix("I")}`,
      ...(locationId ? { location: locationId } : {}),
    });
  }

  inspection(id: string): Promise<InspectionRow> {
    return this.get<InspectionRow>(`${CONSTRUCTION_API}/inspections/${id}/`);
  }

  async scheduleInspection(row: InspectionRow, inspector?: string): Promise<InspectionRow> {
    // `InspectionScheduleSerializer` ҳам `scheduled_at` ва ҳам `inspector`-ро
    // ҲАТМӢ мехоҳад; бе инспектор нақшакашӣ 400 медиҳад ва `start/` низ
    // инспекторро талаб мекунад. Агар инспектор дода нашуда бошад, корбари
    // ҷориро мегирем (ӯ иҷозати `construction.manage`-ро дорад).
    const who = inspector ?? (await this.inspectorUserId());
    return this.post<InspectionRow>(
      `${CONSTRUCTION_API}/inspections/${row.id}/schedule/`,
      this.withVersion({ scheduled_at: isoInHours(24), inspector: who }, row.row_version)
    );
  }

  startInspection(row: InspectionRow): Promise<InspectionRow> {
    return this.post<InspectionRow>(
      `${CONSTRUCTION_API}/inspections/${row.id}/start/`,
      this.withVersion({}, row.row_version)
    );
  }

  /**
   * Сабти натиҷаҳо. `results` калиди банд -> `pass`/`fail`. Агар банди критикӣ
   * `fail` бошад, service натиҷаро `failed` мебарорад.
   */
  submitInspectionResults(
    row: InspectionRow,
    results: { item_key: string; result: string; severity?: string }[]
  ): Promise<InspectionRow> {
    // Банди АФТОДА (`fail`) вазниниро ҲАТМӢ мехоҳад (ниг. хатои
    // `Банди афтода вазнинӣ талаб мекунад`); барои `pass` он маъно надорад.
    const items = results.map((item) => ({
      item_key: item.item_key,
      result: item.result,
      ...(item.result === "fail" ? { severity: item.severity ?? "major" } : {}),
    }));
    return this.post<InspectionRow>(
      `${CONSTRUCTION_API}/inspections/${row.id}/submit-results/`,
      this.withVersion({ items }, row.row_version)
    );
  }

  approveInspection(row: InspectionRow, decision: "approved" | "rejected"): Promise<Record<string, unknown>> {
    return this.post<Record<string, unknown>>(
      `${CONSTRUCTION_API}/inspections/${row.id}/approve/`,
      this.withVersion({ decision, comment: "e2e" }, row.row_version)
    );
  }

  /** Калидҳои бандҳои санҷиш аз snapshot ё натиҷаҳо. */
  static inspectionItemKeys(row: InspectionRow): { item_key: string; is_critical: boolean }[] {
    if (row.item_results.length > 0) {
      return row.item_results.map((item) => ({ item_key: item.item_key, is_critical: item.is_critical }));
    }
    const snapshotItems = (row.template_snapshot["items"] as unknown) ?? [];
    if (!Array.isArray(snapshotItems)) return [];
    return snapshotItems.flatMap((item): { item_key: string; is_critical: boolean }[] => {
      if (item === null || typeof item !== "object") return [];
      const row2 = item as Record<string, unknown>;
      const key = row2["code"] ?? row2["item_key"] ?? row2["key"];
      if (typeof key !== "string") return [];
      return [{ item_key: key, is_critical: row2["is_critical"] === true }];
    });
  }

  createCertificate(projectId: string, inspectionId?: string): Promise<CertificateRow> {
    return this.post<CertificateRow>(`${CONSTRUCTION_API}/certificates/`, {
      project: projectId,
      number: e2eSuffix("CERT"),
      certificate_type: "work_acceptance",
      issuer: "E2E комиссия",
      issue_date: isoDate(0),
      ...(inspectionId ? { inspection: inspectionId } : {}),
    });
  }

  /**
   * Скани сертификатро ВОҚЕАН бор мекунад: `request-upload` -> presigned PUT ->
   * `complete-upload`. Бе файли `ready` `issue/` бо `file_not_ready` меафтад
   * (ниг. `services_inspection.issue_certificate`). Сертификати нав бо
   * версияи тоза бармегардад.
   */
  async attachCertificateFile(cert: CertificateRow): Promise<CertificateRow> {
    const text = `E2E certificate ${cert.number}\n`;
    const bytes = Buffer.from(text, "utf8");
    const checksum = createHash("sha256").update(text, "utf8").digest("hex");
    const created = await this.post<{
      certificate: CertificateRow;
      upload: { method: string; url: string; headers: Record<string, string> };
    }>(
      `${CONSTRUCTION_API}/certificates/${cert.id}/request-upload/`,
      this.withVersion(
        { filename: "cert.pdf", content_type: "application/pdf", size: bytes.byteLength },
        cert.row_version
      )
    );
    await this.putPresigned(created.upload, bytes);
    // `request-upload` версияро бумп кард — версияи тоза аз ҷавоб гирифта мешавад.
    return this.post<CertificateRow>(
      `${CONSTRUCTION_API}/certificates/${cert.id}/complete-upload/`,
      this.withVersion({ checksum }, created.certificate.row_version)
    );
  }

  issueCertificate(row: CertificateRow): Promise<CertificateRow> {
    return this.post<CertificateRow>(
      `${CONSTRUCTION_API}/certificates/${row.id}/issue/`,
      this.withVersion({}, row.row_version)
    );
  }

  // --- Нуқсҳо ----------------------------------------------------------------

  async createDefect(projectId: string, locationId: string): Promise<DefectRow> {
    const defect = await this.post<DefectRow>(`${CONSTRUCTION_API}/defects/`, {
      project: projectId,
      location: locationId,
      title: `E2E нуқс ${e2eSuffix("D")}`,
      severity: "high",
      category: "finishing",
      description: "E2E: тавсифи нуқс",
    });
    this.createdDefects.push(defect.id);
    return defect;
  }

  defect(id: string): Promise<DefectRow> {
    return this.get<DefectRow>(`${CONSTRUCTION_API}/defects/${id}/`);
  }

  assignDefect(row: DefectRow, assignedTo: string): Promise<DefectRow> {
    return this.post<DefectRow>(
      `${CONSTRUCTION_API}/defects/${row.id}/assign/`,
      this.withVersion({ assigned_to: assignedTo, note: "e2e" }, row.row_version)
    );
  }

  /**
   * Гузариши ОДДИИ ҳолати нуқс (`open`/`in_progress`/`ready_for_review`/…).
   *
   * `resolve` танҳо аз `in_progress` ё `ready_for_review` иҷозат дода мешавад
   * (ниг. матритсаи `DEFECT_TRANSITIONS` дар `services_defect`), бинобар ин
   * нуқси навтаъиншуда пеш аз ҳал бо ин роҳ ба `in_progress` бурда мешавад.
   */
  changeDefectStatus(row: DefectRow, toStatus: string, reason?: string): Promise<DefectRow> {
    return this.post<DefectRow>(
      `${CONSTRUCTION_API}/defects/${row.id}/status/`,
      this.withVersion({ to_status: toStatus, ...(reason ? { reason } : {}) }, row.row_version)
    );
  }

  /** Нуқсро ба `in_progress` мебарад ва сатри навро бо версияи тоза бармегардонад. */
  startDefect(row: DefectRow): Promise<DefectRow> {
    return this.changeDefectStatus(row, "in_progress");
  }

  resolveDefect(row: DefectRow, note = "e2e: ҳал шуд"): Promise<DefectRow> {
    return this.post<DefectRow>(
      `${CONSTRUCTION_API}/defects/${row.id}/resolve/`,
      this.withVersion({ note }, row.row_version)
    );
  }

  verifyDefect(row: DefectRow, passed: boolean): Promise<DefectRow> {
    return this.post<DefectRow>(
      `${CONSTRUCTION_API}/defects/${row.id}/verify/`,
      this.withVersion({ passed, note: "e2e" }, row.row_version)
    );
  }

  reopenDefect(row: DefectRow, reason = "e2e: дубора кушода шуд"): Promise<DefectRow> {
    return this.post<DefectRow>(
      `${CONSTRUCTION_API}/defects/${row.id}/reopen/`,
      this.withVersion({ reason }, row.row_version)
    );
  }

  defectAllowedActions(id: string): Promise<DefectActionRow[]> {
    return this.get<DefectActionRow[]>(`${CONSTRUCTION_API}/defects/${id}/allowed-actions/`);
  }

  // --- Ҳуҷҷатҳо --------------------------------------------------------------

  async createDocument(projectId: string): Promise<DocumentRow> {
    const doc = await this.post<DocumentRow>(`${CONSTRUCTION_API}/documents/`, {
      project: projectId,
      document_number: e2eSuffix("DOC"),
      title: `E2E ҳуҷҷат ${e2eSuffix("DT")}`,
      doc_type: "drawing",
      discipline: "architectural",
    });
    this.createdDocuments.push(doc.id);
    return doc;
  }

  document(id: string): Promise<DocumentRow> {
    return this.get<DocumentRow>(`${CONSTRUCTION_API}/documents/${id}/`);
  }

  /**
   * Ревизияи нав + боркунии ВОҚЕӢ ба presigned PUT + анҷом.
   *
   * Боркунӣ бо худи `request`-и Playwright иҷро мешавад — маҳз ҳамон коре, ки
   * клиенти воқеӣ мекунад. Бе он `complete/` бо «файл ёфт нашуд» меафтод.
   */
  async attachRevision(doc: DocumentRow): Promise<{ document: DocumentRow; revisionId: string }> {
    const text = `E2E revision ${doc.document_number}\n`;
    const bytes = Buffer.from(text, "utf8");
    const checksum = createHash("sha256").update(text, "utf8").digest("hex");
    const created = await this.post<RevisionCreatedRow>(
      `${CONSTRUCTION_API}/documents/${doc.id}/revisions/`,
      this.withVersion(
        {
          revision_code: "A",
          filename: "e2e.pdf",
          content_type: "application/pdf",
          size: bytes.byteLength,
          checksum,
          notes: "e2e",
        },
        doc.row_version
      )
    );
    await this.putPresigned(created.upload, bytes);
    // Баъди боркунӣ версияи ҳуҷҷат бумп шуд — версияи тозаро мегирем.
    const fresh = await this.document(doc.id);
    const completedRevision = await this.post<DocumentRevisionRow>(
      `${CONSTRUCTION_API}/documents/${doc.id}/revisions/${created.revision.id}/complete/`,
      this.withVersion({ checksum }, fresh.row_version)
    );
    const withRevision = await this.document(doc.id);
    return { document: withRevision, revisionId: completedRevision.id };
  }

  submitDocumentReview(doc: DocumentRow, approverIds: string[]): Promise<DocumentRow> {
    return this.post<DocumentRow>(
      `${CONSTRUCTION_API}/documents/${doc.id}/submit-review/`,
      this.withVersion({ approver_ids: approverIds }, doc.row_version)
    );
  }

  /**
   * Ҳуҷҷатро аз номи корбари ДИГАР тасдиқ мекунад.
   *
   * *** ЧАРО СЕССИЯИ ДУЮМ ***
   * `services_document._decide` дарвозаи ЯГОНАИ лоиҳаро даъват мекунад
   * (`ensure_decision_guards`), ки худ-тасдиқро бо `422
   * business_rule_violation` (`details.reason = "self_approval_forbidden"`)
   * манъ мекунад. Муаллифи ҳуҷҷат корбари ҷорист, бинобар ин қарор БОЯД аз
   * ҷониби `APPROVER_USER` равад — ҳамон намунаи
   * `approveDailyReportAsApprover` ва `verifyDefectAsApprover`.
   *
   * Методи кӯҳнаи бе сессияи дуюм ҚАСДАН нест: он ҳамеша 422 медод ва танҳо
   * ба нусхабардории хатои занҷир мебурд.
   */
  approveDocumentAsApprover(doc: DocumentRow): Promise<DocumentRow> {
    return this.postAsApprover<DocumentRow>(
      `${CONSTRUCTION_API}/documents/${doc.id}/approve/`,
      this.withVersion({ comment: "e2e" }, doc.row_version)
    );
  }

  issueDocument(doc: DocumentRow): Promise<DocumentRow> {
    return this.post<DocumentRow>(
      `${CONSTRUCTION_API}/documents/${doc.id}/issue/`,
      this.withVersion({ reason: "e2e" }, doc.row_version)
    );
  }

  createTransmittal(projectId: string, documentIds: string[], recipientIds: string[]): Promise<TransmittalRow> {
    return this.post<TransmittalRow>(`${CONSTRUCTION_API}/transmittals/`, {
      project: projectId,
      transmittal_number: e2eSuffix("TR"),
      subject: "E2E transmittal",
      purpose: "for_information",
      document_ids: documentIds,
      recipient_ids: recipientIds,
    });
  }

  issueTransmittal(row: TransmittalRow): Promise<TransmittalRow> {
    return this.post<TransmittalRow>(
      `${CONSTRUCTION_API}/transmittals/${row.id}/issue/`,
      this.withVersion({}, row.row_version)
    );
  }

  acknowledgeTransmittal(row: TransmittalRow): Promise<TransmittalRow> {
    return this.post<TransmittalRow>(
      `${CONSTRUCTION_API}/transmittals/${row.id}/acknowledge/`,
      this.withVersion({}, row.row_version)
    );
  }

  // --- Таҳлил ва timeline ----------------------------------------------------

  summary(projectId?: string): Promise<SummaryRow> {
    return this.get<SummaryRow>(`${CONSTRUCTION_API}/analytics/summary/`, {
      ...(projectId ? { project: projectId } : {}),
    });
  }

  timeline(projectId?: string): Promise<Paginated<Record<string, unknown>>> {
    return this.get<Paginated<Record<string, unknown>>>(`${CONSTRUCTION_API}/timeline/`, {
      ...(projectId ? { project: projectId } : {}),
      page_size: 20,
    });
  }

  // --- боркунии presigned ----------------------------------------------------

  private async putPresigned(
    upload: { method: string; url: string; headers: Record<string, string> },
    bytes: Buffer
  ): Promise<void> {
    // URL метавонад нисбӣ бошад (LocalFileStorage) — контексти `request` онро
    // нисбат ба `baseURL` ҳал мекунад.
    const response = await this.request.fetch(upload.url, {
      method: upload.method,
      headers: upload.headers,
      data: bytes,
    });
    if (!response.ok()) {
      throw new Error(`presigned PUT -> ${response.status()} ${await response.text()}`);
    }
  }

  // --- тозакунӣ --------------------------------------------------------------

  /**
   * Ҳамаи объектҳои сохташуда ба бойгонӣ мераванд. Хатоҳо фурӯ бурда мешаванд —
   * тозакунӣ ҳеҷ гоҳ набояд тестро аз кор андозад.
   */
  async cleanup(): Promise<void> {
    for (const id of this.createdDefects) {
      await this.quietArchive(`${CONSTRUCTION_API}/defects/${id}/`, `${CONSTRUCTION_API}/defects/${id}/archive/`);
    }
    for (const id of this.createdTasks) {
      await this.quietArchive(`${CONSTRUCTION_API}/tasks/${id}/`, `${CONSTRUCTION_API}/tasks/${id}/archive/`);
    }
    for (const id of this.createdDocuments) {
      await this.quietArchive(
        `${CONSTRUCTION_API}/documents/${id}/`,
        `${CONSTRUCTION_API}/documents/${id}/archive/`
      );
    }
    for (const id of this.createdInspectionTemplates) {
      await this.quietArchive(
        `${CONSTRUCTION_API}/inspection-templates/${id}/`,
        `${CONSTRUCTION_API}/inspection-templates/${id}/archive/`
      );
    }
    // Гиреҳҳои WBS ба ТАРТИБИ БАРЪАКС (фарзандон пеш аз волидон) бойгонӣ
    // мешаванд, вагарна дарахт байни давидани тестҳо номаҳдуд калон мешуд ва
    // гиреҳи нав дар анбӯҳи гиреҳҳои кӯҳна гум мегашт.
    for (const id of [...this.createdWbsNodes].reverse()) {
      await this.quietArchive(
        `${CONSTRUCTION_API}/wbs/${id}/`,
        `${CONSTRUCTION_API}/wbs/${id}/archive/`
      );
    }
  }

  private async quietArchive(detailPath: string, archivePath: string): Promise<void> {
    try {
      const detail = await this.raw("GET", detailPath);
      if (!detail.ok || detail.json === null) return;
      const version = detail.json["row_version"];
      if (typeof version !== "number") return;
      await this.raw("POST", archivePath, { expected_version: version, reason: "e2e cleanup" });
    } catch {
      /* тозакунӣ ҳеҷ гоҳ набояд тестро аз кор андозад */
    }
  }
}

// --- ёридиҳандаҳои UI ---------------------------------------------------------

/**
 * Сарлавҳаи `<h1>`-и модул — ЯГОНА аломати боэътимоди омодагии саҳифа.
 *
 * Ҳамаи саҳифаҳои сохтмон `ConstructionPageHeader`-ро истифода мебаранд, ки
 * маҳз як `<h1>` render мекунад. Бинобар ин интизорӣ ба он баста мешавад, на ба
 * атрибути shell (модули сохтмон wrapper-и умумии `data-hydrated` надорад).
 */
export function constructionHeading(page: Page): Locator {
  return page.getByRole("heading", { level: 1 });
}

/** Кушодани саҳифаи сохтмон ва интизори сарлавҳаи воқеӣ. */
export async function gotoConstruction(page: Page, path: string): Promise<void> {
  await page.goto(path);
  await expect(constructionHeading(page).first()).toBeVisible();
}

/**
 * Кушодани саҳифа ва интизори ҶАВОБИ ВОҚЕИИ GET ба бахши API — исботи он, ки
 * саҳифа маълумоти зинда гирифт, на placeholder.
 */
export async function gotoConstructionWithData(
  page: Page,
  path: string,
  apiFragment: string
): Promise<void> {
  const answered = page.waitForResponse(
    (response) =>
      response.url().includes(apiFragment) &&
      response.request().method() === "GET" &&
      response.ok()
  );
  await page.goto(path);
  await answered;
  await expect(constructionHeading(page).first()).toBeVisible();
}

/**
 * Амали mutation-ро иҷро мекунад ва ҶАВОБИ ВОҚЕИИ онро бармегардонад.
 *
 * Ҳамон қоидаи `crmMutation`: аввал худи ҷавоб дида мешавад, то фарқи «дархост
 * нарафт»-ро аз «навигатсия дер кашид» дид.
 */
export async function constructionMutation(
  page: Page,
  action: () => Promise<void>,
  apiFragment: string
): Promise<{ status: number; body: string }> {
  const answered = page.waitForResponse(
    (response) => response.url().includes(apiFragment) && response.request().method() !== "GET"
  );
  await action();
  const response = await answered;
  return { status: response.status(), body: await response.text() };
}

// --- фикстураҳо ---------------------------------------------------------------

export interface ConstructionWorkerFixtures {
  /** Клиенти сохтмон бо сессияи ҷудогона (маълумоти тестӣ, ихтилофи версия). */
  constructionApi: ConstructionApi;
}

/**
 * `test`-и тамдидшуда.
 *
 * Ҳамаи фикстураҳои мавҷуда (`authedPage`, `session`, `backend`) кор мекунанд;
 * `constructionApi` илова мешавад. Файли `fixtures.ts` ДАСТ НАХӮРДА мемонад.
 */
export const test = base.extend<Record<never, never>, ConstructionWorkerFixtures>({
  constructionApi: [
    async ({ playwright }, use, workerInfo) => {
      const request = await playwright.request.newContext({
        baseURL: workerInfo.project.use.baseURL,
      });
      const api = await ConstructionApi.connect(request);
      await use(api);
      await api.cleanup();
      await request.dispose();
    },
    { scope: "worker" },
  ],
});

export { expect } from "@playwright/test";
