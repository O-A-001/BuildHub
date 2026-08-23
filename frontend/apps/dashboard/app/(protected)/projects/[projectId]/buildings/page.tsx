"use client";

// Биноҳои лоиҳа: рӯйхат бо саҳифабандӣ + сохтани бинои нав.

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useAuth } from "@buildhub/auth";
import { formatDecimal } from "@buildhub/i18n";
import { BUILDING_STATUSES, type ApiErrorDetailField, type Building, type BuildingWriteBody } from "@buildhub/types";
import { Button, IconAdd, IconClose, IconFilter, IconSearch, bhColors, bhRadius } from "@buildhub/ui";
import Pagination from "../../../../components/Pagination";
import { useT } from "../../../../components/i18nExtra";
import { pageFromQuery, useQueryState } from "../../../../components/useQueryState";
import { apiMessage, fieldErrors, isNotFound } from "../../_shared/errors";
import { ErrorBox, Loading, PageHeader, TableEmpty } from "../../_shared/state";
import { StatusBadge } from "../../_shared/status";
import { BuildingForm } from "../../_shared/BuildingForm";

const DEFAULTS = {
  q: "",
  status: "",
  archived: "",
  page: "1",
  page_size: "25",
} as const;

export default function ProjectBuildingsPage() {
  return (
    <Suspense fallback={<Loading />}>
      <ProjectBuildingsList />
    </Suspense>
  );
}

function ProjectBuildingsList() {
  const params = useParams<{ projectId: string }>();
  const projectId = params.projectId;
  const { client, hasPermission } = useAuth();
  const { t, locale } = useT();
  const { values, setValues } = useQueryState(DEFAULTS);

  const [rows, setRows] = useState<Building[]>([]);
  const [count, setCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [details, setDetails] = useState<ApiErrorDetailField[]>([]);
  const [search, setSearch] = useState(values.q);
  const [creating, setCreating] = useState(false);

  const canView = hasPermission("building.view");
  const canCreate = hasPermission("building.create");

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
      const result = await client.buildings({
        project: projectId,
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
  }, [
    canView,
    client,
    locale,
    page,
    pageSize,
    projectId,
    setValues,
    values.archived,
    values.q,
    values.status,
  ]);

  useEffect(() => {
    void load();
  }, [load]);

  const create = async (body: BuildingWriteBody) => {
    setBusy(true);
    setError(null);
    setDetails([]);
    try {
      await client.createBuilding(body);
      setCreating(false);
      await load();
    } catch (err) {
      setError(apiMessage(locale, err));
      setDetails(fieldErrors(err));
    } finally {
      setBusy(false);
    }
  };

  if (!canView) {
    return (
      <div className="stack">
        <PageHeader title={t("nav.buildings")} />
        <ErrorBox message={t("error.permission_denied")} />
      </div>
    );
  }

  const filtered = values.q !== "" || values.status !== "" || values.archived !== "";

  return (
    <div className="stack">
      <PageHeader
        title={t("nav.buildings")}
        breadcrumbs={[
          { href: "/projects", label: t("nav.projects") },
          { href: `/projects/${projectId}`, label: t("common.details") },
        ]}
      >
        {canCreate && (
          <Button
            variant={creating ? "secondary" : "primary"}
            icon={creating ? <IconClose size={16} /> : <IconAdd size={16} />}
            onClick={() => setCreating((current) => !current)}
          >
            {creating ? t("common.cancel") : t("dialog.createBuildingTitle")}
          </Button>
        )}
      </PageHeader>

      <ErrorBox message={error} details={details} onRetry={() => void load()} />

      {canCreate && creating && (
        <BuildingForm
          project={projectId}
          busy={busy}
          submitLabel={t("common.create")}
          onSubmit={(body) => void create(body)}
          onCancel={() => setCreating(false)}
        />
      )}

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
            style={{ width: "auto", minWidth: 180 }}
          >
            <option value="">{t("common.all")}</option>
            {BUILDING_STATUSES.map((status) => (
              <option key={status} value={status}>
                {t(`buildingStatus.${status}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="row" style={{ gap: 8, minHeight: 36, fontSize: 13 }}>
          <input
            type="checkbox"
            checked={values.archived === "1"}
            onChange={(event) => setValues({ archived: event.target.checked ? "1" : "", page: "1" })}
          />
          <span>{t("filter.includeArchived")}</span>
        </label>
        <button type="submit" className="bh-btn" data-variant="secondary">
          <IconFilter size={16} />
          {t("common.apply")}
        </button>
      </form>

      {loading ? (
        <Loading rows={4} />
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>{t("field.name")}</th>
                <th>{t("field.code")}</th>
                <th>{t("field.buildingNumber")}</th>
                <th>{t("field.constructionType")}</th>
                <th style={{ textAlign: "right" }}>{t("field.floorsAboveGround")}</th>
                <th>{t("field.status")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((building) => (
                <tr key={building.id}>
                  <td style={{ fontWeight: 500 }}>
                    <Link href={`/buildings/${building.id}`}>{building.name}</Link>
                  </td>
                  <td>
                    <code>{building.code}</code>
                  </td>
                  <td>{building.building_number || "—"}</td>
                  <td>
                    {building.construction_type
                      ? t(`constructionType.${building.construction_type}`)
                      : "—"}
                  </td>
                  <td style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>
                    {formatDecimal(locale, String(building.floors_above_ground), 0)}
                  </td>
                  <td>
                    <StatusBadge kind="building" status={building.status} />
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
