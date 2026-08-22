// Клиенти ХУРДИ backend барои тестҳо.
//
// Ду вазифа дорад:
//  1. сессияро БЕ гузаштан аз UI месозад (фикстураи воридшавӣ);
//  2. ба тестҳо имкон медиҳад, ки маълумоти худро созанд ва версияи сабтро
//     «аз паси UI» боло баранд — ҳамин тавр ихтилофи 409 `stale_version`
//     ба таври воқеӣ ба вуҷуд оварда мешавад.
//
// ДИҚҚАТ: токени `refresh` ГАРДИШ мекунад ва такрор истифода шуданаш тамоми
// оилаи токенҳоро бекор мекунад. Бинобар ин ҲАР контекст сессияи худро мегирад
// ва `storageState`-и муштарак истифода намешавад.

import type { APIRequestContext, APIResponse } from "@playwright/test";
import type {
  AllowedActions,
  ApiErrorEnvelope,
  LoginResponse,
  Paginated,
  ProjectRow,
  UnitDetailRow,
  UnitRow,
} from "./types";

export const API = "/api/v1";

/** Калиди localStorage, ки ширкати ҷориро нигоҳ медорад (сирри амниятӣ нест). */
export const COMPANY_STORAGE_KEY = "bh.company";

export const DEMO_USER = {
  identifier: process.env.E2E_USER ?? "owner@demo.buildhub.local",
  password: process.env.E2E_PASSWORD ?? "DemoOwner!2026",
} as const;

export interface Session {
  access: string;
  csrfToken: string;
  companyId: string;
  companyName: string;
  email: string;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * Таъхири тавсияшуда баъди 409/429.
 * Backend `THROTTLE_LOGIN` дорад (пешфарз `10/min`) ва дар лифофаи хато
 * `details.retry_after`-ро бо сония бармегардонад.
 */
function retryAfterMs(payload: string, headers: Record<string, string>): number {
  let seconds = Number(headers["retry-after"] ?? "");
  try {
    const parsed = JSON.parse(payload) as Partial<ApiErrorEnvelope>;
    const hinted = parsed.error?.details?.["retry_after"];
    if (typeof hinted === "number") seconds = hinted;
  } catch {
    /* ҷавоб JSON нест — таъхири пешфарз истифода мешавад */
  }
  if (!Number.isFinite(seconds) || seconds <= 0) seconds = 2;
  return seconds * 1000 + 500;
}

/**
 * Воридшавӣ тавассути API. Cookie-и `bh_refresh` (HttpOnly) ва `bh_csrf` ба
 * ҳамон контексте гузошта мешаванд, ки `request` ба он тааллуқ дорад — агар ин
 * `context.request`-и браузер бошад, саҳифа сессияро худаш барқарор мекунад.
 *
 * 429 `rate_limited` хатои тест НЕСТ: маҷмӯа якчанд сессия месозад ва backend
 * барои `/auth/login/` маҳдудияти суръат дорад — бинобар ин интизор мешавем.
 */
export async function apiLogin(request: APIRequestContext, attempts = 8): Promise<Session> {
  for (let attempt = 1; ; attempt += 1) {
    const response = await request.post(`${API}/auth/login/`, { data: DEMO_USER });
    if (response.ok()) {
      const body = (await response.json()) as LoginResponse;
      const company = body.companies[0];
      if (!company) throw new Error("demo user has no company membership");
      const session: Session = {
        access: body.access,
        csrfToken: body.csrf_token ?? "",
        companyId: company.id,
        companyName: company.name,
        email: body.user.email,
      };
      return selectCompany(request, session);
    }
    const payload = await response.text();
    if (response.status() === 429 && attempt < attempts) {
      await sleep(retryAfterMs(payload, response.headers()));
      continue;
    }
    throw new Error(`login failed: ${response.status()} ${payload}`);
  }
}

/**
 * Интихоби ширкат — қадами ҲАТМӢ.
 *
 * Иҷозатҳо (`/auth/me/` -> `permissions`) аз ҲУДУДИ токени дастрасӣ мебароянд,
 * на аз сарлавҳаи `X-Company-ID`: то интихоби ширкат рӯйхати иҷозатҳо холист ва
 * UI ҳамаи тугмаву роҳҳоро пинҳон мекунад. Сервер интихобро ба сессия мебандад,
 * бинобар ин `refresh`-ҳои минбаъда (аз ҷумла аз худи саҳифа) низ токени
 * ҳудуддорро бармегардонанд.
 */
async function selectCompany(request: APIRequestContext, session: Session): Promise<Session> {
  const response = await request.post(`${API}/auth/select-company/`, {
    headers: {
      Authorization: `Bearer ${session.access}`,
      "X-CSRF-Token": session.csrfToken,
      "Content-Type": "application/json",
    },
    data: { company_id: session.companyId },
  });
  if (!response.ok()) {
    throw new Error(`select-company failed: ${response.status()} ${await response.text()}`);
  }
  const body = (await response.json()) as { access: string };
  return { ...session, access: body.access };
}

export type QueryValue = string | number | boolean;

function withQuery(path: string, params?: Record<string, QueryValue | undefined>): string {
  if (!params) return path;
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") search.set(key, String(value));
  }
  const qs = search.toString();
  return qs ? `${path}?${qs}` : path;
}

