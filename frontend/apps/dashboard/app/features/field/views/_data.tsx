"use client";

// Қабати ХОНИШ/НАВИШТ ва хатои ПАНҶ экрани амалиётии BuildHub Field:
// ҳозирӣ, мавод, техника, ҳуҷҷат ва огоҳинома.
//
// *** ЧАРО ИН ФАЙЛ ДАР `views/` АСТ, НА ДАР `shared/` ***
// `features/field/shared/` ба мавҷи ПОЙДЕВОР тааллуқ дорад ва дар ҳамин лаҳза
// агентҳои дигар дар он кор мекунанд. Ду агент дар як `shared/index.ts` барои
// ҳамдигар кори нимкораро мешикастанд. Аз ин рӯ ин қабат дар паҳлуи худи
// экранҳо мемонад ва танҳо ба ҳамон панҷ файл хизмат мекунад.
//
// ИН ФАЙЛ ҚАРЗ АСТ ва ошкоро сабт шудааст: вақте экрани ШАШУМ ҳамин hook-ро
// талаб кунад, он бояд ба `shared/` кӯчонида шавад ва аз `shared/index.ts`
// содир гардад — на нусхабардорӣ шавад.
//
// *** ЧАРО НУСХАИ `features/notifications/shared/hooks.ts`, НА ВОРИДОТИ ОН ***
// Ҳамон қоидаи ошкори лоиҳа (Phase 5–14): ҳар домен нусхаи ХУДРО дорад ва аз
// домени дигар вобаста НЕСТ. Барномаи майдонӣ набояд аз тағйири маркази
// огоҳиномаи dashboard биафтад.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ApiClientError } from "@buildhub/api-client";
import { fieldErrorMessage, type Locale } from "@buildhub/i18n";
import type { Paginated, Project } from "@buildhub/types";

import { useLocale } from "../../../locale";

// =============================================================================
// 1. Хониш
// =============================================================================

export interface FieldLoadOptions {
  /** `false` — дархост УМУМАН намеравад (масалан лоиҳа ҳанӯз интихоб нашуд). */
  enabled?: boolean;
  /** Дарозии массив бояд дар ҳар render якхела бошад (талаботи React). */
  deps?: readonly unknown[];
}

export interface FieldLoadState<T> {
  data: T | null;
  error: unknown;
  loading: boolean;
  reload: () => void;
  /** Натиҷаи mutation-ро дастӣ менависад ва давраи хониши ҷориро мебандад. */
  setData: (next: T | null) => void;
}

/**
 * Хониш бо ҳимояи ҶАВОБИ КӮҲНА.
 *
 * Дар шабакаи майдон дархости аввал метавонад аз дуюм ДЕРТАР ояд (2G ->
 * такрори TCP). Бе ҳисобкунаки навбат экран ҷавоби кӯҳнаро болои нав менавишт
 * ва прораб рӯйхати лоиҳаи ҚАБЛИРО мебинад — бе ҳеҷ аломати хато.
 */
export function useFieldLoad<T>(
  loader: (signal: AbortSignal) => Promise<T>,
  options: FieldLoadOptions = {}
): FieldLoadState<T> {
  const { enabled = true, deps = [] } = options;

  const [data, setDataState] = useState<T | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState<boolean>(enabled);
  const [token, setToken] = useState(0);

  const seqRef = useRef(0);
  const mountedRef = useRef(true);
  const loaderRef = useRef(loader);
  useEffect(() => {
    loaderRef.current = loader;
  });

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!enabled) {
      seqRef.current += 1;
      setLoading(false);
      setError(null);
      setDataState(null);
      return;
    }

    const seq = (seqRef.current += 1);
    const controller = new AbortController();

    setLoading(true);
    setError(null);

    const accept = (): boolean => mountedRef.current && seqRef.current === seq;

    loaderRef.current(controller.signal).then(
      (result) => {
        if (!accept()) return;
        setDataState(result);
        setLoading(false);
      },
      (raised: unknown) => {
        if (isFieldAbort(raised) || controller.signal.aborted) return;
        if (!accept()) return;
        setError(raised);
        setLoading(false);
      }
    );

    return () => controller.abort();
    // `deps` аз даъваткунанда меояд ва дарозии он устувор аст.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, token, ...deps]);

  const reload = useCallback(() => setToken((value) => value + 1), []);

  const setData = useCallback((next: T | null) => {
    seqRef.current += 1;
    setLoading(false);
    setDataState(next);
  }, []);

  return { data, error, loading, reload, setData };
}

// =============================================================================
// 2. Навишт
// =============================================================================

export type FieldActionResult<T> =
  | { status: "done"; data: T }
  | { status: "failed"; error: unknown }
  /** Дархости пешина ҳанӯз тамом нашуд — дуюмаш УМУМАН нарафт. */
  | { status: "busy" };

