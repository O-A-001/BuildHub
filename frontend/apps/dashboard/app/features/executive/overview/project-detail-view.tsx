"use client";

// `/executive/projects/{id}` — тафсилоти як лоиҳа (§129, §130).
//
// *** ТАНҲО БАХШҲОЕ, КИ ДАР ҶАВОБ ҲАСТАНД ***
// `services_dashboard._sections` бахши холӣ ё манъшударо УМУМАН намегузорад.
// UI аз рӯи `Object.entries(sections)` мегардад — рӯйхати собити бахшҳо
// сохтани «блоки холии Молия» -ро барои корбари бе `view_financial` маънӣ
// мекард ва ин худаш ништи маълумот аст.

import { useMemo } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useAuth } from "@buildhub/auth";
import type {
  ExecutiveKPIValueList,
  ExecutiveProjectDetail,
  ExecutiveSectionCode,
} from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  ExecutiveErrorState,
  ExecutivePageHeader,
  ExecutiveSectionState,
  ExecutiveTable,
  panelStyle,
  type ExecutiveColumn,
  useExecutiveError,
  useExecutiveQuery,
} from "../shared";
import { ActionRequiredPanel } from "./action-required";
import { ExecutiveSubnav } from "./chrome";
import { useExecutiveFilters } from "./filters";
import { fieldLabel, fieldText, has, kpiValueText } from "./format";
import { HealthPanel } from "./health";
import { executiveRoutes } from "./routes";
import { withSignal } from "./overview-view";

interface SectionRow {
  field: string;
  value: unknown;
}

