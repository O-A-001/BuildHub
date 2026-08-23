"use client";

// Қабати кории ЧОР экрани BuildHub Field: ҳисоботи рӯзона, пешрафт, санҷиш ва
// нуқс.
//
// =============================================================================
// *** ЧАРО ИН ФАЙЛ ДАР `views/` АСТ, НА ДАР `shared/` ***
// =============================================================================
//
// `features/field/shared/` ба мавҷи ЯКУМ тааллуқ дорад ва он қабати УМУМИИ
// барномаи майдонист: услуб, навор, муҳофизат, Service Worker. Ҳар чизе, ки дар
// он ҷо меафтад, ба ҲАМАИ ёздаҳ экран мерасад ва ҳар тағйири он ҳамаро ба хатар
// мемонад.
//
// Мазмуни ин файл ба ҳамаи экранҳо тааллуқ НАДОРАД: он қоидаҳои ҶАРАЁНИ КОРи
// сохтмон аст — гузариши ҳолат аз рӯи ҷавоби сервер, қулфи оптимистӣ, далели
// суратӣ ва сабти маҳаллии форма. Экрани «Ҳозирӣ» ё «Огоҳиномаҳо» ҳеҷ кадоме аз
// онҳоро истифода намебарад. Аз ин рӯ он ҷои дурустро дар ҳамин ҷо, назди ҳамон
// чор экране мегирад, ки онро истифода мебаранд.
//
// =============================================================================
// *** ЧАРО МАНТИҚИ ГУЗАРИШ ИН ҶО НЕСТ ***
// =============================================================================
//
// Дар тамоми ин файл ҳеҷ ҷадвали «аз кадом ҳолат ба кадом ҳолат» вуҷуд надорад
// ва ҳеҷ гоҳ пайдо нахоҳад шуд. Backend худаш дар ҳар serializer рӯйхати
// `allowed_transitions`/`allowed-actions`-ро бо се майдон медиҳад: `to_status`,
// `requires_reason`, `required_permission`. Экран танҳо онро RENDER мекунад.
//
// Ин на завқ, балки дарси гарон аст: нусхаи frontend-ии матритса як бор бо
// backend мувофиқ аст ва аз рӯзи дуюм не. Он гоҳ прораб тугмаеро мебинад, ки
// 422 медиҳад, ё тугмаеро НАМЕБИНАД, ки ба ӯ иҷозат аст — ва ҳеҷ тест инро
// намедид, зеро ҳарду тараф «дуруст»-и худро месанҷиданд.
//
// Ягона ҷадвале, ки ин ҷо ҳаст, `INSPECTION_ACTION_ROUTES` мебошад ва он
// матритса НЕСТ — он харитаи «ҳолати ҳадаф -> кадом endpoint ва кадом иҷозат»
// аст. Худи РӮЙХАТИ ҳолатҳои дастрас ҳамоно аз сервер меояд
// (`Inspection.allowed_transitions`); харита танҳо мегӯяд, ки барои
// `in_progress` бояд `start/`-ро даъват кард, зеро `api-client` барои ҳар
// гузариш методи ҷудогона дорад. Бе он даъват умуман имконнопазир мебуд.
//
// =============================================================================
// *** ЧАРО ЧОР ЭКРАНИ ИН ФАЙЛ БА `shared/outbox.ts` ВАСЛ НАМЕШАВАНД ***
// =============================================================================
//
// Навбати офлайн дар ҳамин мавҷ сохта шуд ва он дар ихтиёри мост. Вале сиёсати
// ХУДИ он (`OFFLINE_SAFE_ACTIONS`) мегӯяд, ки дар офлайн ТАНҲО амали
// баргарданда ба навбат меравад: эзоҳ, банди рӯйхати санҷиш ва фоизи иҷрои
// вазифа. Гузариши ҳолат ошкоро БЕРУН аст ва сабабаш дар ҳамон файл ҳуҷҷат
// шудааст — талаби §15.14 (тасдиқ ва гузариши бебозгашт дар офлайн манъ аст) ва
// қоидаи «матритса дар мизоҷ такрор намешавад».
//
// Ҳамаи амалҳои ин чор экран маҳз гузаришанд: супоридани ҳисобот, тасдиқ ва
// рад, супоридани эълони пешрафт, сабти натиҷаи санҷиш, таъин/ҳал/қабули нуқс.
// Илова кардани онҳо ба `OUTBOX_ACTIONS` на «васлкунӣ», балки БЕКОР кардани
// сиёсати навбат мебуд.
//
// Аз ин рӯ рафтори офлайн ин ҷо ошкоро ва ростқавлона аст: тугмаҳо ҒАЙРИФАЪОЛ
// мешаванд ва матни «Бе пайваст амал намеравад» намоён мегардад. Ҳеҷ ҷо
// «фиристода шуд» ва ҳеҷ ҷо «ба навбат гузошта шуд» навишта намешавад, зеро на
// якеаш рост нест.
//
// Барои сурат баръакс: тамоми ҷараён ба `shared/media.tsx` дода шудааст
// (`FieldPhotoPicker`, `prepareFieldPhoto`, `putFieldPresigned`). Он HEIC-и
// iPhone-ро табдил медиҳад, аксро фишурда мекунад, ҳадди ҳаҷмро месанҷад ва
// пешрафти боркуниро нишон медиҳад — ҳеҷ кадоме аз инҳо дар `<input
// type="file">`-и оддӣ вуҷуд надошт.

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { ApiClientError, type ConstructionApi } from "@buildhub/api-client";
import { fieldErrorMessage, type Locale } from "@buildhub/i18n";
import type { ConstructionPresignedUpload, Paginated, Project } from "@buildhub/types";

import { IconError, IconOffline, IconSuccess } from "@buildhub/ui";

import { useLocale } from "../../../locale";
import {
  FIELD_TONES,
  FieldBadge,
  FieldErrorState,
  fieldCardStyle,
  fieldColors,
  fieldSectionTitleStyle,
  useFieldSharedStyles,
  type FieldTone,
} from "../shared";

// =============================================================================
// 1. Ҳалкунандаи API
// =============================================================================
//
// *** ЧАРО `Pick<…>` ВА НА ИМЗОИ ДАСТӢ ***
// `features/construction/work/api.ts` имзоҳоро ҲАРФ БА ҲАРФ такрор мекунад,
// зеро дар он лаҳза `client.construction` ҳанӯз васл набуд ва типи
// `ConstructionApi` содир намешуд. Ҳарду шарт акнун иҷро шудаанд
// (`ApiClient.construction` майдони оммавӣ аст ва `export * from "./construction"`
// типро мебарорад), бинобар ин такрори дастӣ танҳо манбаи дуюми ҳақиқат мешуд.
//
// `Pick` ду фоида медиҳад: имзо ҲЕҶ ГОҲ аз пакет ҷудо намешавад, ва дубли
// санҷишӣ танҳо ҳамон методҳоеро месозад, ки экран воқеан даъват мекунад.