/**
 * Backend-и типнок бо сессияи ҶУДОГОНА.
 *
 * Он ҳеҷ гоҳ cookie-и браузерро истифода намебарад: ҳамаи дархостҳо бо
 * `Authorization: Bearer` ва `X-Company-ID` мераванд, бинобар ин сессияи
 * саҳифаи тестшаванда даст нахӯрда мемонад.
 */
export class Backend {
  private readonly createdUnits: string[] = [];
  private readonly createdProjects: string[] = [];

  private constructor(
    private readonly request: APIRequestContext,
    private currentSession: Session
  ) {}

  /** Сессияи ҷорӣ — баъди навсозии токен низ ҳамеша тоза аст. */
  get session(): Session {
    return this.currentSession;
  }

  static async connect(request: APIRequestContext): Promise<Backend> {
    return new Backend(request, await apiLogin(request));
  }

  private headers(): Record<string, string> {
    return {
      Authorization: `Bearer ${this.currentSession.access}`,
      "X-Company-ID": this.currentSession.companyId,
      "Content-Type": "application/json",
    };
  }

  /**
   * Дархостро иҷро мекунад ва ҳангоми ГУЗАШТАНИ МӮҲЛАТИ токен ЯК бор такрор.
   *
   * *** ЧАРО ИН ЛОЗИМ АСТ ***
   * `backend` ба WORKER баста аст ва ЯК бор ворид мешавад, вале токени дастрасӣ
   * ҳамагӣ 15 дақиқа умр дорад. Дар мошини зуд тамоми маҷмӯа ба ин муддат
   * ҷойгир мешавад ва камбудӣ ҳеҷ гоҳ дида намешавад; дар runner-и суст (CI,
   * `E2E_CPU_THROTTLE`) маҷмӯа аз ин дарозтар кор мекунад ва тести тасодуфӣ бо
   * `token_expired` меафтад — ҷои афтиш аз СУРЪАТИ мошин вобаста аст, на аз
   * сенария. Сервер дуруст рафтор мекунад; навсозӣ вазифаи худи ҳарнест.
   */
  private async fetch(
    run: (headers: Record<string, string>) => Promise<APIResponse>
  ): Promise<APIResponse> {
    const response = await run(this.headers());
    if (response.status() !== 401) return response;
    let expired = false;
    try {
      const body = (await response.json()) as Partial<ApiErrorEnvelope>;
      expired = body.error?.details?.["reason"] === "token_expired";
    } catch {
      /* ҷавоб JSON нест — токен сабаб нест */
    }
    if (!expired) return response;
    this.currentSession = await apiLogin(this.request);
    return run(this.headers());
  }