export function ExecutiveProjectDetailView() {
  const { t, locale } = useLocale();
  const { client } = useAuth();
  const errors = useExecutiveError();
  const { params, key } = useExecutiveFilters();

  const routeParams = useParams();
  const raw = routeParams.projectId;
  const projectId = Array.isArray(raw) ? (raw[0] ?? "") : (raw ?? "");

  const detail = useExecutiveQuery<ExecutiveProjectDetail>(
    (signal) => withSignal(signal, () => client.executive.projects.detail(projectId, params)),
    { enabled: projectId !== "", deps: [projectId, key] }
  );

  const kpis = useExecutiveQuery<ExecutiveKPIValueList>(
    (signal) => withSignal(signal, () => client.executive.kpis.projectValues(projectId, params)),
    { enabled: projectId !== "", deps: [projectId, key], keepPreviousData: true }
  );

  const currency = useMemo(() => {
    const finance = detail.data?.sections.finance;
    const value = finance === undefined ? undefined : finance["currency"];
    return typeof value === "string" ? value : "";
  }, [detail.data]);

  // 404-и лоиҳаи берун аз scope ПАЁМИ ФАҲМО мегирад, на «хатои техникӣ».
  if (errors.isNotFound(detail.error)) {
    return (
      <div className="stack" style={{ gap: 16 }}>
        <ExecutivePageHeader
          title={t("executive.project.detailTitle")}
          backHref={executiveRoutes.projects}
          backLabel={t("executive.project.backToList")}
        />
        <ExecutiveErrorState
          variant="notFound"
          title={t("executive.project.notFound")}
          message={t("executive.project.notFoundHint")}
          requestId={errors.requestId(detail.error)}
        />
      </div>
    );
  }

  const sectionColumns: ExecutiveColumn<SectionRow>[] = [
    {
      key: "field",
      header: t("executive.health.metric"),
      render: (row) => fieldLabel(t, row.field),
    },
    {
      key: "value",
      header: t("executive.targets.field.actualValue"),
      numeric: true,
      render: (row) => fieldText({ locale, t, currency }, row.field, row.value),
    },
  ];

  return (
    <div className="stack" style={{ gap: 20 }}>
      <ExecutivePageHeader
        title={
          detail.data === null
            ? t("executive.project.detailTitle")
            : `${detail.data.project.code} — ${detail.data.project.name}`
        }
        subtitle={detail.data?.project.status}
        backHref={executiveRoutes.projects}
        backLabel={t("executive.project.backToList")}
        breadcrumbs={[
          { label: t("executive.common.moduleName"), href: executiveRoutes.overview },
          { label: t("executive.project.listTitle"), href: executiveRoutes.projects },
          { label: detail.data?.project.code ?? t("executive.project.detailTitle") },
        ]}
      />

      <ExecutiveSubnav />

      <ExecutiveSectionState
        loading={detail.loading}
        error={detail.error}
        errorMessage={errors.message(detail.error)}
        requestId={errors.requestId(detail.error)}
        requiredPermission={errors.requiredPermission(detail.error)}
        forbidden={errors.isForbidden(detail.error)}
        onRetry={detail.reload}
      >
        {detail.data === null ? null : (
          <div className="stack" style={{ gap: 20 }}>
            {/* §29 — саломатӣ бо ченакҳо, ҷазо ва САБАБ. */}
            <HealthPanel health={detail.data.health} title={t("executive.health.title")} />

            <section className="stack" style={{ gap: 10 }}>
              <h2 style={{ margin: 0, fontSize: 16 }}>{t("executive.project.actionRequired")}</h2>
              <ActionRequiredPanel items={detail.data.action_required} />
            </section>

            <section className="stack" style={{ gap: 12 }}>
              <h2 style={{ margin: 0, fontSize: 16 }}>{t("executive.project.sections")}</h2>
              {Object.keys(detail.data.sections).length === 0 ? (
                <p className="muted" style={{ margin: 0 }}>
                  {t("executive.project.noSections")}
                </p>
              ) : (
                Object.entries(detail.data.sections).map(([name, block]) => (
                  <div
                    key={name}
                    data-testid={`executive-section-${name}`}
                    className="stack"
                    style={{ ...panelStyle, gap: 10 }}
                  >
                    <h3 style={{ margin: 0, fontSize: 14 }}>
                      {t(`executive.section.${name as ExecutiveSectionCode}`)}
                    </h3>
                    <ExecutiveTable
                      caption={t(`executive.section.${name as ExecutiveSectionCode}`)}
                      columns={sectionColumns}
                      rows={Object.entries(block ?? {}).map(([field, value]) => ({
                        field,
                        value,
                      }))}
                      rowKey={(row) => row.field}
                    />
                  </div>
                ))
              )}
            </section>
          </div>
        )}
      </ExecutiveSectionState>

      {/* --- KPI-и лоиҳа (10.4) --- */}
      <section className="stack" style={{ gap: 10 }}>
        <h2 style={{ margin: 0, fontSize: 16 }}>{t("executive.project.kpisTitle")}</h2>
        <ExecutiveSectionState
          loading={kpis.loading}
          error={kpis.error}
          errorMessage={errors.message(kpis.error)}
          requestId={errors.requestId(kpis.error)}
          requiredPermission={errors.requiredPermission(kpis.error)}
          forbidden={errors.isForbidden(kpis.error)}
          onRetry={kpis.reload}
          empty={kpis.data !== null && kpis.data.kpis.length === 0}
        >
          <ExecutiveTable
            caption={t("executive.project.kpisTitle")}
            columns={[
              {
                key: "name",
                header: t("executive.targets.field.metric"),
                render: (row) => t(row.name_key),
              },
              {
                key: "domain",
                header: t("executive.common.field.status"),
                hideOnMobile: true,
                render: (row) => t(`executive.kpi.domain.${row.domain}`),
              },
              {
                key: "value",
                header: t("executive.targets.field.actualValue"),
                numeric: true,
                render: (row) => kpiValueText(locale, row),
              },
              {
                key: "target",
                header: t("executive.targets.field.targetValue"),
                numeric: true,
                hideOnMobile: true,
                render: (row) =>
                  row.target === null
                    ? t("executive.targetStatus.no_target")
                    : (row.target.target_value ?? t("executive.targetStatus.no_target")),
              },
            ]}
            rows={kpis.data?.kpis ?? []}
            rowKey={(row) => row.code}
            loading={kpis.loading}
          />
        </ExecutiveSectionState>
      </section>

      {has(detail.data?.sections.finance, "currency") ? (
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {`${t("executive.common.field.currency")}: ${currency}`}
        </p>
      ) : null}

      <Link href={executiveRoutes.projects} className="bhx-focusable">
        {t("executive.project.backToList")}
      </Link>
    </div>
  );
}