type Construction = ConstructionApi;

/** Он чизе, ки экрани ҳисоботи рӯзона аз API мехоҳад. */
export type FieldDailyReportsApi = Pick<
  Construction["dailyReports"],
  "list" | "get" | "create" | "update" | "submit" | "approve" | "reject" | "reopen"
>;

/** Эълони пешрафт + далели он. */
export interface FieldProgressApi {
  progress: Pick<Construction["progress"], "list" | "create" | "submit">;
  progressEvidence: Pick<Construction["progressEvidence"], "requestUpload" | "complete">;
  wbs: Pick<Construction["wbs"], "list">;
}

/** Санҷиш; `defects.create` барои тугмаи «нуқс сохтан» лозим аст. */
export interface FieldInspectionsApi {
  inspections: Pick<
    Construction["inspections"],
    | "list"
    | "get"
    | "start"
    | "submitResults"
    | "cancel"
    | "reopen"
    | "requestEvidenceUpload"
    | "completeEvidenceUpload"
  >;
  defects: Pick<Construction["defects"], "create">;
}

/** Нуқс. */
export interface FieldDefectsApi {
  defects: Pick<
    Construction["defects"],
    | "list"
    | "get"
    | "create"
    | "assign"
    | "resolve"
    | "verify"
    | "reopen"
    | "changeStatus"
    | "history"
    | "allowedActions"
    | "listEvidence"
    | "requestEvidenceUpload"
    | "completeEvidence"
  >;
  locations: Pick<Construction["locations"], "list">;
}

/** Шакли эҳтимолии `ApiClient` — ҳеҷ чиз кафолат дода намешавад. */
interface MaybeConstructionClient {
  construction?: Partial<Record<string, unknown>>;
}

function constructionRoot(client: unknown): Record<string, unknown> | null {
  const root = (client as MaybeConstructionClient | null)?.construction;
  if (root === null || root === undefined || typeof root !== "object") return null;
  return root as Record<string, unknown>;
}

/** Бахши додашударо мегирад ё `null` (ҳеҷ гоҳ мепартояд). */
function section<T>(client: unknown, name: string): T | null {
  const root = constructionRoot(client);
  const value = root?.[name];
  if (value === null || value === undefined || typeof value !== "object") return null;
  return value as T;
}

export function resolveFieldDailyReportsApi(client: unknown): FieldDailyReportsApi | null {
  return section<FieldDailyReportsApi>(client, "dailyReports");
}

export function resolveFieldProgressApi(client: unknown): FieldProgressApi | null {
  const progress = section<FieldProgressApi["progress"]>(client, "progress");
  const progressEvidence = section<FieldProgressApi["progressEvidence"]>(
    client,
    "progressEvidence"
  );
  const wbs = section<FieldProgressApi["wbs"]>(client, "wbs");
  if (!progress || !progressEvidence || !wbs) return null;
  return { progress, progressEvidence, wbs };
}

export function resolveFieldInspectionsApi(client: unknown): FieldInspectionsApi | null {
  const inspections = section<FieldInspectionsApi["inspections"]>(client, "inspections");
  const defects = section<FieldInspectionsApi["defects"]>(client, "defects");
  if (!inspections || !defects) return null;
  return { inspections, defects };
}

export function resolveFieldDefectsApi(client: unknown): FieldDefectsApi | null {
  const defects = section<FieldDefectsApi["defects"]>(client, "defects");
  const locations = section<FieldDefectsApi["locations"]>(client, "locations");
  if (!defects || !locations) return null;
  return { defects, locations };
}

/** Экрани «API васл нашуд» — на саҳифаи сафед ва на маълумоти сохта. */
export function FieldApiMissing() {
  const { t } = useLocale();
  return (
    <FieldErrorState
      title={t("field.reporting.apiMissing")}
      hint={t("field.reporting.apiMissingHint")}
    />
  );
}

// =============================================================================
// 2. Хатоҳо
// =============================================================================
//
// Ҳамон қоидаи `features/construction/shared/errors.ts`, вале бо луғати ХУДИ
// домен: корбар ҳеҷ гоҳ коди хомро намебинад.
//
// *** ЧАРО НУСХАИ ХУДӢ, НА ВОРИДОТ АЗ `features/construction/shared` ***
// Он қабати домени ҲАМСОЯ аст, на қабати муштарак. Ҳамон сабабе, ки
// `features/construction/quality/upload.ts` дар шарҳи худ номбар мекунад:
// вобастагии домен-ба-домен ҳар тағйири соҳиби ҳамсояро ба саҳифаи бегона
// мебарад. Ғайр аз ин луғат фарқ мекунад — `construction.errors.*` матни
// dashboard аст, `field.errors.*` матни телефон.

/** Бекоркунии дархост — ин ХАТО нест. */
export function isFieldAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

/** Сервер УМУМАН ҷавоб надод (`fetch` `TypeError` мепартояд). */
export function isFieldNetworkError(error: unknown): boolean {
  if (error instanceof ApiClientError) return error.status === 0;
  if (isFieldAbortError(error)) return false;
  return error instanceof TypeError;
}

/**
 * Ихтилофи ВЕРСИЯ (409 `stale_version`) — ва танҳо он.
 *
 * Дигар 409-ҳо (`daily_report_already_exists`) низои ДОМЕНанд: барои онҳо
 * «сабти тозаро гиред ва такрор кунед» маслиҳати нодуруст аст, зеро такрор
 * ҳамон натиҷаро медиҳад.
 */
export function isFieldStaleVersionError(error: unknown): error is ApiClientError {
  return error instanceof ApiClientError && error.code === "stale_version";
}

/** `details` ҳамчун объект (массив ва қиматҳои дигар -> `null`). */
export function fieldErrorDetails(error: unknown): Record<string, unknown> | null {
  if (!(error instanceof ApiClientError)) return null;
  const { details } = error;
  if (details === null || details === undefined) return null;
  if (Array.isArray(details) || typeof details !== "object") return null;
  return details as Record<string, unknown>;
}

/** Як калиди `details` ҳамчун сатр (ё сатри холӣ). */
export function fieldErrorDetailString(error: unknown, key: string): string {
  const value = fieldErrorDetails(error)?.[key];
  return typeof value === "string" ? value : "";
}

/** Як калиди `details` ҳамчун рӯйхати сатрҳо. */
export function fieldErrorDetailList(error: unknown, key: string): readonly string[] {
  const value = fieldErrorDetails(error)?.[key];
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string");
}

/** Иҷозати норасида, агар backend онро гуфта бошад. */
export function fieldRequiredPermission(error: unknown): string {
  return fieldErrorDetailString(error, "required_permission");
}

export function fieldRequestId(error: unknown): string {
  return error instanceof ApiClientError ? error.requestId : "";
}

