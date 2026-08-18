"use client";

// Экрани «Санҷишҳо» — `/field/inspections`.
//
// =============================================================================
// *** ЧАРО ФИЛТРИ «ИМРӮЗА» ДАР СЕРВЕР АСТ, НА ДАР ТЕЛЕФОН ***
// =============================================================================
//
// Ин саволи меъмории мавҷ буд ва ҷавоби он дар `filters_field.py` навишта
// шудааст. Филтри мизоҷӣ ду камбудии ҶИДДӢ дошт:
//
//   1. телефон маҷбур мешуд ТАМОМИ рӯйхати лоиҳаро аз интернети сайт кашад, то
//      се сатрро нишон диҳад;
//   2. ва бадтараш — саҳифабандӣ `count`-ро аз queryset-и ФИЛТРНАШУДА мегирад,
//      яъне рақами «12 санҷиш» дурӯғ мешуд.
//
// Аз ин рӯ филтр ба сервер рафт: `scheduled_at__gte`/`__lte` дар
// `InspectionFieldFilter`. Ин ҷо мо танҳо сарҳадҳои рӯзро месозем — ва маҳз
// ҳамон тавре, ки docstring-и филтр талаб мекунад: мӯҳри ПУРРАи ISO бо минтақаи
// вақт, на санаи соддаи `2026-08-14`. Санаи содда дар минтақаи ФАЪОЛи сервер
// шарҳ дода мешуд ва «имрӯзи» прораб бо «имрӯзи» сервер фарқ мекард.
//
// =============================================================================
// *** ҚАРЗИ ТИПҲО ***
// =============================================================================
//
// `InspectionFilters`-и `@buildhub/types` ин ду параметрро ҳанӯз эълон
// намекунад: пакет ба ин мавҷ тааллуқ надорад ва даст расондан ба он манъ аст.
// Аз ин рӯ ин ҷо васеъкунии МАҲАЛЛӢ эълон мешавад. Он қарордодро вайрон
// намекунад (`getList` ҳар калидро ба query мебарад), вале рӯзе бояд ба пакет
// кӯчад — то он рӯз ин сатр қарзи ошкор аст.

import { useMemo, useState } from "react";
import Link from "next/link";
import { useAuth } from "@buildhub/auth";
import { formatDateTime } from "@buildhub/i18n";
import type { InspectionFilters, InspectionListItem } from "@buildhub/types";

import { useLocale } from "../../../locale";
import {
  FieldEmptyState,
  FieldErrorState,
  FieldLoadingState,
  FieldPageHeader,
  fieldColors,
  fieldCardStyle,
} from "../shared";
import {
  FieldApiMissing,
  FieldFormField,
  FieldSection,
  FieldStatusBadge,
  fieldDayBounds,
  resolveFieldInspectionsApi,
  useFieldErrorText,
  useFieldProjectOptions,
  useFieldQuery,
} from "./reporting-shared";

/** Васеъкунии МАҲАЛЛӢ — ниг. «қарзи типҳо» дар сарлавҳаи файл. */
export type FieldInspectionFilters = InspectionFilters & {
  scheduled_at__gte?: string;
  scheduled_at__lte?: string;
  status_in?: string;
};

export function FieldInspectionsView() {
  const { t, locale } = useLocale();
  const { client } = useAuth();
  const errorText = useFieldErrorText();

  const api = useMemo(() => resolveFieldInspectionsApi(client), [client]);
  const projects = useFieldProjectOptions(client, api !== null);

  const [project, setProject] = useState("");
  const [todayOnly, setTodayOnly] = useState(true);

  const list = useFieldQuery<readonly InspectionListItem[]>(
    api !== null
      ? async () => {
          const filters: FieldInspectionFilters = {
            page_size: 50,
            ordering: "scheduled_at",
          };
          if (project !== "") filters.project = project;
          if (todayOnly) {
            const bounds = fieldDayBounds();
            filters.scheduled_at__gte = bounds.from;
            filters.scheduled_at__lte = bounds.to;
          }
          const page = await api.inspections.list(filters);
          return page.results;
        }
      : null,
    [api, project, todayOnly]
  );

  if (api === null) {
    return (
      <>
        <FieldPageHeader title={t("field.inspection.title")} />
        <FieldApiMissing />
      </>
    );
  }

  const rows = list.data ?? [];

  return (
    <>
      <FieldPageHeader title={t("field.inspection.title")} />

      <FieldSection title={t("field.reporting.select")}>
        <FieldFormField
          label={t("field.reporting.project")}
          htmlFor="bhfl-in-project"
          hint={projects.failed ? t("field.reporting.lookupFailed") : undefined}
        >
          {({ describedBy }) =>
            projects.failed ? (
              <input
                id="bhfl-in-project"
                className="bhfl-input"
                value={project}
                aria-describedby={describedBy}
                onChange={(event) => setProject(event.target.value)}
              />
            ) : (
              <select
                id="bhfl-in-project"
                className="bhfl-input"
                value={project}
                aria-describedby={describedBy}
                onChange={(event) => setProject(event.target.value)}
              >
                <option value="">{t("field.inspection.all")}</option>
                {projects.options.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
            )
          }
        </FieldFormField>

        {/*
          Ду тугмаи ҳолати ҷудо, на checkbox: дар телефон ҳадафи 48px лозим аст
          ва ҳолати фаъол бояд ҳам бо матн, ҳам бо `aria-pressed` эълон шавад —
          ранг ягона аломат нест (§28).
        */}
        <div style={{ display: "grid", gridAutoFlow: "column", gap: 8 }}>
          <button
            type="button"
            className={todayOnly ? "bhfl-btn bhfl-btn-primary" : "bhfl-btn"}
            aria-pressed={todayOnly}
            onClick={() => setTodayOnly(true)}
          >
            {t("field.inspection.today")}
          </button>
          <button
            type="button"
            className={todayOnly ? "bhfl-btn" : "bhfl-btn bhfl-btn-primary"}
            aria-pressed={!todayOnly}
            onClick={() => setTodayOnly(false)}
          >
            {t("field.inspection.all")}
          </button>
        </div>
      </FieldSection>

      {list.loading ? (
        <FieldLoadingState />
      ) : list.error !== null ? (
        <FieldErrorState message={errorText(list.error)} onRetry={list.reload} />
      ) : rows.length === 0 ? (
        <FieldEmptyState
          variant={todayOnly || project !== "" ? "noResults" : "empty"}
          title={t("field.inspection.empty")}
          hint={t("field.inspection.emptyHint")}
        />
      ) : (
        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 12 }}>
          {rows.map((row) => (
            <li key={row.id}>
              <Link
                href={`/field/inspections/${row.id}`}
                className="bhfl-touch"
                style={{
                  ...fieldCardStyle,
                  display: "grid",
                  gap: 6,
                  color: fieldColors.text,
                  textDecoration: "none",
                }}
              >
                <span style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                  <strong className="bhfl-clamp-2" style={{ fontSize: 16 }}>
                    {row.title}
                  </strong>
                  <FieldStatusBadge code={row.status} namespace="field.inspection.status" />
                </span>
                <span style={{ fontSize: 13, color: fieldColors.textMuted }}>
                  {t(`field.inspection.type.${row.inspection_type}`)}
                </span>
                <span style={{ fontSize: 13, color: fieldColors.textMuted }}>
                  {row.scheduled_at === null ? (
                    t("field.inspection.notScheduled")
                  ) : (
                    <time dateTime={row.scheduled_at}>
                      {formatDateTime(locale, row.scheduled_at)}
                    </time>
                  )}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

export default FieldInspectionsView;
