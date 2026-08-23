"use client";

// `/executive/targets` — ҳадафҳои KPI (Phase 10 W0).
//
// *** ХОНИШ `executive.view`, НАВИШТАН `executive.manage_targets` ***
// Ҳадаф дар ҳар корти мизи корӣ намоён аст, бинобар ин рӯйхати он ба ҳар
// соҳиби `executive.view` кушода мемонад. Тугмаҳои сохтан ва ҳазф бе коди
// дуюм умуман render намешаванд.
//
// *** РЕЕСТР МАНБАИ ЯГОНАИ KPI АСТ ***
// Коди KPI аз `GET /executive/kpis/` меояд, на аз сатри дастнавис: рӯйхати
// маҳаллӣ фавран аз реестри код қафо мемонд ва корбар ҳадафи «KPI-и
// вуҷуднадошта» месохт (404).

import { useMemo, useState } from "react";
import { useAuth } from "@buildhub/auth";
import type { ExecutiveKPIDefinition, ExecutiveKPITarget } from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  EXECUTIVE_PERMISSIONS,
  ExecutivePageHeader,
  ExecutiveSectionState,
  ExecutiveTable,
  controlStyle,
  panelStyle,
  type ExecutiveColumn,
  useExecutiveError,
  useExecutiveMutation,
  useExecutiveQuery,
} from "../shared";
import { ExecutiveSubnav } from "./chrome";
import { executiveRoutes } from "./routes";
import { withSignal } from "./overview-view";