/**
 * Паёми тайёри хато.
 *
 * Тартиб: хатои шабака -> матни майдонии он; коди backend -> тарҷумаи мо;
 * коди НОШИНОС -> матни худи сервер (он ба тоҷикӣ меояд ва шарҳи ВОҚЕӢ дорад);
 * ҳеҷ кадоме -> паёми умумӣ. Сатри холӣ ҳеҷ гоҳ бармегардад — он ба корбар
 * «ҳама чиз хуб аст»-ро мефаҳмонд (§127).
 */
export function fieldErrorText(locale: Locale, error: unknown): string {
  if (error === null || error === undefined) return "";
  if (isFieldNetworkError(error)) return fieldErrorMessage(locale, "network_error");
  if (error instanceof ApiClientError) {
    const fallback = error.message.trim() === "" ? undefined : error.message;
    if (error.code !== "") return fieldErrorMessage(locale, error.code, fallback);
    if (error.status === 401 || error.status === 403) {
      return fieldErrorMessage(locale, "permission_denied");
    }
    if (error.status === 404) return fieldErrorMessage(locale, "not_found");
    if (error.status === 429) return fieldErrorMessage(locale, "rate_limited");
    if (error.status >= 500) return fieldErrorMessage(locale, "service_unavailable");
    return fieldErrorMessage(locale, "unknown", fallback);
  }
  return fieldErrorMessage(locale, "unknown");
}

/** Ҳамон чиз, вале барои забони ҶОРӢ. */
export function useFieldErrorText(): (error: unknown) => string {
  const { locale } = useLocale();
  return useCallback((error: unknown) => fieldErrorText(locale, error), [locale]);
}

// =============================================================================
// 3. Хониш ва навишт
// =============================================================================

export interface FieldQueryState<T> {
  data: T | null;
  error: unknown;
  loading: boolean;
  reload: () => void;
  setData: (value: T | null) => void;
}

/**
 * Хониши маълумот бо ҲИМОЯИ ҶАВОБИ КӮҲНА.
 *
 * Ҳисобкунаки навбат ҳатмист ва `AbortController` онро иваз карда наметавонад:
 * методҳои `ApiClient` `AbortSignal` қабул НАМЕКУНАНД, бинобар ин ягона роҳи
 * боэътимоди «ҷавоби кӯҳна ба state НАНИШИНАД» маҳз ҳамин ҳисоб аст. Дар
 * телефон ин на нозукӣ, балки зарурат аст: шабака суст мешавад ва ду дархост
 * доимо дар парвозанд.
 */
