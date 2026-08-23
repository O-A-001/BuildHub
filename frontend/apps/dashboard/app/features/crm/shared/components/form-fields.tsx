"use client";

// Кирпичҳои УМУМИИ форма барои ҳамаи домен-ҳои CRM.
//
// ЧАРО ИН ҶО, дар `shared/components`. Ин кирпичҳо ҳеҷ дархост намефиристанд,
// ҳеҷ иҷозат намесанҷанд ва ҳеҷ ҳолати доменро нигоҳ намедоранд — маҳз таърифи
// ҳамин модул. Пештар онҳо дар `crm/contacts` меистоданд ва `leads` маҷбур буд
// ба домени бегона ворид шавад; акнун ҳар домен онҳоро аз як ҷои муштарак
// мегирад.
//
// ЧАРО НЕ `LabeledField`-и мавҷуда. `LabeledField` (`components/unit/ui`) танҳо
// матни label ва hint медиҳад. Талаботи Phase 3 аз он васеътар аст ва ҳар як
// банди он сабаби амалӣ дорад:
//   * нишони ҲАТМӢ, ки ҳам визуалӣ ва ҳам барои screen reader кор мекунад;
//   * хатои СЕРВЕР дар назди худи майдон (`crmFieldErrors`) — ва маҳз ҳамон
//     майдон бояд `aria-invalid` гирад, вагарна корбари screen reader намедонад,
//     ки кадомаш нодуруст аст;
//   * `aria-describedby`, ки ҲАМ ба hint ва ҲАМ ба хато ишора мекунад.
// Барои ҳамин ин ҷо як компоненти якхела ҳаст ва ҳар форма онро такрор
// намекунад.
//
// Ҳеҷ матни сахткодшуда нест: ҳар сатр аз `useLocale().t` меояд.

import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { CSSProperties, FormEvent, ReactNode } from "react";
import { IconError, controlStyle as bhControlStyle } from "@buildhub/ui";
import { useLocale } from "../../../../locale";
// Аз худи `./styles`, на аз barrel-и `./index` — вагарна модул ба barrel-и
// худаш вобаста мешуд ва даври воридот пайдо мешуд.
import { crmColors, srOnly, useCrmSharedStyles } from "./styles";

/** Ҳамаи хатоҳои майдонҳо: `{ номи майдон -> паёми маҳаллисозишуда }`. */
export type CrmFieldErrors = Record<string, string>;

/**
 * Оё компонент дар БРАУЗЕР зинда шуд?
 *
 * *** ЧАРО ИН ТАЛАБОТИ МАҲСУЛОТ АСТ, НА МУТОБИҚАТИ ТЕСТ ***
 * Markup-и server пеш аз пайвастшавии React ҳам намоён, ҳам пуршаванда ва ҳам
 * «пахшшаванда» аст — вале ягон event handler надорад. Дар ҳамин фосила пахши
 * тугма ХОМӮШОНА гум мешавад ва матни воридкарда ҳангоми hydration бо қимати
 * `props` иваз мегардад: корбар мебинад, ки навиштаи ӯ нопадид шуд. Дар мошини
 * зуд ин ҳеҷ гоҳ дида намешавад, дар дастгоҳи суст — доимӣ.
 *
 * `useEffect` танҳо БАЪДИ hydration иҷро мешавад, бинобар ин HTML-и server
 * ҳамеша `false` дорад ва браузер `true`. Ҳамин як аломат ҳам ба корбар
 * (тавассути CSS/`disabled`, агар домен хоҳад) ва ҳам ба автоматика имкон
 * медиҳад, ки лаҳзаи омодагиро ДАҚИҚ бидонанд.
 */
export function useHydrated(): boolean {
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  return hydrated;
}

/** Қимати атрибути `data-hydrated` (ҳамеша сатр, то SSR ва CSR якхела бошанд). */
export function hydratedAttribute(hydrated: boolean): "true" | "false" {
  return hydrated ? "true" : "false";
}

export interface CrmFormProps {
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
  /** `<form>` бе валидатсияи браузер — паёмҳои он тарҷуманашуда мебошанд. */
  noValidate?: boolean;
  "aria-labelledby"?: string;
  "aria-label"?: string;
  id?: string;
}

