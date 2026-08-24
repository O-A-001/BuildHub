"use client";

// Намоиши сана/вақт бо `<time datetime>` — то мошин ҳам қимати хомро бихонад.
//
// ЧАРО ин ҷо мантиқи форматкунӣ ҳаст. `@buildhub/i18n` `formatDate`/
// `formatDateTime` дорад, вале теги `Intl`-и забонро (`ru-RU` барои `tg`)
// СОДИР намекунад, ва бе он `Intl.RelativeTimeFormat` сохта намешавад. Барои
// ҳамин ин ҷо ҳамон харита такрор шудааст — бо як ҷои ягона, то дар даҳ
// компонент пароканда набошад. Вақте пакет `intlLocale`-ро содир кунад, танҳо
// ҳамин як функсия иваз мешавад (ниг. `needs_from_orchestrator`).
//
// Вақти нисбӣ БЕ калиди i18n сохта мешавад: `Intl.RelativeTimeFormat` матни
// ҳозираро аз худи ICU мегирад («2 дня назад», «in 3 hours»). Ин матни
// сахткодшуда НЕСТ — он аз китобхонаи забони муҳит меояд.

import type { CSSProperties } from "react";
import { formatDate, formatDateTime, type Locale } from "@buildhub/i18n";
import { useLocale } from "../../../../locale";
import { formatRelativeTg } from "../format";
import { crmColors } from "./styles";

/** Теги `Intl` барои ҳар забон (ҳамон қарордоди `@buildhub/i18n`). */
const INTL_LOCALE: Readonly<Record<Locale, string>> = {
  tg: "ru-RU",
  ru: "ru-RU",
  en: "en-US",
};

export function intlLocale(locale: Locale): string {
  return INTL_LOCALE[locale];
}

interface RelativeStep {
  /** Ҳадди боло барои интихоби воҳид (мс). */
  limit: number;
  /** Дарозии як воҳид (мс). */
  ms: number;
  unit: Intl.RelativeTimeFormatUnit;
}

const RELATIVE_STEPS: readonly RelativeStep[] = [
  { limit: 60_000, ms: 1_000, unit: "second" },
  { limit: 3_600_000, ms: 60_000, unit: "minute" },
  { limit: 86_400_000, ms: 3_600_000, unit: "hour" },
  { limit: 604_800_000, ms: 86_400_000, unit: "day" },
  { limit: 2_592_000_000, ms: 604_800_000, unit: "week" },
  { limit: 31_536_000_000, ms: 2_592_000_000, unit: "month" },
  { limit: Number.POSITIVE_INFINITY, ms: 31_536_000_000, unit: "year" },
];

const YEAR_MS = 31_536_000_000;

/** `Date` аз сатри ISO; `null` агар қимат сана набошад. */
export function parseIsoDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * Вақти нисбӣ («2 соат пеш»). Матн аз ICU меояд, на аз луғати мо.
 * Агар қимат сана набошад, сатри холӣ бармегардад.
 */
export function formatRelativeTime(
  locale: Locale,
  value: string | null | undefined,
  now: Date | number = Date.now()
): string {
  const date = parseIsoDate(value);
  if (date === null) return "";

  const nowMs = typeof now === "number" ? now : now.getTime();
  const diff = date.getTime() - nowMs;
  const absolute = Math.abs(diff);

  let step: RelativeStep = { limit: Number.POSITIVE_INFINITY, ms: YEAR_MS, unit: "year" };
  for (const candidate of RELATIVE_STEPS) {
    if (absolute < candidate.limit) {
      step = candidate;
      break;
    }
  }

  const amount = Math.round(diff / step.ms);
  // Тоҷикӣ: ICU-и tg вуҷуд надорад ва fallback-и ru-RU калимаҳои русиро
  // («сейчас», «минуты назад») ба UI мебаровард — калимаҳо аз худи мо.
  if (locale === "tg") return formatRelativeTg(amount, step.unit);
  const formatter = new Intl.RelativeTimeFormat(intlLocale(locale), { numeric: "auto" });
  return formatter.format(amount, step.unit);
}

/**
 * Калиди РӮЗи маҳаллӣ (`2026-07-27`) барои гурӯҳбандии timeline.
 *
 * Аз `toISOString()` истифода намешавад: он ба UTC мегузарад ва рӯйдоди соати
 * 01:00-и Душанбе ба рӯзи гузашта меафтод.
 */
export function localDayKey(value: string | null | undefined): string | null {
  const date = parseIsoDate(value);
  if (date === null) return null;
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

/** Фарқи рӯзҳо байни ду сана дар тақвими МАҲАЛЛӢ (0 = имрӯз). */
export function localDayOffset(value: string | null | undefined, now: Date | number = Date.now()): number | null {
  const date = parseIsoDate(value);
  if (date === null) return null;
  const nowDate = typeof now === "number" ? new Date(now) : now;
  const left = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const right = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate()).getTime();
  return Math.round((left - right) / 86_400_000);
}

export type CrmDateTimeMode = "date" | "datetime" | "relative" | "auto";
export type CrmDateTimeTone = "default" | "muted" | "danger";

export interface CrmDateTimeProps {
  /** Сатри ISO аз backend (`ISODate` ё `ISODateTime`). */
  value: string | null | undefined;
  /**
   * `auto` — то 7 рӯз вақти нисбӣ, баъд сана. Ин пешфарз аст, зеро дар CRM
   * рӯйдоди наздик муҳимтар аст ва санаи дақиқ дар `title` мемонад.
   */
  mode?: CrmDateTimeMode;
  /** Матн ҳангоми набудани қимат; пешфарз — `crm.common.notSet`. */
  emptyLabel?: string;
  tone?: CrmDateTimeTone;
  /** Вақти «ҳозира» — барои тест ва пешнамоиши детерминистӣ. */
  now?: Date | number;
  style?: CSSProperties;
}

export function CrmDateTime({
  value,
  mode = "auto",
  emptyLabel,
  tone = "default",
  now,
  style,
}: CrmDateTimeProps) {
  const { locale, t } = useLocale();

  const color =
    tone === "danger" ? crmColors.danger : tone === "muted" ? crmColors.textMuted : undefined;

  const date = parseIsoDate(value);
  if (date === null) {
    // Қимати холӣ ва қимати вайрон ду чизи гуногунанд: холӣ -> «муайян
    // нашудааст», вайрон -> худи сатр, то маълумоти нодуруст пинҳон намонад.
    const text = value ? value : emptyLabel ?? t("crm.common.notSet");
    return (
      <span className="muted" style={{ color, ...style }}>
        {text}
      </span>
    );
  }

  const absolute = formatDateTime(locale, value);
  const nowMs = now === undefined ? Date.now() : typeof now === "number" ? now : now.getTime();
  const withinWeek = Math.abs(date.getTime() - nowMs) < 604_800_000;

  const effectiveMode: CrmDateTimeMode =
    mode === "auto" ? (withinWeek ? "relative" : "date") : mode;

  const text =
    effectiveMode === "relative"
      ? formatRelativeTime(locale, value, nowMs)
      : effectiveMode === "datetime"
        ? absolute
        : formatDate(locale, value);

  return (
    <time dateTime={date.toISOString()} title={absolute} style={{ color, ...style }}>
      {text}
    </time>
  );
}

export default CrmDateTime;