export function ExecutiveTargetsView() {
  const { t } = useLocale();
  const { client, hasPermission } = useAuth();
  const errors = useExecutiveError();

  const canManage = hasPermission(EXECUTIVE_PERMISSIONS.manageTargets);
  const [kpiCode, setKpiCode] = useState("");
  const [targetValue, setTargetValue] = useState("");
  const [effectiveFrom, setEffectiveFrom] = useState("");

  const registry = useExecutiveQuery<ExecutiveKPIDefinition[]>(
    (signal) => withSignal(signal, () => client.executive.kpis.registry()),
    { deps: [], keepPreviousData: true }
  );

  const targets = useExecutiveQuery(
    (signal) => withSignal(signal, () => client.executive.targets.list()),
    { deps: [], keepPreviousData: true }
  );

  const create = useExecutiveMutation(
    (body: { kpi_code: string; target_value: string; effective_from: string }) =>
      client.executive.targets.create(body),
    {
      onSuccess: () => {
        setKpiCode("");
        setTargetValue("");
        targets.reload();
      },
    }
  );

  const remove = useExecutiveMutation(
    (row: ExecutiveKPITarget) => client.executive.targets.remove(row.id, row.row_version),
    { onSuccess: () => targets.reload() }
  );

  /** Танҳо KPI-е, ки ҳадаф ҚАБУЛ мекунад (`informational` рад мешавад — 422). */
  const options = useMemo(
    () => (registry.data ?? []).filter((definition) => definition.accepts_target),
    [registry.data]
  );

  const nameOf = useMemo(() => {
    const map = new Map<string, string>();
    for (const definition of registry.data ?? []) map.set(definition.code, definition.name_key);
    return map;
  }, [registry.data]);

  const columns: ExecutiveColumn<ExecutiveKPITarget>[] = [
    {
      key: "kpi",
      header: t("executive.targets.field.metric"),
      render: (row) => {
        const key = nameOf.get(row.kpi_code);
        return key === undefined ? row.kpi_code : t(key);
      },
    },
    {
      key: "scope",
      header: t("executive.targets.field.project"),
      render: (row) => row.project ?? t("executive.targets.companyWide"),
    },
    {
      key: "target_value",
      header: t("executive.targets.field.targetValue"),
      numeric: true,
      render: (row) => row.target_value ?? "—",
    },
    {
      key: "effective_from",
      header: t("executive.targets.field.effectiveFrom"),
      hideOnMobile: true,
      render: (row) => row.effective_from,
    },
    {
      key: "actions",
      header: t("executive.targets.delete"),
      render: (row) =>
        canManage ? (
          <button
            type="button"
            className="bhx-focusable"
            disabled={remove.loading}
            onClick={() => void remove.mutate(row)}
          >
            {t("executive.targets.delete")}
          </button>
        ) : null,
    },
  ];

  return (
    <div className="stack" style={{ gap: 20 }}>
      <ExecutivePageHeader
        title={t("executive.targets.title")}
        subtitle={t("executive.targets.subtitle")}
        breadcrumbs={[
          { label: t("executive.common.moduleName"), href: executiveRoutes.overview },
          { label: t("executive.targets.title") },
        ]}
      />

      <ExecutiveSubnav />

      {canManage ? (
        <form
          className="stack"
          style={{ ...panelStyle, gap: 10 }}
          onSubmit={(event) => {
            event.preventDefault();
            void create.mutate({
              kpi_code: kpiCode,
              target_value: targetValue,
              effective_from: effectiveFrom,
            });
          }}
        >
          <h2 style={{ margin: 0 }}>{t("executive.targets.create")}</h2>
          <div className="bhx-grid-3">
            <label className="stack" style={{ gap: 4 }}>
              <span style={{ fontSize: 13, fontWeight: 600 }}>
                {t("executive.targets.field.kpiCode")}
              </span>
              <select
                required
                value={kpiCode}
                onChange={(event) => setKpiCode(event.target.value)}
                style={controlStyle(false)}
              >
                <option value="">{t("executive.targets.field.metric")}</option>
                {options.map((definition) => (
                  <option key={definition.code} value={definition.code}>
                    {t(definition.name_key)}
                  </option>
                ))}
              </select>
            </label>
            <label className="stack" style={{ gap: 4 }}>
              <span style={{ fontSize: 13, fontWeight: 600 }}>
                {t("executive.targets.field.targetValue")}
              </span>
              {/* `inputMode="decimal"` — қимат САТР мемонад ва ба `number`
                  табдил намеёбад: `parseFloat` дақиқии Decimal-ро мешиканад. */}
              <input
                required
                inputMode="decimal"
                value={targetValue}
                onChange={(event) => setTargetValue(event.target.value)}
                style={controlStyle(false)}
              />
            </label>
            <label className="stack" style={{ gap: 4 }}>
              <span style={{ fontSize: 13, fontWeight: 600 }}>
                {t("executive.targets.field.effectiveFrom")}
              </span>
              <input
                required
                type="date"
                value={effectiveFrom}
                onChange={(event) => setEffectiveFrom(event.target.value)}
                style={controlStyle(false)}
              />
            </label>
          </div>
          <div className="row" style={{ gap: 8 }}>
            <button type="submit" className="bh-btn" data-variant="primary" disabled={create.loading}>
              {t("executive.common.action.save")}
            </button>
            {create.error === null ? null : (
              <span role="alert" style={{ fontSize: 13 }}>
                {errors.message(create.error)}
              </span>
            )}
          </div>
          <p className="muted" style={{ margin: 0, fontSize: 12 }}>
            {t("executive.targets.informationalHint")}
          </p>
        </form>
      ) : null}

      <ExecutiveSectionState
        loading={targets.loading}
        error={targets.error}
        errorMessage={errors.message(targets.error)}
        requestId={errors.requestId(targets.error)}
        requiredPermission={errors.requiredPermission(targets.error)}
        forbidden={errors.isForbidden(targets.error)}
        onRetry={targets.reload}
        empty={targets.data !== null && targets.data.results.length === 0}
        emptyTitle={t("executive.targets.empty")}
      >
        <ExecutiveTable
          caption={t("executive.targets.title")}
          columns={columns}
          rows={targets.data?.results ?? []}
          rowKey={(row) => row.id}
          loading={targets.loading}
        />
      </ExecutiveSectionState>
    </div>
  );
}
