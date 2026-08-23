"use client";

// `/executive/settings` — танзимоти ШАХСӢ + намудҳои нигоҳдошташуда.
//
// *** ҲАРДУ ЗАХИРА БА ХУДИ КОРБАР ТААЛЛУҚ ДОРАНД ***
// `preferences/` `pk` надорад: он ҳамеша сатри дархосткунанда аст ва бо
// `PUT` навишта мешавад (`PATCH` дар backend вуҷуд надорад — 405).
// `saved-views/` соҳибӣ дорад: намуди умумии каси дигар ХОНДА мешавад, вале
// таҳрир нашуда 404 медиҳад — аз ин рӯ тугмаи ҳазф танҳо барои `is_owner`.

import { useEffect, useState } from "react";
import { useAuth } from "@buildhub/auth";
import {
  EXECUTIVE_DATE_RANGES,
  SAVED_VIEW_SCOPES,
  type ExecutivePreference,
  type ExecutiveSavedView,
} from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  ExecutivePageHeader,
  ExecutiveSectionState,
  ExecutiveStatusBadge,
  ExecutiveTable,
  controlStyle,
  panelStyle,
  type ExecutiveColumn,
  useExecutiveError,
  useExecutiveMutation,
  useExecutiveQuery,
} from "../shared";
import { ExecutiveSubnav } from "./chrome";
import { withSignal } from "./overview-view";

export function ExecutiveSettingsView() {
  const { t } = useLocale();
  const { client } = useAuth();
  const errors = useExecutiveError();

  const preferences = useExecutiveQuery<ExecutivePreference>(
    (signal) => withSignal(signal, () => client.executive.preferences.retrieve()),
    { deps: [] }
  );

  const savedViews = useExecutiveQuery(
    (signal) => withSignal(signal, () => client.executive.savedViews.list()),
    { deps: [], keepPreviousData: true }
  );

  const [dateRange, setDateRange] = useState<string>("");
  const [compact, setCompact] = useState(false);

  // Ҳолати форма аз ҶАВОБ пур мешавад, на аз пешфарзи маҳаллӣ: вагарна
  // «нигоҳ доштан»-и бе тағйир танзимоти воқеиро бознавис мекард.
  useEffect(() => {
    if (preferences.data === null) return;
    setDateRange(preferences.data.date_range_code);
    setCompact(preferences.data.compact);
  }, [preferences.data]);

  const save = useExecutiveMutation(
    () =>
      client.executive.preferences.update({
        date_range_code: dateRange as ExecutivePreference["date_range_code"],
        compact,
      }),
    { onSuccess: (data) => preferences.setData(data) }
  );

  const removeView = useExecutiveMutation(
    (row: ExecutiveSavedView) => client.executive.savedViews.remove(row.id, row.row_version),
    { onSuccess: () => savedViews.reload() }
  );

  const columns: ExecutiveColumn<ExecutiveSavedView>[] = [
    { key: "name", header: t("executive.savedView.name"), render: (row) => row.name },
    { key: "slug", header: t("executive.savedView.slug"), render: (row) => row.slug },
    {
      key: "scope",
      header: t("executive.savedView.scope"),
      render: (row) => (
        <ExecutiveStatusBadge code={row.scope} namespace="executive.savedViewScope" />
      ),
    },
    {
      key: "owner",
      header: t("executive.savedView.owner"),
      hideOnMobile: true,
      render: (row) =>
        row.is_owner ? t("executive.savedView.owner") : t("executive.savedView.shared"),
    },
    {
      key: "actions",
      header: t("executive.savedView.delete"),
      render: (row) =>
        row.is_owner ? (
          <button
            type="button"
            className="bhx-focusable"
            disabled={removeView.loading}
            onClick={() => void removeView.mutate(row)}
          >
            {t("executive.savedView.delete")}
          </button>
        ) : null,
    },
  ];

  return (
    <div className="stack" style={{ gap: 20 }}>
      <ExecutivePageHeader
        title={t("executive.settings.title")}
        subtitle={t("executive.settings.subtitle")}
      />

      <ExecutiveSubnav />

      <ExecutiveSectionState
        loading={preferences.loading}
        error={preferences.error}
        errorMessage={errors.message(preferences.error)}
        requestId={errors.requestId(preferences.error)}
        requiredPermission={errors.requiredPermission(preferences.error)}
        forbidden={errors.isForbidden(preferences.error)}
        onRetry={preferences.reload}
      >
        <form
          className="stack"
          style={{ ...panelStyle, gap: 12 }}
          onSubmit={(event) => {
            event.preventDefault();
            void save.mutate();
          }}
        >
          <label className="stack" style={{ gap: 4, maxWidth: 320 }}>
            <span style={{ fontSize: 13, fontWeight: 600 }}>
              {t("executive.settings.dateRange")}
            </span>
            <select
              value={dateRange}
              onChange={(event) => setDateRange(event.target.value)}
              style={controlStyle(false)}
            >
              {EXECUTIVE_DATE_RANGES.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>
          </label>

          <label style={{ display: "inline-flex", gap: 8, alignItems: "center" }}>
            <input
              type="checkbox"
              checked={compact}
              onChange={(event) => setCompact(event.target.checked)}
            />
            <span>{t("executive.settings.compact")}</span>
          </label>

          <div className="row" style={{ gap: 8 }}>
            <button type="submit" className="bh-btn" data-variant="primary" disabled={save.loading}>
              {t("executive.common.action.save")}
            </button>
            {save.error === null ? null : (
              <span role="alert" style={{ fontSize: 13 }}>
                {errors.message(save.error)}
              </span>
            )}
          </div>
          <p className="muted" style={{ margin: 0, fontSize: 12 }}>
            {`${t("executive.savedView.scope")}: ${SAVED_VIEW_SCOPES.map((scope) =>
              t(`executive.savedViewScope.${scope}`)
            ).join(", ")}`}
          </p>
        </form>
      </ExecutiveSectionState>

      <section className="stack" style={{ gap: 10 }}>
        <div className="stack" style={{ gap: 2 }}>
          <h2 style={{ margin: 0 }}>{t("executive.settings.savedViewsTitle")}</h2>
          <p className="muted" style={{ margin: 0, fontSize: 12 }}>
            {t("executive.settings.savedViewsHint")}
          </p>
        </div>

        <ExecutiveSectionState
          loading={savedViews.loading}
          error={savedViews.error}
          errorMessage={errors.message(savedViews.error)}
          requestId={errors.requestId(savedViews.error)}
          requiredPermission={errors.requiredPermission(savedViews.error)}
          forbidden={errors.isForbidden(savedViews.error)}
          onRetry={savedViews.reload}
          empty={savedViews.data !== null && savedViews.data.results.length === 0}
          emptyTitle={t("executive.savedView.empty")}
        >
          <ExecutiveTable
            caption={t("executive.settings.savedViewsTitle")}
            columns={columns}
            rows={savedViews.data?.results ?? []}
            rowKey={(row) => row.id}
            loading={savedViews.loading}
          />
        </ExecutiveSectionState>
      </section>
    </div>
  );
}
