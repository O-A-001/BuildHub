"use client";

// `/executive/portfolio` — рӯйхати портфелҳо (Phase 10.2).
//
// Хониш `executive.view_portfolio`, навиштан `executive.manage_portfolio` —
// ду коди ҶУДО. Тугмаи сохтан бе коди дуюм умуман render НАМЕШАВАД: гейти
// UI қарори ниҳоӣ нест, вале корбар набояд ба тугмаи корнакарда занад.

import { useState } from "react";
import Link from "next/link";
import { useAuth } from "@buildhub/auth";
import { PORTFOLIO_STATUSES, type ExecutivePortfolio } from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  EXECUTIVE_PERMISSIONS,
  ExecutivePageHeader,
  ExecutiveSectionState,
  ExecutiveStatusBadge,
  ExecutiveTable,
  countText,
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

const PORTFOLIO_STATUS_TONES: Readonly<Record<string, "success" | "warning" | "info" | "muted">> = {
  active: "success",
  paused: "warning",
  completed: "info",
  archived: "muted",
};

export function ExecutivePortfolioListView() {
  const { t, locale } = useLocale();
  const { client, hasPermission } = useAuth();
  const errors = useExecutiveError();

  const canManage = hasPermission(EXECUTIVE_PERMISSIONS.managePortfolio);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");

  const query = useExecutiveQuery(
    (signal) => withSignal(signal, () => client.executive.portfolios.list()),
    { deps: [], keepPreviousData: true }
  );

  const create = useExecutiveMutation(
    (body: { name: string; code: string }) => client.executive.portfolios.create(body),
    {
      onSuccess: () => {
        setName("");
        setCode("");
        query.reload();
      },
    }
  );

  const columns: ExecutiveColumn<ExecutivePortfolio>[] = [
    {
      key: "code",
      header: t("executive.portfolio.code"),
      render: (row) => (
        <Link href={executiveRoutes.portfolioProject(row.id)} className="bhx-focusable">
          {row.code}
        </Link>
      ),
    },
    { key: "name", header: t("executive.portfolio.name"), render: (row) => row.name },
    {
      key: "status",
      header: t("executive.portfolio.status"),
      render: (row) => (
        <ExecutiveStatusBadge
          code={row.status}
          namespace="executive.portfolioStatus"
          toneMap={PORTFOLIO_STATUS_TONES}
        />
      ),
    },
    {
      key: "project_count",
      header: t("executive.portfolio.projectCount"),
      numeric: true,
      render: (row) => countText(locale, row.project_count),
    },
  ];

  return (
    <div className="stack" style={{ gap: 20 }}>
      <ExecutivePageHeader
        title={t("executive.portfolio.title")}
        subtitle={t("executive.portfolio.subtitle")}
      />

      <ExecutiveSubnav />

      {canManage ? (
        <form
          className="stack"
          style={{ ...panelStyle, gap: 10 }}
          onSubmit={(event) => {
            event.preventDefault();
            void create.mutate({ name, code });
          }}
        >
          <h2 style={{ margin: 0 }}>{t("executive.portfolio.create")}</h2>
          <div className="bhx-grid-3">
            <label className="stack" style={{ gap: 4 }}>
              <span style={{ fontSize: 13, fontWeight: 600 }}>
                {t("executive.portfolio.name")}
              </span>
              <input
                value={name}
                required
                onChange={(event) => setName(event.target.value)}
                style={controlStyle(false)}
              />
            </label>
            <label className="stack" style={{ gap: 4 }}>
              <span style={{ fontSize: 13, fontWeight: 600 }}>
                {t("executive.portfolio.code")}
              </span>
              <input
                value={code}
                required
                pattern="[A-Za-z0-9_-]{1,32}"
                onChange={(event) => setCode(event.target.value)}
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
            {`${t("executive.portfolio.status")}: ${PORTFOLIO_STATUSES.map((status) =>
              t(`executive.portfolioStatus.${status}`)
            ).join(", ")}`}
          </p>
        </form>
      ) : null}

      <ExecutiveSectionState
        loading={query.loading}
        error={query.error}
        errorMessage={errors.message(query.error)}
        requestId={errors.requestId(query.error)}
        requiredPermission={errors.requiredPermission(query.error)}
        forbidden={errors.isForbidden(query.error)}
        onRetry={query.reload}
        empty={query.data !== null && query.data.results.length === 0}
        emptyTitle={t("executive.portfolio.empty")}
        emptyHint={t("executive.portfolio.emptyHint")}
      >
        <ExecutiveTable
          caption={t("executive.portfolio.title")}
          columns={columns}
          rows={query.data?.results ?? []}
          rowKey={(row) => row.id}
          loading={query.loading}
        />
      </ExecutiveSectionState>
    </div>
  );
}