export function useFieldQuery<T>(
  fetcher: (() => Promise<T>) | null,
  deps: readonly unknown[]
): FieldQueryState<T> {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState<boolean>(fetcher !== null);
  const [nonce, setNonce] = useState(0);

  const generation = useRef(0);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  useEffect(() => {
    const run = fetcherRef.current;
    if (run === null) {
      setLoading(false);
      return;
    }
    generation.current += 1;
    const mine = generation.current;
    setLoading(true);
    setError(null);
    run().then(
      (value) => {
        if (mine !== generation.current) return;
        setData(value);
        setLoading(false);
      },
      (reason: unknown) => {
        if (mine !== generation.current) return;
        if (isFieldAbortError(reason)) return;
        setError(reason);
        setLoading(false);
      }
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, nonce]);

  const reload = useCallback(() => setNonce((value) => value + 1), []);

  return { data, error, loading, reload, setData };
}

export type FieldMutationStatus = "idle" | "pending" | "done" | "error";

export interface FieldMutationState {
  status: FieldMutationStatus;
  error: unknown;
  /**
   * Амалро иҷро мекунад.
   *
   * *** ЧАРО `Promise<boolean>` ***
   * Ҷои даъват бояд бидонад, ки амал ВОҚЕАН гузашт ё не — маҳз аз ҳамин ҷо
   * матни «фиристода шуд» меояд. Агар метод `void` мебуд, саҳифа маҷбур мешуд
   * ҳамон хулосаро аз `status` бигирад ва дар render-и байнӣ як лаҳза
   * «фиристода шуд»-и дурӯғ нишон медод.
   */
  run: (action: () => Promise<unknown>) => Promise<boolean>;
  reset: () => void;
}

/**
 * Як амали навишт бо муҳофизат аз пахши ДУКАРАТА.
 *
 * Дар телефон пахши дукарата ҳодисаи ҳаррӯза аст: ангушт ларзиш мехӯрад ва
 * тугма 48px аст. Бе қулф ду `POST`-и якхела мерафт ва дар леджери пешрафт ду
 * сатр пайдо мешуд.
 */
export function useFieldMutation(): FieldMutationState {
  const [status, setStatus] = useState<FieldMutationStatus>("idle");
  const [error, setError] = useState<unknown>(null);
  const busy = useRef(false);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const run = useCallback(async (action: () => Promise<unknown>): Promise<boolean> => {
    if (busy.current) return false;
    busy.current = true;
    setStatus("pending");
    setError(null);
    try {
      await action();
      if (alive.current) setStatus("done");
      return true;
    } catch (reason: unknown) {
      if (alive.current) {
        setError(reason);
        setStatus("error");
      }
      return false;
    } finally {
      busy.current = false;
    }
  }, []);

  const reset = useCallback(() => {
    setStatus("idle");
    setError(null);
  }, []);

  return { status, error, run, reset };
}

// =============================================================================
// 4. Draft-и МАҲАЛЛӢ (§15.4)
// =============================================================================
//
// Панҷ қоидаи ҳамон модели санҷидашудаи
// `features/construction/work/draft.ts` — ҳарфи як ба як, зеро ҳар яке аз онҳо
// хатои ВОҚЕИРО мебандад:
//
//  1. draft серверро ХОМӮШОНА иваз намекунад — он танҳо ПЕШНИҲОД мешавад;
//  2. draft ба `row_version` баста аст — версияи дигар маънои сабти кӯҳна;
//  3. калид устувор аст (лоиҳа + сана + баст ё ID-и сатр);
//  4. ҳар хатои `localStorage` фурӯ бурда мешавад (Safari-и private);
//  5. мӯҳлат — сабти кӯҳна партофта мешавад.
//
// *** ЧАРО НУСХА, НА ВОРИДОТ ***
// Ҳамон сарҳади домен: `features/construction/work` соҳиби ДИГАР дорад ва
// калиди он (`bh.construction.dailyReport.`) ба ҳисоботи dashboard тааллуқ
// дорад. Ду барнома набояд як сабтро дар як калид тақсим кунанд: шакли форма
// фарқ мекунад ва барқарорсозии байнӣ майдонҳоро хомӯшона холӣ мемонд. Аз ин рӯ
// префикс низ ҶУДОСТ.

export const FIELD_DRAFT_PREFIX = "bh.field.dailyReport.";
export const FIELD_DRAFT_SCHEMA = 1;
/** Мӯҳлати нигоҳдорӣ — 7 рӯз. */
export const FIELD_DRAFT_TTL_MS = 7 * 24 * 60 * 60 * 1000;
/** Ҳар зарбаи клавиатура ба диск наменависад. */
export const FIELD_DRAFT_DELAY_MS = 1200;

export interface FieldStoredDraft<T> {
  schema: number;
  savedAt: number;
  /** `null` барои сатри ҲАНӮЗ НАСОХТА — муқоисаи версия маъно надорад. */
  rowVersion: number | null;
  payload: T;
}

/** Калиди устувор: ID-и сатр, ё «лоиҳа + сана + баст». */
export function fieldDraftKey(parts: {
  reportId?: string | null;
  project?: string;
  reportDate?: string;
  shift?: string;
}): string {
  if (parts.reportId) return `${FIELD_DRAFT_PREFIX}id.${parts.reportId}`;
  return `${FIELD_DRAFT_PREFIX}new.${parts.project ?? ""}.${parts.reportDate ?? ""}.${
    parts.shift ?? ""
  }`;
}

function draftStorage(): Storage | null {
  try {
    if (typeof window === "undefined") return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

/** Менависад; `false` — навиштан имконнопазир буд. Хато ҳеҷ гоҳ берун намеравад. */
export function saveFieldDraft<T>(key: string, payload: T, rowVersion: number | null): boolean {
  const store = draftStorage();
  if (store === null) return false;
  const record: FieldStoredDraft<T> = {
    schema: FIELD_DRAFT_SCHEMA,
    savedAt: Date.now(),
    rowVersion,
    payload,
  };
  try {
    store.setItem(key, JSON.stringify(record));
    return true;
  } catch {
    // Safari-и private `QuotaExceededError` мепартояд. Барои корбар «сабт
    // нашуд» камбудии хурд аст, вале форма-и афтода — кори нестшуда.
    return false;
  }
}

export function dropFieldDraft(key: string): void {
  const store = draftStorage();
  if (store === null) return;
  try {
    store.removeItem(key);
  } catch {
    // Ҳеҷ коре карда наметавонем ва ҳеҷ коре лозим нест.
  }
}

/**
 * Draft-и ЭЪТИБОРНОК ё `null`.
 *
 * `null` барои: сабт нест, JSON вайрон, схемаи кӯҳна, мӯҳлат гузашт, ё версияи
 * сервер аз версияи сабт ФАРҚ мекунад.
 */
export function loadFieldDraft<T>(
  key: string,
  currentRowVersion: number | null,
  now: number = Date.now()
): FieldStoredDraft<T> | null {
  const store = draftStorage();
  if (store === null) return null;

  let raw: string | null = null;
  try {
    raw = store.getItem(key);
  } catch {
    return null;
  }
  if (raw === null || raw === "") return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    // Сабти вайроншуда фавран партофта мешавад, вагарна он то абад мемонад ва
    // ҳар кушодани форма ҳамон хаторо такрор мекард.
    dropFieldDraft(key);
    return null;
  }

  if (typeof parsed !== "object" || parsed === null) return null;
  const record = parsed as Partial<FieldStoredDraft<T>>;

  if (record.schema !== FIELD_DRAFT_SCHEMA) {
    dropFieldDraft(key);
    return null;
  }
  if (typeof record.savedAt !== "number" || now - record.savedAt > FIELD_DRAFT_TTL_MS) {
    dropFieldDraft(key);
    return null;
  }
  if (record.payload === undefined) return null;

  const stored = record.rowVersion ?? null;
  // Версияи сервер пеш рафт — draft ба ҳолати КӮҲНА тааллуқ дорад.
  if (currentRowVersion !== null && stored !== null && stored !== currentRowVersion) return null;

  return { schema: FIELD_DRAFT_SCHEMA, savedAt: record.savedAt, rowVersion: stored, payload: record.payload as T };
}

export interface FieldDraftState<T> {
  /** Сабти ёфтшуда, ки ҳанӯз қабул ё рад НАШУДААСТ. */
  pending: FieldStoredDraft<T> | null;
  savedAt: number | null;
  accept: () => T | null;
  discard: () => void;
  clear: () => void;
  flush: () => void;
}

export interface FieldDraftOptions<T> {
  key: string;
  value: T;
  rowVersion: number | null;
  enabled?: boolean;
  delayMs?: number;
}

/** Autosave бо таъхир + пешниҳоди барқарорсозӣ (ҳеҷ гоҳ ХУДКОР). */
export function useFieldDraft<T>(options: FieldDraftOptions<T>): FieldDraftState<T> {
  const { key, value, rowVersion, enabled = true, delayMs = FIELD_DRAFT_DELAY_MS } = options;

  const [pending, setPending] = useState<FieldStoredDraft<T> | null>(null);
  const [savedAt, setSavedAt] = useState<number | null>(null);

  const valueRef = useRef<T>(value);
  valueRef.current = value;
  const versionRef = useRef<number | null>(rowVersion);
  versionRef.current = rowVersion;

  // Хониш ЯК маротиба барои ҳар калид: такрори он draft-и рад кардаро
  // бармегардонд.
  useEffect(() => {
    if (!enabled) {
      setPending(null);
      return;
    }
    setPending(loadFieldDraft<T>(key, versionRef.current));
  }, [key, enabled]);

  const flush = useCallback(() => {
    if (!enabled) return;
    if (saveFieldDraft(key, valueRef.current, versionRef.current)) setSavedAt(Date.now());
  }, [enabled, key]);

  // Вобастагӣ ба сатри СЕРИЯШУДА аст, на ба объект: объекти нав дар ҳар render
  // таймерро аз нав меандохт ва навиштан ҳеҷ гоҳ намерасид.
  const serialized = JSON.stringify(value);
  useEffect(() => {
    if (!enabled) return undefined;
    const timer = setTimeout(flush, delayMs);
    return () => clearTimeout(timer);
  }, [serialized, enabled, delayMs, flush]);

  const accept = useCallback((): T | null => {
    const current = pending;
    setPending(null);
    return current === null ? null : current.payload;
  }, [pending]);

  const discard = useCallback(() => {
    setPending(null);
    dropFieldDraft(key);
  }, [key]);

  const clear = useCallback(() => {
    setPending(null);
    setSavedAt(null);
    dropFieldDraft(key);
  }, [key]);

  return { pending, savedAt, accept, discard, clear, flush };
}

// =============================================================================
// 5. Тикети presigned
// =============================================================================
//
// Худи боркунӣ ба `shared/media.tsx` тааллуқ дорад (`putFieldPresigned` бо XHR
// ва пешрафт). Ин ҷо танҳо ЯК кор мемонад, ки он модул карда наметавонад:
// шакли `upload`-ро ба қарордоди ягона овардан.
//
// *** ЧАРО ТАБДИЛИ ҲИМОЯВӢ ЛОЗИМ АСТ ***
// Дар домени нуқс ва пешрафт `upload` `DictField`-и БЕ СХЕМА аст
// (`DefectEvidenceUploadResponseSerializer`, `ProgressEvidenceUploadResponseSerializer`)
// ва дар TypeScript ҳамчун `Record<string, unknown>` меояд; танҳо дар домени
// санҷиш он `PresignedUploadSerializer`-и қатъӣ дорад. Хондани `upload.url`-и
// «боварибахш» дар ду домен аз се `undefined` медиҳад ва боркунӣ бо хатои
// норавшани браузер меафтад.

/** Тикети хом ба қарордоди ягона; `null` — URL умуман нест. */
export function readFieldPresignedUpload(raw: unknown): ConstructionPresignedUpload | null {
  if (typeof raw !== "object" || raw === null) return null;
  const record = raw as Record<string, unknown>;
  const url = record.url;
  if (typeof url !== "string" || url === "") return null;
  const headers: Record<string, string> = {};
  if (typeof record.headers === "object" && record.headers !== null) {
    for (const [name, value] of Object.entries(record.headers as Record<string, unknown>)) {
      if (typeof value === "string") headers[name] = value;
    }
  }
  return {
    url,
    method: typeof record.method === "string" && record.method !== "" ? record.method : "PUT",
    headers,
    expires_in: typeof record.expires_in === "number" ? record.expires_in : 0,
  };
}

// =============================================================================
// 6. Кирпичҳои UI
// =============================================================================

const labelStyle: CSSProperties = {
  display: "block",
  fontSize: 13,
  fontWeight: 600,
  lineHeight: "18px",
  color: fieldColors.textStrong,
  marginBottom: 6,
};

const errorTextStyle: CSSProperties = {
  margin: 0,
  fontSize: 13,
  fontWeight: 600,
  color: fieldColors.danger,
};

/** Сатри «фиристода шуд» — сабз бо аломати шаклӣ (§28). */
const successTextStyle: CSSProperties = {
  margin: 0,
  display: "flex",
  alignItems: "center",
  gap: 6,
  fontSize: 13,
  fontWeight: 600,
  color: fieldColors.positive,
};

export interface FieldStatusLineProps {
  kind: "success" | "error" | "offline";
  children: ReactNode;
  style?: CSSProperties;
}

/**
 * Як сатри ҳолат зери тугмаи амал: «фиристода шуд» / хато / «бе пайваст».
 *
 * Чор экран ҳамин се сатрро ҳар яке бо нусхаи худ доштанд. `role` аз навъ
 * меояд: хато `alert` аст, боқимонда `status`.
 */
export function FieldStatusLine({ kind, children, style }: FieldStatusLineProps) {
  if (kind === "error") {
    return (
      <p role="alert" style={{ ...errorTextStyle, display: "flex", alignItems: "center", gap: 6, ...style }}>
        <IconError size={16} />
        <span>{children}</span>
      </p>
    );
  }
  if (kind === "offline") {
    return (
      <p
        role="status"
        style={{
          margin: 0,
          display: "flex",
          alignItems: "center",
          gap: 6,
          fontSize: 13,
          color: fieldColors.warning,
          ...style,
        }}
      >
        <IconOffline size={16} />
        <span>{children}</span>
      </p>
    );
  }
  return (
    <p role="status" style={{ ...successTextStyle, ...style }}>
      <IconSuccess size={16} />
      <span>{children}</span>
    </p>
  );
}

export interface FieldFormFieldProps {
  label: string;
  htmlFor: string;
  hint?: string;
  error?: string;
  required?: boolean;
  children: (state: { describedBy: string | undefined; invalid: boolean }) => ReactNode;
}

/**
 * Майдони форма бо пайванди ҲАҚИҚИИ дастрасӣ.
 *
 * `aria-describedby` дастӣ сохта мешавад, зеро screen reader матни хаторо танҳо
 * тавассути ҳамин атрибут бо майдон мепайвандад — ранги сурх барои ӯ вуҷуд
 * надорад (§28).
 */
export function FieldFormField({
  label,
  htmlFor,
  hint,
  error,
  required = false,
  children,
}: FieldFormFieldProps) {
  const hintId = hint ? `${htmlFor}-hint` : undefined;
  const errorId = error ? `${htmlFor}-error` : undefined;
  const describedBy = [hintId, errorId].filter((value) => value !== undefined).join(" ");

  return (
    <div style={{ marginBottom: 14 }}>
      {/*
        Ситорача `aria-hidden` аст ва ҳатмият ба худи МАЙДОН меравад
        (`aria-required` дар ҷои даъват). Такрори матни «ҳатмӣ» дар label номи
        дастрасии майдонро дароз мекард ва screen reader онро ду бор мехонд.
      */}
      <label htmlFor={htmlFor} style={labelStyle}>
        {label}
        {required ? <span aria-hidden="true"> *</span> : null}
      </label>
      {children({ describedBy: describedBy === "" ? undefined : describedBy, invalid: Boolean(error) })}
      {hint ? (
        <p id={hintId} style={{ margin: "6px 0 0", fontSize: 12, color: fieldColors.textMuted }}>
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} role="alert" style={{ ...errorTextStyle, marginTop: 6 }}>
          {error}
        </p>
      ) : null}
    </div>
  );
}

export interface FieldSectionProps {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}

/** Корти бахш бо сарлавҳаи сатҳи ДУ — сохтори саҳифа барои screen reader. */
export function FieldSection({ title, action, children }: FieldSectionProps) {
  return (
    <section style={{ ...fieldCardStyle, marginBottom: 12 }} aria-label={title}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 10,
          marginBottom: 12,
        }}
      >
        <h2 style={{ ...fieldSectionTitleStyle, minWidth: 0, overflowWrap: "anywhere" }}>{title}</h2>
        {action ? <div style={{ flex: "0 0 auto" }}>{action}</div> : null}
      </div>
      {children}
    </section>
  );
}

