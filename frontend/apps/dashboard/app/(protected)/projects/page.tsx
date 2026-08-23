"use client";

// Рӯйхати лоиҳаҳо: ҷустуҷӯ, филтри ҳолат, саҳифабандӣ ва ҳолат дар URL.
//
// Ҳама филтрҳо дар сатри дархост нигоҳ дошта мешаванд, бинобар ин истиноди
// саҳифа ҳамон натиҷаро мекушояд ва тугмаи «бозгашт» кор мекунад.

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@buildhub/auth";
import { formatDecimal } from "@buildhub/i18n";
import { PROJECT_STATUSES, type Project } from "@buildhub/types";
import { IconAdd, IconFilter, IconSearch, bhColors, bhRadius } from "@buildhub/ui";
import Pagination from "../../components/Pagination";
import { useT } from "../../components/i18nExtra";
import { pageFromQuery, useQueryState } from "../../components/useQueryState";
import { apiMessage, isNotFound } from "./_shared/errors";
import { ErrorBox, Loading, PageHeader, TableEmpty } from "./_shared/state";
import { StatusBadge } from "./_shared/status";

const DEFAULTS = {
  q: "",
  status: "",
  archived: "",
  page: "1",
  page_size: "25",
} as const;

export default function ProjectsPage() {
  return (
    <Suspense fallback={<Loading />}>
      <ProjectsList />
    </Suspense>
  );
}

function ProjectsList() {
  const { client, hasPermission } = useAuth();
  const { t, locale } = useT();
  const { values, setValues } = useQueryState(DEFAULTS);

  const [rows, setRows] = useState<Project[]>([]);
  const [count, setCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState(values.q);

  const canView = hasPermission("project.view");
  const canCreate = hasPermission("project.create");

  const page = pageFromQuery(values.page);
  const pageSize = pageFromQuery(values.page_size, 25);

  useEffect(() => {
    setSearch(values.q);
  }, [values.q]);

  const load = useCallback(async () => {
    if (!canView) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const result = await client.projects({
        search: values.q || undefined,
        status: values.status || undefined,
        include_archived: values.archived === "1" ? "true" : undefined,
        page,
        page_size: pageSize,
      });
      setRows(result.results);
      setCount(result.count);
    } catch (err) {
      // Саҳифаи берун аз ҳудуд (масалан баъди ҳазф) — ба саҳифаи аввал.
      if (isNotFound(err) && page > 1) {
        setValues({ page: "1" });
        return;
      }
      setError(apiMessage(locale, err));
    } finally {
      setLoading(false);
    }
  }, [canView, client, locale, page, pageSize, setValues, values.archived, values.q, values.status]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!canView) {
    return (
      <div className="stack">
        <PageHeader title={t("nav.projects")} />
        <ErrorBox message={t("error.permission_denied")} />
      </div>
    );
  }

  const filtered = values.q !== "" || values.status !== "" || values.archived !== "";

  return (
    <div className="stack">
      <PageHeader title={t("nav.projects")}>
        {canCreate && (
          <Link href="/projects/new" className="bh-btn" data-variant="primary">
            <IconAdd size={16} />
            {t("dialog.createProjectTitle")}
          </Link>
        )}
      </PageHeader>

      <form
        onSubmit={(event) => {
          event.preventDefault();
          setValues({ q: search, page: "1" });
        }}
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "flex-end",
          gap: 10,
          padding: 12,
          border: `1px solid ${bhColors.border}`,
          borderRadius: bhRadius.lg,
          background: bhColors.surfaceMuted,
        }}
      >
        <div style={{ position: "relative", flex: "1 1 220px", maxWidth: 320 }}>
          <IconSearch
            size={16}
            style={{
              position: "absolute",
              left: 10,
              top: "50%",
              transform: "translateY(-50%)",
              color: bhColors.textMuted,
              pointerEvents: "none",
            }}
          />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t("common.search")}
            aria-label={t("common.search")}
            style={{ paddingLeft: 32 }}
          />
        </div>
        <label style={{ display: "grid", gap: 4, fontSize: 12, color: bhColors.textMuted }}>
          <span>{t("field.status")}</span>
          <select
            value={values.status}
            onChange={(event) => setValues({ status: event.target.value, page: "1" })}
            style={{ width: "auto", minWidth: 160 }}
          >
            <option value="">{t("common.all")}</option>
            {PROJECT_STATUSES.map((status) => (
              <option key={status} value={status}>
                {t(`projectStatus.${status}`)}
              </option>
            ))}
          </select>
        </label>
        <label
          className="row"
          style={{ gap: 8, minHeight: 36, alignSelf: "flex-end", fontSize: 13 }}
        >
          <input
            type="checkbox"
            checked={values.archived === "1"}
            onChange={(event) =>
              setValues({ archived: event.target.checked ? "1" : "", page: "1" })
            }
          />
          <span>{t("filter.includeArchived")}</span>
        </label>
        <div className="row" style={{ gap: 8 }}>
          <button type="submit" className="bh-btn" data-variant="secondary">
            <IconFilter size={16} />
            {t("common.apply")}
          </button>
          <button
            type="button"
            className="bh-btn"
            data-variant="ghost"
            onClick={() => setValues({ q: "", status: "", archived: "", page: "1" })}
          >
            {t("common.reset")}
          </button>
        </div>
      </form>

      <ErrorBox message={error} onRetry={() => void load()} />

      {loading ? (
        <Loading rows={4} />
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>{t("field.name")}</th>
                <th>{t("field.code")}</th>
                <th>{t("field.type")}</th>
                <th>{t("field.city")}</th>
                <th>{t("field.status")}</th>
                <th style={{ textAlign: "right" }}>{t("count.buildings")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((project) => (
                <tr key={project.id}>
                  <td style={{ fontWeight: 500 }}>
                    <Link href={`/projects/${project.id}`}>{project.name}</Link>
                  </td>
                  <td>
                    <code>{project.code}</code>
                  </td>
                  <td>{t(`projectType.${project.project_type}`)}</td>
                  <td>{project.city || "—"}</td>
                  <td>
                    <StatusBadge kind="project" status={project.status} />
                  </td>
                  <td style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>
                    {formatDecimal(locale, String(project.buildings_count), 0)}
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <TableEmpty colSpan={6} variant={filtered ? "noResults" : "empty"} />
              )}
            </tbody>
          </table>
        </div>
      )}

      <Pagination
        page={page}
        pageSize={pageSize}
        count={count}
        disabled={loading}
        onPageChange={(next) => setValues({ page: String(next) })}
        onPageSizeChange={(size) => setValues({ page_size: String(size), page: "1" })}
      />
    </div>
  );
}