export interface FieldActionState<TArgs extends readonly unknown[], TResult> {
  run: (...args: TArgs) => Promise<FieldActionResult<TResult>>;
  loading: boolean;
  error: unknown;
  clear: () => void;
}

/**
 * Навишт бо қулфи submit-и ДУКАРАТА.
 *
 * Дар телефон ин на нозукӣ, балки шарт аст: ангушт дар дастпӯшак аксаран ду
 * бор мезанад ва `check-in`-и дуюм 409 мегирад — корбар хатои «аллакай қайд
 * шудед»-ро мебинад, дар ҳоле ки ХУДАШ ҳамин ҳозир қайд кард.
 */
export function useFieldAction<TArgs extends readonly unknown[], TResult>(
  mutator: (...args: TArgs) => Promise<TResult>
): FieldActionState<TArgs, TResult> {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const busyRef = useRef(false);
  const mountedRef = useRef(true);
  const mutatorRef = useRef(mutator);
  useEffect(() => {
    mutatorRef.current = mutator;
  });

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const run = useCallback(async (...args: TArgs): Promise<FieldActionResult<TResult>> => {
    // Қулф ФАВРӢ мешавад — ҳеҷ `await` пеш аз он, вагарна ду клики паиҳам
    // ҳарду аз санҷиш мегузаранд.
    if (busyRef.current) return { status: "busy" };
    busyRef.current = true;

    if (mountedRef.current) {
      setLoading(true);
      setError(null);
    }

    try {
      const data = await mutatorRef.current(...args);
      if (mountedRef.current) setLoading(false);
      return { status: "done", data };
    } catch (raised: unknown) {
      if (mountedRef.current) {
        setLoading(false);
        setError(raised);
      }
      return { status: "failed", error: raised };
    } finally {
      busyRef.current = false;
    }
  }, []);

  const clear = useCallback(() => {
    setError(null);
    setLoading(false);
  }, []);

  return { run, loading, error, clear };
}

// =============================================================================
// 3. Хатоҳо
// =============================================================================