/**
 * `<form>`-и ЯГОНАИ CRM.
 *
 * ЧАРО КОМПОНЕНТИ ҶУДОГОНА. Аломати `data-hydrated` ба ҲАР формаи CRM лозим аст
 * (ниг. `useHydrated`). Агар ҳар форма онро худаш мегузошт, як форма дер ё зуд
 * фаромӯш мешуд ва маҳз ҳамон ҷо race бармегашт. Ин ҷо аломат ЯК ҶОЙ аст ва
 * ҳар форма онро ройгон мегирад.
 *
 * Атрибут маҳз дар худи `<form>` меистад, на дар печонаи берунӣ: интизорӣ бояд
 * ба ҲАМОН унсуре баста шавад, ки handler-и `submit`-ро мегирад.
 */
export function CrmForm({
  onSubmit,
  children,
  className,
  style,
  noValidate = true,
  id,
  ...aria
}: CrmFormProps) {
  const hydrated = useHydrated();
  return (
    <form
      id={id}
      className={className}
      style={style}
      noValidate={noValidate}
      data-hydrated={hydratedAttribute(hydrated)}
      aria-labelledby={aria["aria-labelledby"]}
      aria-label={aria["aria-label"]}
      onSubmit={onSubmit}
    >
      {children}
    </form>
  );
}

export interface CrmFieldProps {
  label: string;
  /** `id`-и унсури воридот — `label` ва `aria-describedby` ба он мебанданд. */
  htmlFor: string;
  hint?: string;
  /** Паёми хато (аз сервер ё аз санҷиши маҳаллӣ). */
  error?: string | undefined;
  required?: boolean;
  children: (ids: {
    describedBy: string | undefined;
    invalid: boolean;
    /** Ба унсури воридот `aria-required` гузошта шавад. */
    required: boolean;
  }) => ReactNode;
  /** Майдонро ба тамоми паҳно паҳн мекунад (матни дароз). */
  wide?: boolean;
}

/**
 * Як майдони форма бо label, hint, нишони ҳатмӣ ва хато.
 *
 * `children` функсия аст, на унсур: маҳз он `aria-describedby` ва
 * `aria-invalid`-и ҳисобшударо мегирад. Бо `ReactNode`-и оддӣ ҳар форма
 * маҷбур мешуд ин ду атрибутро дастӣ ҳисоб кунад ва зуд ё дер онҳоро фаромӯш
 * мекард.
 */
export function CrmField({
  label,
  htmlFor,
  hint,
  error,
  required = false,
  children,
  wide = false,
}: CrmFieldProps) {
  const { t } = useLocale();
  const hintId = `${htmlFor}-hint`;
  const errorId = `${htmlFor}-error`;
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(" ");

  return (
    <div
      className="stack"
      style={{
        gap: 4,
        minWidth: wide ? 280 : 180,
        flex: wide ? "1 1 100%" : "1 1 220px",
      }}
    >
      {/*
        Нишони «ҳатмӣ» БЕРУН аз `<label>` меистад ва семантикаи он ба
        `aria-required`-и худи унсури воридот дода мешавад.

        ЧАРО: агар «*» ё матни «Ҳатмист» дар дохили `<label>` мебуд, матни
        label ба «Ном *» табдил меёфт — яъне номи дастраси майдон дигар ба
        нишонаи он баробар набуд ва ҳам корбари screen reader ва ҳам тест
        майдонро аз рӯи номи ҳақиқияш ёфта наметавонистанд. `aria-required`
        ҳамон маълумотро ба таври мошинхон медиҳад.
      */}
      <span className="row" style={{ gap: 4, alignItems: "baseline" }}>
        <label
          htmlFor={htmlFor}
          style={{ fontSize: 13, fontWeight: 600, color: crmColors.textStrong, lineHeight: "18px" }}
        >
          {label}
        </label>
        {required ? (
          <span
            aria-hidden="true"
            title={t("crm.common.required")}
            style={{ color: crmColors.accentText, fontSize: 13, fontWeight: 600 }}
          >
            *
          </span>
        ) : null}
      </span>

      {children({
        describedBy: describedBy === "" ? undefined : describedBy,
        invalid: Boolean(error),
        required,
      })}

      {hint ? (
        <span id={hintId} style={{ fontSize: 12, color: crmColors.textMuted }}>
          {hint}
        </span>
      ) : null}

      {error ? (
        <span
          id={errorId}
          role="alert"
          style={{ fontSize: 12, fontWeight: 600, color: crmColors.danger }}
        >
          {error}
        </span>
      ) : null}
    </div>
  );
}

