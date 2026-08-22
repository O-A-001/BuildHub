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

  return (
    <div className="stack">
      <PageHeader title={t("nav.projects")}>
        {canCreate && <Link href="/projects/new">{t("dialog.createProjectTitle")}</Link>}
      </PageHeader>

      <form
        className="row"
        onSubmit={(event) => {
          event.preventDefault();
          setValues({ q: search, page: "1" });
        }}
      >
        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={t("common.search")}
          aria-label={t("common.search")}
          style={{ maxWidth: 240 }}
        />
        <label className="row" style={{ gap: 6 }}>
          <span className="muted">{t("field.status")}</span>
          <select
            value={values.status}
            onChange={(event) => setValues({ status: event.target.value, page: "1" })}
            style={{ maxWidth: 200 }}
          >
            <option value="">{t("common.all")}</option>
            {PROJECT_STATUSES.map((status) => (
              <option key={status} value={status}>
                {t(`projectStatus.${status}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="row" style={{ gap: 6 }}>
          <input
            type="checkbox"
            checked={values.archived === "1"}
            onChange={(event) =>
              setValues({ archived: event.target.checked ? "1" : "", page: "1" })
            }
            style={{ width: "auto" }}
          />
          <span className="muted">{t("filter.includeArchived")}</span>
        </label>
        <button type="submit">{t("common.apply")}</button>
        <button type="button" onClick={() => setValues({ q: "", status: "", archived: "", page: "1" })}>
          {t("common.reset")}
        </button>
      </form>

      <ErrorBox message={error} onRetry={() => void load()} />

      {loading ? (
        <Loading />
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
                <th>{t("count.buildings")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((project) => (
                <tr key={project.id}>
                  <td>
                    <Link href={`/projects/${project.id}`}>{project.name}</Link>
                  </td>
                  <td>{project.code}</td>
                  <td>{t(`projectType.${project.project_type}`)}</td>
                  <td>{project.city || "—"}</td>
                  <td>
                    <StatusBadge kind="project" status={project.status} />
                  </td>
                  <td>{formatDecimal(locale, String(project.buildings_count), 0)}</td>
                </tr>
              ))}
              {rows.length === 0 && <TableEmpty colSpan={6} />}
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
