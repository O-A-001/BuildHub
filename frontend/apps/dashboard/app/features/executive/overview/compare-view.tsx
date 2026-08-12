"use client";

// `/executive/projects/compare?ids=a,b,c` — ҷадвали муқоиса (§22).
//
// *** ID-ҳо ДАР URL ***
// Ҳамон сатр аз саҳифаи рӯйхат меояд ва ҳамон сатрро роҳбар ба ҳамкораш
// мефиристад. Ҳолати дохилӣ инро номумкин мекард.
//
// *** ҲУДУД ДАР СЕРВЕР САНҶИДА МЕШАВАД ***
// Backend камтар аз 2 ва бештар аз 10 лоиҳаро бо 422 рад мекунад. UI ҳамон
// ҳудудро ошкоро мегӯяд ва дархости бемаъно НАМЕФИРИСТАД — вале қоида дар
// СЕРВЕР мемонад: ду ҳисобкунак ду ҳақиқат месохт.

import { useMemo } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useAuth } from "@buildhub/auth";
import {
  EXECUTIVE_COMPARE_MAX,
  EXECUTIVE_COMPARE_MIN,
  type ExecutiveCompareResponse,
  type ExecutiveCompareRow,
} from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  EXECUTIVE_NAMESPACES,
  ExecutiveEmptyState,
  ExecutivePageHeader,
  ExecutiveSectionState,
  ExecutiveStatusBadge,
  ExecutiveTable,
  HEALTH_TONES,
  type ExecutiveColumn,
  useExecutiveError,
  useExecutiveQuery,
} from "../shared";
import { ExecutiveSubnav } from "./chrome";
import { useExecutiveFilters } from "./filters";
import { fieldLabel, fieldText } from "./format";
import { executiveRoutes } from "./routes";
import { withSignal } from "./overview-view";

/** `?ids=a,b,c` -> массиви тоза (бе такрор ва бе қимати холӣ). */
export function parseCompareIds(raw: string | null): string[] {
  if (raw === null) return [];
  return [
    ...new Set(
      raw
        .split(",")
        .map((piece) => piece.trim())
        .filter((piece) => piece.length > 0)
    ),
  ];
}

export function ExecutiveCompareView() {
  const { t, locale } = useLocale();
  const { client } = useAuth();
  const errors = useExecutiveError();
  const { params, key } = useExecutiveFilters();

  const search = useSearchParams();
  const ids = useMemo(() => parseCompareIds(search.get("ids")), [search]);
  const idsKey = ids.join(",");

  const tooFew = ids.length < EXECUTIVE_COMPARE_MIN;
  const tooMany = ids.length > EXECUTIVE_COMPARE_MAX;
  const enabled = !tooFew && !tooMany;

  const query = useExecutiveQuery<ExecutiveCompareResponse>(
    (signal) => withSignal(signal, () => client.executive.projects.compare(ids, params)),
    { enabled, deps: [idsKey, key] }
  );

  const columns = useMemo<ExecutiveColumn<ExecutiveCompareRow>[]>(() => {
    const base: ExecutiveColumn<ExecutiveCompareRow>[] = [
      {
        key: "project",
        header: t("executive.compare.project"),
        render: (row) => (
          <Link href={executiveRoutes.project(row.project_id)} className="bhx-focusable">
            {`${row.project_code} — ${row.project_name}`}
          </Link>
        ),
      },
      {
        key: "health",
        header: t("executive.compare.health"),
        render: (row) => (
          <ExecutiveStatusBadge
            code={row.health}
            namespace={EXECUTIVE_NAMESPACES.healthStatus}
            toneMap={HEALTH_TONES}
          />
        ),
      },
    ];

    // Сутунҳо аз ҶАВОБ меоянд (`columns`), на аз рӯйхати собит: маҳз онҳо
    // маскаи иҷозатро гузаштаанд.
    for (const field of query.data?.columns ?? []) {
      base.push({
        key: field,
        header: fieldLabel(t, field),
        numeric: true,
        hideOnMobile: true,
        render: (row) => {
          const currency = row.values["currency"];
          return fieldText(
            { locale, t, currency: typeof currency === "string" ? currency : "" },
            field,
            row.values[field]
          );
        },
      });
    }
    return base;
  }, [locale, query.data, t]);

  return (
    <div className="stack" style={{ gap: 20 }}>
      <ExecutivePageHeader
        title={t("executive.compare.title")}
        subtitle={t("executive.compare.subtitle")}
        backHref={executiveRoutes.projects}
        backLabel={t("executive.project.backToList")}
        meta={<span>{t("executive.compare.hint")}</span>}
      />

      <ExecutiveSubnav />

      {tooFew ? (
        <ExecutiveEmptyState
          variant="noResults"
          title={t("executive.compare.tooFew")}
          hint={t("executive.compare.emptyHint")}
          action={
            <Link href={executiveRoutes.projects} className="bhx-focusable">
              {t("executive.compare.selectProjects")}
            </Link>
          }
        />
      ) : tooMany ? (
        <ExecutiveEmptyState
          variant="noResults"
          title={t("executive.compare.tooMany")}
          hint={t("executive.compare.emptyHint")}
          action={
            <Link href={executiveRoutes.projects} className="bhx-focusable">
              {t("executive.compare.selectProjects")}
            </Link>
          }
        />
      ) : (
        <ExecutiveSectionState
          loading={query.loading}
          error={query.error}
          errorMessage={errors.message(query.error)}
          requestId={errors.requestId(query.error)}
          requiredPermission={errors.requiredPermission(query.error)}
          forbidden={errors.isForbidden(query.error)}
          onRetry={query.reload}
          empty={query.data !== null && query.data.projects.length === 0}
        >
          <ExecutiveTable
            caption={t("executive.compare.title")}
            columns={columns}
            rows={query.data?.projects ?? []}
            rowKey={(row) => row.project_id}
            loading={query.loading}
          />
        </ExecutiveSectionState>
      )}
    </div>
  );
}