export interface FieldDialogProps {
  open: boolean;
  title: string;
  message?: string;
  confirmLabel: string;
  cancelLabel: string;
  danger?: boolean;
  pending?: boolean;
  error?: string | null;
  onConfirm: () => void;
  onCancel: () => void;
  children?: ReactNode;
}

/**
 * Диалоги тасдиқ — варақаи поёнӣ (bottom sheet).
 *
 * Замина ҳангоми `pending` пӯшида НАМЕШАВАД: дар телефон пахши тасодуфии
 * канораи экран маъмул аст ва бастани диалоги дар ҳоли иҷро корбарро дар
 * ҳолати «чизе шуд, вале чӣ?» мемонд. Хати кашидан дар боло танҳо ороиш аст:
 * варақа ҳамеша бо тугмаҳои 52px баста мешавад, на бо ишора.
 */
export function FieldDialog({
  open,
  title,
  message,
  confirmLabel,
  cancelLabel,
  danger = false,
  pending = false,
  error = null,
  onConfirm,
  onCancel,
  children,
}: FieldDialogProps) {
  useFieldSharedStyles();
  if (!open) return null;

  return (
    <div className="bhfl-sheet-backdrop">
      <div role="dialog" aria-modal="true" aria-label={title} className="bhfl-sheet">
        <span className="bhfl-sheet-handle" aria-hidden="true" />
        <h2 style={{ margin: "0 0 8px", fontSize: 18, fontWeight: 700, color: fieldColors.text }}>
          {title}
        </h2>
        {message ? (
          <p style={{ margin: "0 0 14px", fontSize: 14, color: fieldColors.textMuted }}>{message}</p>
        ) : null}
        {children}
        {error ? (
          <p role="alert" style={{ ...errorTextStyle, marginTop: 12 }}>
            {error}
          </p>
        ) : null}
        <div style={{ display: "grid", gap: 8, marginTop: 16 }}>
          <button
            type="button"
            className="bhfl-btn bhfl-btn-primary"
            disabled={pending}
            style={
              danger
                ? { background: fieldColors.danger, borderColor: fieldColors.danger }
                : undefined
            }
            onClick={onConfirm}
          >
            {confirmLabel}
          </button>
          <button type="button" className="bhfl-btn" disabled={pending} onClick={onCancel}>
            {cancelLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

// --- амалҳои сервер ----------------------------------------------------------

/**
 * Як амал, ки СЕРВЕР онро дастрас эълон кардааст.
 *
 * Ҳар се майдони қарордод аз ҳамон ҷавоб меоянд, ки рӯйхатро дод
 * (`allowed_transitions` ё `allowed-actions/`). Ҳеҷ яке дар frontend ҳисоб
 * намешавад.
 */
export interface FieldServerAction {
  key: string;
  label: string;
  requiresReason: boolean;
  /** Сатри холӣ = иҷозати иловагӣ лозим нест. */
  requiredPermission: string;
  danger?: boolean;
}

/**
 * Сатри ХОМи «амали иҷозатдодашуда», чунон ки сервер онро медиҳад.
 *
 * Ҳамон қарордод дар се домен такрор мешавад — `DefectAllowedActionSerializer`,
 * `InspectionSerializer.allowed_actions` ва (бе `action`)
 * `allowed_transitions`-и ҳисоботи рӯзона/пешрафт.
 */
export interface FieldServerActionRecord {
  action: string;
  to_status: string;
  requires_reason: boolean;
  required_permission: string;
}

/**
 * Рӯйхати амалҳоро аз ҷавоби ХОМ мехонад.
 *
 * *** ЧАРО САНҶИШИ ИҶРОИШӢ, НА ТАНҲО ТИП ***
 * `Inspection.allowed_actions` дар `@buildhub/types` ҳанӯз эълон нашудааст
 * (пакет ба ин мавҷ тааллуқ надорад ва даст расондан ба он манъ аст), бинобар
 * ин типи TypeScript ин ҷо ҳеҷ кафолат дода наметавонад. Хондани «боварибахш»
 * дар браузер `undefined.map` медод ва тамоми экранро сафед мекард.
 *
 * Сатри нофаҳмо хомӯшона ПАРТОФТА мешавад, на ба амали нимкора табдил меёбад:
 * тугмае, ки `required_permission`-и худро гум кардааст, барои корбари бе ҳуқуқ
 * намоён мешуд — маҳз он чизе, ки гейт бояд пешгирӣ кунад.
 */
export function readFieldServerActions(raw: unknown): readonly FieldServerActionRecord[] {
  if (!Array.isArray(raw)) return [];
  const result: FieldServerActionRecord[] = [];
  for (const entry of raw) {
    if (typeof entry !== "object" || entry === null) continue;
    const record = entry as Record<string, unknown>;
    if (typeof record.to_status !== "string" || record.to_status === "") continue;
    if (typeof record.requires_reason !== "boolean") continue;
    const permission = record.required_permission;
    result.push({
      action: typeof record.action === "string" ? record.action : "",
      to_status: record.to_status,
      requires_reason: record.requires_reason,
      // `null` дар ин майдон маънои «иҷозати иловагӣ лозим нест» дорад
      // (`services_progress.transition_extra_permission`), ва сатри холӣ ҳамон
      // маъноро дар домени нуқс дорад.
      required_permission: typeof permission === "string" ? permission : "",
    });
  }
  return result;
}

export interface FieldActionBarProps {
  actions: readonly FieldServerAction[];
  hasPermission: (code: string) => boolean;
  /** `reason` ҳамеша бурида мешавад; барои амали бе сабаб сатри холист. */
  onRun: (action: FieldServerAction, reason: string) => void;
  pending?: boolean;
  error?: string | null;
  /**
   * Бе пайваст ҳеҷ дархост намеравад.
   *
   * Тугма ғайрифаъол мешавад ва сабаб ОШКОРО навишта мешавад. Ҳеҷ ваъдаи
   * «фиристода шуд» ва ҳеҷ ваъдаи «ба навбат гузошта шуд» — навбат ҳанӯз нест
   * (ниг. қарзи `shared/outbox.ts` дар сарлавҳаи файл).
   */
  offline?: boolean;
  /** Ҷумлаҳои шарҳдиҳанда (масалан «муаллиф тасдиқ карда наметавонад»). */
  notes?: readonly string[];
}

/**
 * Тугмаҳои амал аз рӯйхати СЕРВЕР.
 *
 * *** ЧАРО ФИЛТРИ ИҶОЗАТ ИН ҶОСТ ***
 * Амале, ки корбар иҷозат надорад, тугма НАМЕГИРАД — на тугмаи ғайрифаъол ва на
 * тугмаи «хато баъди пахш». Прораб `construction.approve` надорад ва тугмаи
 * «Тасдиқ» барои ӯ ҳар рӯз як умеди беҳуда ва як 403 мебуд. Гейти UI қарори
 * ниҳоӣ нест — сервер ҳамонро аз нав месанҷад.
 */
export function FieldActionBar({
  actions,
  hasPermission,
  onRun,
  pending = false,
  error = null,
  offline = false,
  notes = [],
}: FieldActionBarProps) {
  const { t } = useLocale();
  useFieldSharedStyles();
  const generatedId = useId();
  const reasonId = `bhfl-reason-${generatedId}`;

  const [active, setActive] = useState<FieldServerAction | null>(null);
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState<string | undefined>(undefined);

  const visible = useMemo(
    () =>
      actions.filter(
        (action) => action.requiredPermission === "" || hasPermission(action.requiredPermission)
      ),
    [actions, hasPermission]
  );

  const start = useCallback(
    (action: FieldServerAction) => {
      if (action.requiresReason) {
        setActive(action);
        setReason("");
        setReasonError(undefined);
        return;
      }
      onRun(action, "");
    },
    [onRun]
  );

  const confirm = useCallback(() => {
    if (active === null) return;
    const trimmed = reason.trim();
    if (trimmed === "") {
      // Санҷиши МАҲАЛЛӢ: сервер ҳамонро талаб мекунад, вале рафтуомади беҳуда
      // ва хатои умумии 400 сарфа мешавад — ва дар шабакаи заиф ин рафтуомад
      // даҳ сония аст.
      setReasonError(t("field.reporting.reasonRequired"));
      return;
    }
    setReasonError(undefined);
    onRun(active, trimmed);
    setActive(null);
  }, [active, onRun, reason, t]);

  return (
    <FieldSection title={t("field.reporting.actions")}>
      {notes.map((note) => (
        <p key={note} style={{ margin: "0 0 10px", fontSize: 13, color: fieldColors.textMuted }}>
          {note}
        </p>
      ))}

      {offline ? (
        <FieldStatusLine kind="offline" style={{ marginBottom: 10 }}>
          <strong>{t("field.reporting.offlineAction")}</strong>{" "}
          {t("field.reporting.offlineActionHint")}
        </FieldStatusLine>
      ) : null}

      {error ? (
        <FieldStatusLine kind="error" style={{ marginBottom: 10 }}>
          {error}
        </FieldStatusLine>
      ) : null}

      {visible.length === 0 ? (
        <p style={{ margin: 0, fontSize: 14, color: fieldColors.textMuted }}>
          {t("field.reporting.noActions")} — {t("field.reporting.noActionsHint")}
        </p>
      ) : (
        <div style={{ display: "grid", gap: 8 }}>
          {visible.map((action) => (
            <button
              key={action.key}
              type="button"
              className={action.danger ? "bhfl-btn bhfl-btn-danger" : "bhfl-btn"}
              data-action={action.key}
              disabled={pending || offline}
              onClick={() => start(action)}
            >
              {action.label}
            </button>
          ))}
        </div>
      )}

      <FieldDialog
        open={active !== null}
        title={active?.label ?? ""}
        confirmLabel={t("field.reporting.confirm")}
        cancelLabel={t("field.reporting.cancel")}
        danger={active?.danger}
        pending={pending}
        onConfirm={confirm}
        onCancel={() => setActive(null)}
      >
        <FieldFormField
          label={t("field.reporting.reason")}
          htmlFor={reasonId}
          error={reasonError}
          required
        >
          {({ describedBy, invalid }) => (
            <textarea
              id={reasonId}
              className="bhfl-input"
              rows={3}
              value={reason}
              aria-required="true"
              aria-invalid={invalid ? true : undefined}
              aria-describedby={describedBy}
              onChange={(event) => setReason(event.target.value)}
            />
          )}
        </FieldFormField>
      </FieldDialog>
    </FieldSection>
  );
}

// --- ихтилофи версия ---------------------------------------------------------

export interface FieldConflictDialogProps {
  /** Хатои mutation — диалог ХУДАШ месанҷад, ки он ихтилофи версия аст. */
  error: unknown;
  onReload: () => void;
  onDismiss: () => void;
  hasUnsavedChanges?: boolean;
}

/**
 * Диалоги 409 `stale_version`.
 *
 * *** ЧАРО ХОМӮШОНА БОЗНАВИШТ НАМЕШАВАД ***
 * Сервер ҳеҷ чиз нанавиштааст ва такрори кӯр-кӯрона бо версияи нав маҳз ҳамон
 * чизест, ки қулфи оптимистӣ манъ мекунад: тағйироти ҳамкор бе дидан пӯшонида
 * мешуд. Диалог ду роҳ медиҳад ва ҳарду ОШКОРанд — сабти тозаро гирифтан (кори
 * корбар гум мешавад ва ин ҷо ошкоро гуфта мешавад) ё дар ҳамин ҷо мондан ва
 * матни худро нусхабардорӣ кардан.
 */
export function FieldConflictDialog({
  error,
  onReload,
  onDismiss,
  hasUnsavedChanges = false,
}: FieldConflictDialogProps) {
  const { t } = useLocale();
  const open = isFieldStaleVersionError(error);
  const requestId = fieldRequestId(error);

  if (!open) return null;

  return (
    <FieldDialog
      open
      title={t("field.reporting.conflictTitle")}
      message={t("field.reporting.conflictMessage")}
      confirmLabel={t("field.reporting.conflictReload")}
      cancelLabel={t("field.reporting.conflictKeep")}
      danger={hasUnsavedChanges}
      onConfirm={onReload}
      onCancel={onDismiss}
    >
      {hasUnsavedChanges ? (
        <p style={{ margin: 0, fontWeight: 600 }}>{t("field.reporting.conflictUnsaved")}</p>
      ) : null}
      {requestId ? (
        <p style={{ margin: "8px 0 0", fontSize: 12, color: fieldColors.textMuted }}>
          {t("field.common.requestId")}: <code style={{ userSelect: "all" }}>{requestId}</code>
        </p>
      ) : null}
    </FieldDialog>
  );
}

// --- сурат -------------------------------------------------------------------

export interface FieldDeferredPhotoInputProps {
  id: string;
  label: string;
  disabled?: boolean;
  /** Ҳолати ҷории боркунӣ — матн ҳеҷ гоҳ аз ҳақиқат пеш намеравад. */
  status: FieldMutationStatus;
  error?: string | null;
  onPick: (file: File) => void;
}

/**
 * Сурат барои сатре, ки ҲАНӮЗ ВУҶУД НАДОРАД.
 *
 * *** ЧАРО `FieldPhotoPicker`-и муштарак ин ҷо намеравад ***
 * `shared/media.tsx` ҷараёни сеқадамаро дар ҳамон лаҳзаи интихоб оғоз мекунад
 * ва барои қадами якум `uploader.begin()` лозим аст, яъне сатри соҳиб бояд
 * АЛЛАКАЙ дар сервер бошад. Дар формаи сохтани нуқс он ҳанӯз нест: сарҳади
 * далел `POST /defects/{id}/evidence/` мебошад ва `{id}` пас аз сохтан пайдо
 * мешавад.
 *
 * Аз ин рӯ ин майдон танҳо файлро НИГОҲ медорад, ва пас аз сохтани муваффақи
 * нуқс саҳифа ҳамон ду ёридиҳандаи МУШТАРАКро даъват мекунад
 * (`prepareFieldPhoto` + `putFieldPresigned`) — яъне табдили HEIC, фишурдан ва
 * ҳадди ҳаҷм ҳамоно кор мекунанд. Дар ҳамаи экранҳои дигар, ки сатр аллакай
 * ҳаст, маҳз `FieldPhotoPicker` истифода мешавад.
 *
 * Матн аз ҲОЛАТИ ВОҚЕӢ меояд: «бор шуд» танҳо пас аз `complete/`-и муваффақ
 * пайдо мешавад, на пас аз интихоби файл.
 */
export function FieldDeferredPhotoInput({
  id,
  label,
  disabled = false,
  status,
  error = null,
  onPick,
}: FieldDeferredPhotoInputProps) {
  const { t } = useLocale();
  useFieldSharedStyles();

  return (
    <div style={{ marginBottom: 12 }}>
      <label htmlFor={id} style={labelStyle}>
        {label}
      </label>
      <input
        id={id}
        type="file"
        accept="image/*"
        capture="environment"
        className="bhfl-input"
        disabled={disabled || status === "pending"}
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) onPick(file);
          // Ҳамон файлро дубора интихоб кардан бояд кор кунад: бе тоза кардани
          // қимат `change` бори дуюм намеояд.
          event.target.value = "";
        }}
      />
      {status === "pending" ? (
        <p role="status" style={{ margin: "6px 0 0", fontSize: 13, color: fieldColors.textMuted }}>
          {t("field.reporting.photoSending")}
        </p>
      ) : null}
      {status === "done" ? (
        <FieldStatusLine kind="success" style={{ marginTop: 6 }}>
          {t("field.reporting.photoSent")}
        </FieldStatusLine>
      ) : null}
      {status === "error" ? (
        <FieldStatusLine kind="error" style={{ marginTop: 6 }}>
          {error ?? t("field.reporting.photoFailed")}
        </FieldStatusLine>
      ) : null}
    </div>
  );
}