  async get<T>(path: string, params?: Record<string, QueryValue | undefined>): Promise<T> {
    const response = await this.fetch((headers) =>
      this.request.get(withQuery(`${API}${path}`, params), { headers })
    );
    if (!response.ok()) {
      throw new Error(`GET ${path} -> ${response.status()} ${await response.text()}`);
    }
    return (await response.json()) as T;
  }

  async post<T>(path: string, data: Record<string, unknown>): Promise<T> {
    const response = await this.fetch((headers) =>
      this.request.post(`${API}${path}`, { headers, data })
    );
    if (!response.ok()) {
      throw new Error(`POST ${path} -> ${response.status()} ${await response.text()}`);
    }
    return (await response.json()) as T;
  }

  async patch<T>(path: string, data: Record<string, unknown>): Promise<T> {
    const response = await this.fetch((headers) =>
      this.request.patch(`${API}${path}`, { headers, data })
    );
    if (!response.ok()) {
      throw new Error(`PATCH ${path} -> ${response.status()} ${await response.text()}`);
    }
    return (await response.json()) as T;
  }

  /**
   * Забони НИГОҲДОШТАИ корбарро ба тоҷикӣ бармегардонад.
   *
   * *** ЧАРО ИН ЛОЗИМ АСТ — ИН ҶО ЯК СПЕК ТАМОМИ МАҶМӮАРО МЕКУШТ ***
   *
   * Интихоби забон на танҳо дар `localStorage` мемонад: `LocaleProfileSync`
   * онро ба ПРОФИЛИ корбар менависад (`PATCH /auth/me/preferences/`). Ин
   * рафтори ДУРУСТИ маҳсул аст — корбар забонро дар як дастгоҳ интихоб карда,
   * дар дастгоҳи дигар ҳамонро мебинад.
   *
   * Вале ҳамаи спекҳо ЯК ҳисоби demo-ро мубодила мекунанд, ва контексти нави
   * браузер ин ҳолати СЕРВЕРиро мерос мегирад. Спеки локализатсияи CRM забонро
   * ба `ru`, баъд ба `en` мегузошт ва ҳеҷ гоҳ барнамегардонд. Дар иҷрои пурраи
   * маҷмӯа (339 тест) натиҷа ин буд:
   *
   *     то спеки забон   ҳама сабз
   *     пас аз он        44 нокомӣ дар 20 файл — «element(s) not found»,
   *                      «Received string: \"Procurement\"» ва ғайра
   *
   * яъне ҳар selector-и матни тоҷикӣ дар ҳамаи спекҳои минбаъда меафтод.
   * Аломати гумроҳкунандааш он аст, ки ҳар як аз он спекҳо ТАНҲО иҷро шуда
   * сабз мешавад — доми классикии тартиби иҷро.
   */
  async restoreLocale(): Promise<void> {
    await this.patch("/auth/me/preferences/", { preferred_language: "tg" });
  }

  // --- воҳидҳо --------------------------------------------------------------

  units(params?: Record<string, QueryValue | undefined>): Promise<Paginated<UnitRow>> {
    return this.get<Paginated<UnitRow>>("/units/", params);
  }

  unit(id: string): Promise<UnitDetailRow> {
    return this.get<UnitDetailRow>(`/units/${id}/`);
  }

  allowedActions(id: string): Promise<AllowedActions> {
    return this.get<AllowedActions>(`/units/${id}/allowed-actions/`);
  }

  /**
   * Воҳиди тоза барои як тест месозад (ҳолати `draft`).
   * Лоиҳа ва бино аз як воҳиди мавҷуда гирифта мешаванд, то иерархия дуруст бошад.
   */
  async createUnit(
    options: { basePrice?: string; extra?: Record<string, unknown> } = {}
  ): Promise<UnitDetailRow> {
    const sample = (await this.units({ page_size: 1 })).results[0];
    if (!sample) throw new Error("demo data has no units to derive project/building from");
    const created = await this.post<UnitDetailRow>("/units/", {
      project: sample.project,
      building: sample.building,
      number: uniqueSuffix("E2E"),
      rooms: 2,
      floor_number: 42,
      total_area: "55.00",
      currency: "TJS",
      base_price: options.basePrice ?? "300000.00",
      ...(options.extra ?? {}),
    });
    this.createdUnits.push(created.id);
    return created;
  }