/**
 * Бахши форма бо сарлавҳаи худ — `<fieldset>` барои гурӯҳбандии дуруст.
 *
 * Намуд: панел (ҳошияи 1px, радиуси 8, бе соя) бо унвони 15px — ҳамон
 * «корти бахш», ки формаҳои дароз ба он гурӯҳ мешаванд.
 */
export function CrmFormSection({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <fieldset
      style={{
        border: `1px solid ${crmColors.border}`,
        borderRadius: 8,
        background: crmColors.surface,
        padding: "12px 20px 20px",
        margin: 0,
        minWidth: 0,
      }}
    >
      <legend style={{ fontSize: 15, fontWeight: 600, padding: "0 6px", color: crmColors.text }}>
        {title}
      </legend>
      {description ? (
        <p style={{ margin: "0 0 12px", fontSize: 13, color: crmColors.textMuted }}>{description}</p>
      ) : null}
      <div className="row" style={{ gap: 14, alignItems: "flex-start", flexWrap: "wrap" }}>
        {children}
      </div>
    </fieldset>
  );
}

/**
 * Стили унсури воридот бо нишони визуалии хато.
 *
 * Андоза, радиус ва ҳалқаи фокус аз `globals.css` меоянд (36px дар мизи корӣ,
 * 44px дар ламс) — ин ҷо танҳо бар ва ранги ҳошия аз рӯи эътибор.
 */
export function controlStyle(invalid: boolean): CSSProperties {
  return bhControlStyle(invalid);
}

export interface CrmOption {
  value: string;
  label: string;
}

/**
 * `<select>`-и якхела.
 *
 * `placeholder` унсури «интихоб нашуда» аст ва ҳамеша қимати холӣ дорад — маҳз
 * ҳамин фарқи «интихоб нашуд» аз «интихоби холӣ»-ро нигоҳ медорад.
 */