// --- нишонаи ҳолат -----------------------------------------------------------

/**
 * Оҳанги ҳолат — танҳо РАНГ, на маъно.
 *
 * Матни ҳолат ҳамеша дар назди он render мешавад (`FieldBadge` ҳамеша матн
 * дорад), бинобар ин коди ношинос ба «neutral» афтода низ хонда мешавад.
 */
const STATUS_TONES: Readonly<Record<string, FieldTone>> = {
  draft: "neutral",
  submitted: "info",
  scheduled: "info",
  in_progress: "info",
  open: "warning",
  assigned: "info",
  ready_for_review: "info",
  reopened: "warning",
  conditional: "warning",
  approved: "success",
  passed: "success",
  resolved: "success",
  verified: "success",
  rejected: "danger",
  failed: "danger",
  cancelled: "neutral",
  reversed: "neutral",
};

/** Оҳанги ҳолат барои стрипи корт — ҳамон харитаи `FieldStatusBadge`. */
export function fieldStatusTone(code: string): FieldTone {
  return STATUS_TONES[code] ?? "neutral";
}

/** Ранги нуқтаи ҳамон оҳанг — барои хати таърих. */
export function fieldStatusToneDot(code: string): string {
  return FIELD_TONES[fieldStatusTone(code)].dot;
}