  /** Воҳидеро, ки тест тавассути UI сохт, барои тозакунӣ қайд мекунад. */
  trackUnit(id: string): void {
    this.createdUnits.push(id);
  }

  /** Лоиҳа ва бинои аввалини демо — барои формаи сохтани воҳид дар UI. */
  async sampleScope(): Promise<{ project: string; building: string }> {
    const sample = (await this.units({ page_size: 1 })).results[0];
    if (!sample) throw new Error("demo data has no units to derive project/building from");
    return { project: sample.project, building: sample.building };
  }

  /** Версияи сабтро «аз паси UI» боло мебарад — барои санҷиши 409. */
  async bumpUnitVersion(id: string): Promise<UnitDetailRow> {
    const current = await this.unit(id);
    return this.post<UnitDetailRow>(`/units/${id}/change-price/`, {
      base_price: current.base_price ?? "100000.00",
      reason: "e2e: concurrent edit",
      expected_version: current.row_version,
    });
  }

  // --- лоиҳаҳо --------------------------------------------------------------

  projects(params?: Record<string, QueryValue | undefined>): Promise<Paginated<ProjectRow>> {
    return this.get<Paginated<ProjectRow>>("/projects/", params);
  }

  /** Лоиҳаеро, ки тест тавассути UI сохт, барои тозакунӣ қайд мекунад. */
  trackProject(id: string): void {
    this.createdProjects.push(id);
  }

  /**
   * Тозакунӣ: ҳамаи объектҳои сохташуда ба бойгонӣ мераванд.
   * Хатоҳо фурӯ бурда мешаванд — тозакунӣ набояд тестро аз кор андозад.
   */
  async cleanup(): Promise<void> {
    for (const id of this.createdUnits) {
      await this.archive(`/units/${id}/`, `/units/${id}/archive/`);
    }
    for (const id of this.createdProjects) {
      await this.archive(`/projects/${id}/`, `/projects/${id}/archive/`);
    }
  }

  /**
   * Кӯшиши бойгонӣ; агар он натиҷа надиҳад — сабт ҳадди ақал ғайрифаъол
   * мешавад.
   *
   * ЧАРО fallback: дар стеки ҷорӣ `POST /projects/{id}/archive/` бо 500
   * (`internal_error`) ҷавоб медиҳад ва `DELETE` иҷозат надорад, бинобар ин
   * лоиҳаҳои тестӣ вагарна дар рӯйхат мемонанд. Барои воҳидҳо бойгонӣ дуруст
   * кор мекунад ва то fallback кор намерасад.
   */
  private async archive(detailPath: string, archivePath: string): Promise<void> {
    let version: number | null = null;
    try {
      version = (await this.get<{ row_version: number }>(detailPath)).row_version;
      await this.post(archivePath, { expected_version: version, reason: "e2e cleanup" });
      return;
    } catch {
      /* поён кӯшиши дуюм */
    }
    if (version === null) return;
    try {
      await this.request.patch(`${API}${detailPath}`, {
        headers: this.headers(),
        data: { is_active: false, expected_version: version },
      });
    } catch {
      /* тозакунӣ ҳеҷ гоҳ набояд тестро аз кор андозад */
    }
  }
}

/** Идентификатори кӯтоҳи такрорнашаванда барои маълумоти тестӣ. */
export function uniqueSuffix(prefix: string): string {
  const stamp = Date.now().toString(36).toUpperCase();
  const noise = Math.floor(Math.random() * 1296)
    .toString(36)
    .toUpperCase()
    .padStart(2, "0");
  return `${prefix}-${stamp}${noise}`;
}