export function CrmSelect({
  id,
  value,
  options,
  onChange,
  placeholder,
  disabled = false,
  describedBy,
  invalid = false,
  required = false,
  testId,
}: {
  id: string;
  value: string;
  options: readonly CrmOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  describedBy?: string | undefined;
  invalid?: boolean;
  required?: boolean;
  /** Локатори устувори қарордоди CRM (`crm-<домен>-<майдон>`). */
  testId?: string;
}) {
  return (
    <select
      id={id}
      className="crm-focusable"
      data-testid={testId}
      value={value}
      disabled={disabled}
      aria-describedby={describedBy}
      aria-required={required ? true : undefined}
      aria-invalid={invalid ? true : undefined}
      onChange={(event) => onChange(event.target.value)}
      style={controlStyle(invalid)}
    >
      {placeholder !== undefined ? <option value="">{placeholder}</option> : null}
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

/** Checkbox бо матни худ — label дар ҳамин ҷо, бинобар ин `CrmField` лозим нест. */
export function CrmCheckbox({
  id,
  checked,
  onChange,
  label,
  hint,
  disabled = false,
  testId,
}: {
  id: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  hint?: string;
  disabled?: boolean;
  /** Локатори устувори қарордоди CRM (`crm-<домен>-<майдон>`). */
  testId?: string;
}) {
  const hintId = `${id}-hint`;
  return (
    <div className="stack" style={{ gap: 2, minWidth: 180, flex: "1 1 220px" }}>
      <label htmlFor={id} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
        <input
          id={id}
          type="checkbox"
          className="crm-focusable"
          data-testid={testId}
          checked={checked}
          disabled={disabled}
          aria-describedby={hint ? hintId : undefined}
          onChange={(event) => onChange(event.target.checked)}
        />
        <span>{label}</span>
      </label>
      {hint ? (
        <span id={hintId} style={{ fontSize: 12, color: crmColors.textMuted }}>
          {hint}
        </span>
      ) : null}
    </div>
  );
}

/**
 * Сарлавҳаи хатоҳои форма — эълони `aria-live` барои screen reader.
 *
 * Бе ин блок корбари screen reader пас аз пахши «Нигоҳ доштан» ҳеҷ чиз
 * намешунид: хатоҳо дар назди майдонҳо пайдо мешаванд, вале фокус дар тугма
 * мемонад.
 */
export function CrmFormError({
  message,
  requestId,
  fieldCount,
}: {
  message: string;
  requestId?: string;
  fieldCount: number;
}) {
  const { t } = useLocale();
  useCrmSharedStyles();
  // Минтақаи эълон ҲАМЕША дар DOM мемонад — screen reader матни ба минтақаи
  // МАВҶУДА иловашударо мехонад, вале пайдо шудани худи минтақаро не.
  if (message === "" && fieldCount === 0) {
    return <div role="alert" aria-live="assertive" style={srOnly} />;
  }
  return (
    <div
      role="alert"
      aria-live="assertive"
      style={{
        border: `1px solid ${crmColors.border}`,
        borderLeft: `3px solid ${crmColors.danger}`,
        borderRadius: 8,
        padding: "10px 14px",
        background: crmColors.surface,
        color: crmColors.text,
      }}
    >
      <p style={{ margin: 0, display: "flex", alignItems: "center", gap: 8, fontWeight: 600 }}>
        <IconError size={16} style={{ color: crmColors.danger, flex: "0 0 auto" }} />
        <span>{message === "" ? t("crm.validation.formHasErrors") : message}</span>
      </p>
      {fieldCount > 0 ? (
        <p style={{ margin: "4px 0 0", fontSize: 12, color: crmColors.textMuted }}>
          {t("crm.validation.fixBeforeSave")}
        </p>
      ) : null}
      {requestId !== undefined && requestId !== "" ? (
        <p style={{ margin: "4px 0 0", fontSize: 12, color: crmColors.textMuted }}>
          {t("crm.common.details")}: <code>{requestId}</code>
        </p>
      ) : null}
    </div>
  );
}

/**
 * Огоҳии «тағйироти нигоҳ надошта».
 *
 * Ду сатҳ дорад ва ҳарду лозиманд:
 *   * `beforeunload` — пӯшидани таб ва навсозии саҳифаро мегирад;
 *   * `confirm`-и дохилӣ (`confirmLeave`) — гузариши дохилии Next-ро, ки
 *     `beforeunload` умуман намебинад.
 *
 * `confirm` дар jsdom мавҷуд аст ва тест метавонад онро иваз кунад, бинобар ин
 * ин роҳ санҷидашаванда мемонад.
 */
export function useUnsavedGuard(dirty: boolean): { confirmLeave: () => boolean } {
  const { t } = useLocale();
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;

  useEffect(() => {
    if (typeof window === "undefined") return;
    const handler = (event: BeforeUnloadEvent) => {
      if (!dirtyRef.current) return;
      event.preventDefault();
      // Браузерҳои муосир матни худро нишон медиҳанд; қимати бозгашт танҳо
      // барои мутобиқати кӯҳна лозим аст.
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, []);

  return {
    confirmLeave: () => {
      if (!dirtyRef.current) return true;
      if (typeof window === "undefined") return true;
      return window.confirm(t("crm.common.leaveWithoutSaving"));
    },
  };
}

/**
 * Ҳолати матнии форма.
 *
 * ҲАМАИ майдонҳо ҳамчун САТР нигоҳ дошта мешаванд — ҳатто рақам ва сана. Ин
 * қасдан аст: `<input>` ба ҳар ҳол сатр медиҳад, ва табдили барвақтӣ ба рақам
 * ҳолати «корбар ҳанӯз менависад» (`"12."`, `"-"`) -ро вайрон мекунад. Табдил
 * як бор, дар лаҳзаи сохтани бадан, иҷро мешавад.
 */
export function useFormState<T extends Record<string, string | boolean>>(
  initial: T
): {
  values: T;
  setValue: <K extends keyof T>(key: K, value: T[K]) => void;
  reset: (next: T) => void;
  dirty: boolean;
} {
  const [values, setValues] = useState<T>(initial);
  const [baseline, setBaseline] = useState<T>(initial);

  const dirty = useMemo(
    () => Object.keys(baseline).some((key) => values[key as keyof T] !== baseline[key as keyof T]),
    [baseline, values]
  );

  return {
    values,
    setValue: (key, value) => setValues((previous) => ({ ...previous, [key]: value })),
    reset: (next) => {
      setValues(next);
      setBaseline(next);
    },
    dirty,
  };
}

/** `id`-и устувор барои майдонҳои як форма (`useId` + номи майдон). */
export function useFieldIds(): (name: string) => string {
  const prefix = useId();
  return (name: string) => `${prefix}${name}`;
}