export interface FieldStatusBadgeProps {
  code: string;
  /** Префикси луғат, масалан `field.defect.status`. */
  namespace: string;
}

export function FieldStatusBadge({ code, namespace }: FieldStatusBadgeProps) {
  const { t } = useLocale();
  const label = code === "" ? t("field.common.unknown") : t(`${namespace}.${code}`);
  return <FieldBadge tone={STATUS_TONES[code] ?? "neutral"} label={label} />;
}

// =============================================================================
// 7. Рӯйхати лоиҳаҳо
// =============================================================================

export interface FieldProjectOption {
  id: string;
  label: string;
}

export interface FieldLookupState<T> {
  options: readonly T[];
  loading: boolean;
  /** Рӯйхат кушода нашуд (аксаран 403) — ин ХАТО нест, танҳо маҳдудият. */
  failed: boolean;
}

interface MaybeProjectsClient {
  projects?: (params?: Record<string, string | number>) => Promise<Paginated<Project>>;
}

const LOOKUP_PAGE_SIZE = 200;

/**
 * Лоиҳаҳои ФАЪОЛ барои интихобгар.
 *
 * *** ЧАРО НАБУДАНИ РӮЙХАТ ХАТО НЕСТ ***
 * `/projects/` иҷозати худро талаб мекунад ва прораб онро на ҳамеша дорад. Агар
 * набудани рӯйхат ба хатои саҳифа табдил меёфт, экран маҳз барои ҳамон
 * корбароне намекушода мешуд, ки онро ҳар рӯз истифода мебаранд. Ба ҷои он
 * интихобгар ба реҷаи «рамзро дастӣ нависед» мегузарад.
 */
