"use client";

// Ҷадвали `by_project`-и бахшҳо ва диаграммаи муқоисаи он (§124).
//
// *** ЧАРО ЯК КОМПОНЕНТ БАРОИ ҲАФТ БАХШ ***
// Ҳар бахш ҳамон сохторро дорад: шиносаи лоиҳа + маҷмӯи майдонҳои ХУДАШ.
// Ном ва форматкунии ҳар майдон аллакай дар `overview/format.ts`
// (`fieldLabel`/`fieldText`) ҳал шудаанд, бинобар ин ҳафт нусхаи ҷадвал
// маънои ҳафт вожаномаи ҷудо мебуд.
//
// *** МАЙДОНИ МАСКШУДА СУТУН НАМЕГИРАД (§107) ***
// Агар ҳатто ЯК сатр майдонро дошта бошад, сутун сохта мешавад; агар ҳеҷ
// сатр онро надошта бошад, сутун УМУМАН нест. Сутуни холии «—» ба корбар
// мегуфт, ки «маълумот нест», дар ҳоле ки ҳақиқат «шумо инро намебинед» аст.
//
// *** ДИАГРАММА ТАНҲО ВАҚТЕ, КИ МУҚОИСА МАЪНО ДОРАД ***
// `chartField` ихтиёрист. Барои ҷадвали ду-лоиҳагӣ ё барои майдони матнӣ
// диаграмма ҳеҷ чиз илова намекунад — ва `ChartWithTable` ҳамоно ҷадвалро
// render мекунад, бинобар ин маълумот ҳеҷ гоҳ гум намешавад.

import { useMemo } from "react";
import type { ExecutiveSectionRowIdentity } from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  ChartBars,
  ChartWithTable,
  chartValue,
  type ChartRow,
  type ExecutiveColumn,
} from "../shared";
import { fieldLabel, fieldText, has } from "../overview";

/** Ҳадди сатрҳои диаграмма — корт аст, на реестр. */
export const CHART_ROW_LIMIT = 12;

/** Камтарин шумораи лоиҳа, ки муқоисаро МАЪНОДОР мекунад. */
export const CHART_MIN_ROWS = 2;

export interface ByProjectTableProps<TRow extends ExecutiveSectionRowIdentity> {
  rows: readonly TRow[];
  /** Майдонҳои ҲАМИН бахш бо тартиби намоиш. */
  fields: readonly string[];
  /** Асъори бахш; сатри холӣ = маблағ ҳамчун адади оддӣ. */
  currency: string;
  /** Майдони муқоиса (§124). `undefined` = бе диаграмма. */
  chartField?: string;
  caption?: string;
  title?: string;
  loading?: boolean;
}

export function ByProjectTable<TRow extends ExecutiveSectionRowIdentity>({
  rows,
  fields,
  currency,
  chartField,
  caption,
  title,
  loading = false,
}: ByProjectTableProps<TRow>) {
  const { t, locale } = useLocale();

  // Сутун танҳо барои майдоне, ки ақаллан як сатр воқеан дорад (§107).
  const visible = useMemo(
    () => fields.filter((field) => rows.some((row) => has(row, field))),
    [fields, rows]
  );

  const columns = useMemo<ExecutiveColumn<TRow>[]>(() => {
    const identity: ExecutiveColumn<TRow> = {
      key: "project",
      header: t("executive.sections.project"),
      render: (row) => (
        <span className="stack" style={{ gap: 2 }}>
          <span style={{ fontWeight: 600 }}>{row.project_code}</span>
          <span className="muted" style={{ fontSize: 12 }}>
            {row.project_name}
          </span>
        </span>
      ),
    };
    const rest = visible.map<ExecutiveColumn<TRow>>((field) => ({
      key: field,
      header: fieldLabel(t, field),
      numeric: true,
      render: (row) =>
        fieldText({ locale, t, currency }, field, (row as Record<string, unknown>)[field]),
    }));
    return [identity, ...rest];
  }, [currency, locale, t, visible]);

  const chartRows = useMemo<ChartRow[]>(() => {
    if (chartField === undefined || !visible.includes(chartField)) return [];
    if (rows.length < CHART_MIN_ROWS) return [];
    const slice = rows.slice(0, CHART_ROW_LIMIT);
    // `chartValue` ТАНҲО ба геометрия меравад; матни ҳар сатр сатри СЕРВЕР аст.
    let max = 0;
    for (const row of slice) {
      const magnitude = Math.abs(
        chartValue(String((row as Record<string, unknown>)[chartField] ?? ""))
      );
      if (magnitude > max) max = magnitude;
    }
    return slice.map((row) => {
      const raw = (row as Record<string, unknown>)[chartField];
      const magnitude = Math.abs(chartValue(raw === undefined ? "" : String(raw)));
      return {
        key: row.project_id,
        label: row.project_code,
        value: fieldText({ locale, t, currency }, chartField, raw),
        ratio: max === 0 ? 0 : magnitude / max,
      };
    });
  }, [chartField, currency, locale, rows, t, visible]);

  return (
    <ChartWithTable<TRow>
      title={title}
      chart={chartRows.length === 0 ? null : <ChartBars rows={chartRows} />}
      columns={columns}
      rows={rows}
      rowKey={(row) => row.project_id}
      caption={caption ?? t("executive.sections.byProjectCaption")}
      loading={loading}
    />
  );
}