/** `AbortController.abort()` хато нест — дархостро худи мо бекор кардем. */
export function isFieldAbort(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

/** Сервер умуман ҷавоб надод (дар майдон — ҳолати ҲАРРӮЗА). */
export function isFieldOffline(error: unknown): boolean {
  if (error instanceof ApiClientError) return false;
  if (isFieldAbort(error)) return false;
  return error instanceof TypeError;
}

/**
 * КОНФЛИКТ: сабтро дар ҳамин фосила каси дигар иваз кард.
 *
 * Ҳам `409` ва ҳам `stale_version` гирифта мешаванд: сарҳадҳои гуногун ҳамон
 * ҳолатро бо статуси гуногун мефиристанд ва экран набояд онҳоро фарқ кунад.
 */
export function isFieldConflict(error: unknown): boolean {
  if (!(error instanceof ApiClientError)) return false;
  return error.status === 409 || error.code === "stale_version";
}

export function isFieldForbidden(error: unknown): boolean {
  return error instanceof ApiClientError && (error.status === 403 || error.status === 401);
}

/** `request_id`-и сервер; сатри холӣ агар набошад. */
export function fieldRequestId(error: unknown): string {
  return error instanceof ApiClientError ? error.requestId : "";
}

/** Иҷозати лозимӣ аз `details`, агар backend онро гуфта бошад. */
export function fieldRequiredPermission(error: unknown): string {
  if (!(error instanceof ApiClientError)) return "";
  const { details } = error;
  if (details === null || details === undefined || Array.isArray(details)) return "";
  if (typeof details !== "object") return "";
  const value = (details as Record<string, unknown>).required_permission;
  return typeof value === "string" ? value : "";
}

/**
 * Коди хатои НАМОИШ — функсияи СОФ.
 *
 * Тартиб: коди домен -> статуси HTTP -> шабака -> `unknown`. Худи матн аз
 * `fieldErrorMessage` меояд ва коди НОШИНОС ба паёми умумӣ меафтад, на ба
 * сатри холӣ ва на ба худи код (§127).
 */
export function fieldErrorCode(error: unknown): string {
  if (isFieldOffline(error)) return "network_error";
  if (error instanceof ApiClientError) {
    if (error.code) return error.code;
    if (error.status === 401 || error.status === 403) return "permission_denied";
    if (error.status === 404) return "not_found";
    if (error.status === 409) return "stale_version";
    if (error.status === 422) return "business_rule_violation";
    if (error.status === 429) return "rate_limited";
    if (error.status >= 500) return "service_unavailable";
  }
  return "unknown";
}

/** Паёми тайёр барои забони додашуда — функсияи СОФ (тест онро даъват мекунад). */
export function fieldErrorText(locale: Locale, error: unknown): string {
  if (error === null || error === undefined) return "";
  return fieldErrorMessage(locale, fieldErrorCode(error));
}

export interface FieldErrorHelpers {
  message: (error: unknown) => string;
  requestId: (error: unknown) => string;
  requiredPermission: (error: unknown) => string;
  isConflict: (error: unknown) => boolean;
  isForbidden: (error: unknown) => boolean;
  isOffline: (error: unknown) => boolean;
}

/** Ёварони хато барои забони ҶОРӢ. */
export function useFieldError(): FieldErrorHelpers {
  const { locale } = useLocale();
  const message = useCallback((error: unknown) => fieldErrorText(locale, error), [locale]);
  return useMemo(
    () => ({
      message,
      requestId: fieldRequestId,
      requiredPermission: fieldRequiredPermission,
      isConflict: isFieldConflict,
      isForbidden: isFieldForbidden,
      isOffline: isFieldOffline,
    }),
    [message]
  );
}

// =============================================================================
// 4. Ёварони ФОРМАТ (соф — ҳеҷ React)
// =============================================================================

/** `2026-08-15T06:12:00Z` -> `06:12`; қимати нодуруст -> `—`. */
export function fieldTime(value: string | null | undefined): string {
  if (!value) return "—";
  const moment = new Date(value);
  if (Number.isNaN(moment.getTime())) return "—";
  return moment.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
}

/** Сана дар шакли кӯтоҳи маҳаллӣ; қимати нодуруст -> `—`. */
export function fieldDate(value: string | null | undefined): string {
  if (!value) return "—";
  const moment = new Date(value);
  if (Number.isNaN(moment.getTime())) return "—";
  return moment.toLocaleDateString(undefined, { day: "2-digit", month: "2-digit", year: "numeric" });
}

/** Санаи ИМРӮЗ дар шакли `YYYY-MM-DD`-и МАҲАЛЛӢ (на UTC — `toISOString` дар TZ+5 як рӯз хато медиҳад). */
export function fieldToday(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = `${now.getMonth() + 1}`.padStart(2, "0");
  const day = `${now.getDate()}`.padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * `DecimalString` -> адад. Қимати вайрон `NaN` НАМЕДИҲАД, балки `null` —
 * даъваткунанда маҷбур мешавад ҳолати «рақам нест»-ро ошкоро коркард кунад.
 */
export function fieldNumber(value: string | null | undefined): number | null {
  if (value === null || value === undefined || value.trim() === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

/** Рақами хондашаванда; `null` -> `—`. */
export function fieldQuantity(value: string | null | undefined): string {
  const parsed = fieldNumber(value);
  if (parsed === null) return "—";
  return String(parsed);
}

/** UUID-и дароз дар экрани 360px — ҳашт аломати аввал кифоя аст. */
export function fieldShortId(value: string | null | undefined): string {
  if (!value) return "—";
  return value.length <= 10 ? value : `${value.slice(0, 8)}…`;
}

// =============================================================================
// 5. Интихоби лоиҳа — ҶУЗЪИ муштараки СЕ экран
// =============================================================================

export interface FieldProjectPickerProps {
  label: string;
  /** Матни варианти холӣ: «аввал интихоб кунед» ё «ҳамаи лоиҳаҳо». */
  placeholder: string;
  value: string;
  onChange: (next: string) => void;
  state: { data: Paginated<Project> | null; loading: boolean; error: unknown };
}

/**
 * Интихоби лоиҳа — `<select>`-и НАТИВӢ.
 *
 * *** ЧАРО НАТИВӢ ***
 * Android ва iOS барои `<select>` рӯйхати СИСТЕМАВИИ пуррасаҳифа мекушоянд, ки
 * бо як даст ва бо дастпӯшак кор мекунад ва ҷустуҷӯи ҳарфӣ дорад. Ҳар dropdown-и
 * худсохт дар ҳамон ҷо сатрҳои 20px медод — зери ҳадди ламси 48px.
 *
 * *** ЧАРО ДАР ФАЙЛИ МУШТАРАК, НА ДАР ЭКРАНИ ҲОЗИРӢ ***
 * Ҳозирӣ, техника ва ҳуҷҷат ҳар се ҳамин интихобро доранд. Дар аввал он дар
 * `attendance-view` буд ва ду экрани дигар аз он ворид мекарданд — яъне экрани
 * ҳуҷҷат аз экрани ҳозирӣ вобаста мешуд, ҳол он ки байни онҳо ҳеҷ иртиботи
 * маъноӣ нест.
 */
export function FieldProjectPicker({
  label,
  placeholder,
  value,
  onChange,
  state,
}: FieldProjectPickerProps) {
  return (
    <label style={{ display: "grid", gap: 6, marginTop: 16 }}>
      <span className="bhfl-label" style={{ marginBottom: 0 }}>{label}</span>
      <select
        className="bhfl-input"
        data-testid="field-project-picker"
        value={value}
        disabled={state.loading}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">{placeholder}</option>
        {(state.data?.results ?? []).map((project) => (
          <option key={project.id} value={project.id}>
            {project.name}
          </option>
        ))}
      </select>
    </label>
  );
}