export function useFieldProjectOptions(
  client: unknown,
  enabled = true
): FieldLookupState<FieldProjectOption> {
  const [state, setState] = useState<FieldLookupState<FieldProjectOption>>({
    options: [],
    loading: enabled,
    failed: false,
  });
  const started = useRef(false);

  useEffect(() => {
    if (!enabled || started.current) return undefined;
    const lookupClient = client as MaybeProjectsClient | null;
    const loader = lookupClient?.projects;
    if (typeof loader !== "function") {
      setState({ options: [], loading: false, failed: true });
      return undefined;
    }
    started.current = true;
    let alive = true;
    // ДИҚҚАТ: `projects` методи `ApiClient` аст ва `this`-и худро талаб мекунад.
    // Даъвати ҷудошуда (`loader(...)`) дар браузер тамоми саҳифаро сафед мекард.
    loader.call(lookupClient, { page: 1, page_size: LOOKUP_PAGE_SIZE, is_active: "true" }).then(
      (page) => {
        if (!alive) return;
        setState({
          options: page.results.map((row) => ({
            id: row.id,
            label: row.code ? `${row.name} (${row.code})` : row.name || row.id,
          })),
          loading: false,
          failed: false,
        });
      },
      () => {
        if (!alive) return;
        setState({ options: [], loading: false, failed: true });
      }
    );
    return () => {
      alive = false;
    };
  }, [client, enabled]);

  return state;
}

/** Санаи имрӯза ҳамчун `YYYY-MM-DD` дар минтақаи вақти ДАСТГОҲ. */
export function fieldToday(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = `${now.getMonth() + 1}`.padStart(2, "0");
  const day = `${now.getDate()}`.padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Сарҳадҳои рӯзи ҷорӣ ҳамчун мӯҳри ПУРРАи ISO бо минтақаи вақт.
 *
 * `filters_field.InspectionFieldFilter` дар docstring-и худ ошкоро огоҳ
 * мекунад: санаи соддаи бе минтақа дар минтақаи ФАЪОЛи сервер шарҳ дода
 * мешавад. Барои телефони прораб ин маънои «имрӯзи дигар»-ро дошт, бинобар ин
 * ин ҷо ҳамеша шакли пурра сохта мешавад.
 */
export function fieldDayBounds(now: Date = new Date()): { from: string; to: string } {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
  return { from: start.toISOString(), to: end.toISOString() };
}
