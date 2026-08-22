"use client";

// Воридоти воҳидҳо аз CSV/XLSX.
//
// Ҷараён: боркунӣ -> санҷиш (кор дар навбат аст, бинобар ин ПАЙГИРӢ мешавад)
// -> пешнамоиши хатоҳои сатрҳо -> тасдиқ -> пайгирӣ то ҳолати ниҳоӣ.
// Сутунҳо айнан аз `apps/properties/import_units.py` гирифта шудаанд.

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useAuth } from "@buildhub/auth";
import type { ImportJob } from "@buildhub/types";
import { useQueryState } from "../../../components/unit/useQueryState";
import { useApiError } from "../../../components/unit/useApiError";
import { useHierarchy } from "../../../components/unit/useHierarchy";
import { useUnitLocale } from "../../../components/unit/unitI18n";
import { ErrorCell, LabeledField, Section } from "../../../components/unit/ui";

const REQUIRED_COLUMNS = ["number"];
const OPTIONAL_COLUMNS = [
  "code",
  "label",
  "unit_type",
  "rooms",
  "bathrooms",
  "floor_number",
  "total_area",
  "living_area",
  "kitchen_area",
  "balcony_area",
  "ceiling_height",
  "orientation",
  "view",
  "currency",
  "price_per_m2",
  "base_price",
  "discount_percent",
];

const TERMINAL: string[] = ["completed", "failed", "cancelled"];
const DEFAULTS = { project: "", building: "" };

function ImportInner() {
  const { client, hasPermission } = useAuth();
  const { t } = useUnitLocale();
  const { error, setError, fail } = useApiError();
  const [query, setQuery] = useQueryState<typeof DEFAULTS>(DEFAULTS);

  const [job, setJob] = useState<ImportJob | null>(null);
  const [busy, setBusy] = useState(false);
  const [polling, setPolling] = useState(false);
  const alive = useRef(true);

  const hierarchy = useHierarchy(query.project, query.building);
  const canImport = hasPermission("unit_import.create");

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  /** Корро то ҳолати интизорӣ пайгирӣ мекунад (Celery дархостро дарҳол намебандад). */
  const pollUntil = useCallback(
    async (jobId: string, stopAt: string[]) => {
      setPolling(true);
      try {
        for (let attempt = 0; attempt < 60; attempt += 1) {
          await new Promise((resolve) => setTimeout(resolve, 1000));
          if (!alive.current) return;
          const latest = await client.importJob(jobId);
          if (!alive.current) return;
          setJob(latest);
          if (stopAt.includes(latest.status)) return;
        }
      } finally {
        if (alive.current) setPolling(false);
      }
    },
    [client]
  );

  const upload = async (file: File) => {
    if (busy || !query.building) return;
    setBusy(true);
    setError(null);
    setJob(null);
    try {
      const created = await client.uploadImport(
        query.building,
        file,
        query.project || undefined
      );
      setJob(created);
      if (!TERMINAL.includes(created.status) && created.status !== "validated") {
        await pollUntil(created.id, [...TERMINAL, "validated"]);
      }
    } catch (raised) {
      fail(raised);
    } finally {
      setBusy(false);
    }
  };

  const confirm = async () => {
    if (busy || !job) return;
    setBusy(true);
    setError(null);
    try {
      const dispatched = await client.confirmImport(job.id);
      setJob(dispatched);
      if (!TERMINAL.includes(dispatched.status)) await pollUntil(job.id, TERMINAL);
    } catch (raised) {
      fail(raised);
    } finally {
      setBusy(false);
    }
  };

  const cancel = async () => {
    if (busy || !job) return;
    setBusy(true);
    setError(null);
    try {
      setJob(await client.cancelImport(job.id));
    } catch (raised) {
      fail(raised);
    } finally {
      setBusy(false);
    }
  };

  const downloadTemplate = () => {
    if (typeof window === "undefined") return;
    const header = [...REQUIRED_COLUMNS, ...OPTIONAL_COLUMNS].join(",");
    const blob = new Blob([`${header}\n`], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "units-import-template.csv";
    anchor.click();
    URL.revokeObjectURL(url);
  };

  if (!canImport) return <div className="error">{t("error.permission_denied")}</div>;

  const invalidRows = (job?.row_results ?? []).filter((row) => !row.valid);

  return (
    <div className="stack">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <h1>{t("dialog.importTitle")}</h1>
        <Link href="/units">{t("units.common.backToList")}</Link>
      </div>

      {error && <div role="alert" className="error">{error}</div>}

      <Section title={t("units.import.pickBuilding")}>
        <div className="row" style={{ alignItems: "flex-start" }}>
          <LabeledField label={`${t("field.project")} *`} htmlFor="bh-imp-project">
            <select
              id="bh-imp-project"
              value={query.project}
              onChange={(e) => setQuery({ project: e.target.value, building: "" })}
            >
              <option value="">{t("common.select")}</option>
              {hierarchy.projects.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </LabeledField>
          <LabeledField label={`${t("field.building")} *`} htmlFor="bh-imp-building">
            <select
              id="bh-imp-building"
              value={query.building}
              disabled={!query.project}
              onChange={(e) => setQuery({ building: e.target.value })}
            >
              <option value="">{t("common.select")}</option>
              {hierarchy.buildings.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </LabeledField>
        </div>
      </Section>

      <Section title={t("import.upload")}>
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("units.import.requiredColumns")}: {REQUIRED_COLUMNS.join(", ")}
        </p>
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("units.import.optionalColumns")}: {OPTIONAL_COLUMNS.join(", ")}
        </p>
        <div className="row">
          <button type="button" onClick={downloadTemplate}>
            {t("units.import.template")}
          </button>
          <input
            type="file"
            accept=".csv,.xlsx"
            aria-label={t("import.file")}
            disabled={busy || !query.building}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void upload(file);
            }}
            style={{ maxWidth: 320 }}
          />
        </div>
        {!query.building && <p className="muted">{t("units.list.needBuildingForImport")}</p>}
      </Section>

      {polling && <p className="muted">{t("units.import.polling")}</p>}

      {job && (
        <Section title={t("units.import.jobStatus")}>
          <div className="cards">
            <div className="card">
              <div className="k">{t("import.status")}</div>
              <div className="v">{t(`importStatus.${job.status}`)}</div>
            </div>
            <div className="card">
              <div className="k">{t("import.totalRows")}</div>
              <div className="v">{job.total_rows}</div>
            </div>
            <div className="card">
              <div className="k">{t("import.validRows")}</div>
              <div className="v">{job.valid_rows}</div>
            </div>
            <div className="card">
              <div className="k">{t("import.errorRows")}</div>
              <div className="v">{job.error_rows}</div>
            </div>
            <div className="card">
              <div className="k">{t("import.createdRows")}</div>
              <div className="v">{job.created_rows}</div>
            </div>
          </div>

          {job.header_errors && job.header_errors.length > 0 && (
            <div className="error">
              {t("import.headerErrors")}: {JSON.stringify(job.header_errors)}
            </div>
          )}

          <div className="row">
            {job.status === "validated" && job.valid_rows > 0 && (
              <button type="button" onClick={() => void confirm()} disabled={busy}>
                {t("import.confirm")} ({job.valid_rows})
              </button>
            )}
            {!TERMINAL.includes(job.status) && (
              <button type="button" onClick={() => void cancel()} disabled={busy}>
                {t("import.cancel")}
              </button>
            )}
          </div>

          {job.status === "completed" && <p>{t("success.imported")}</p>}

          {invalidRows.length > 0 && (
            <>
              <h3 style={{ fontSize: 14, margin: 0 }}>{t("units.import.rowErrors")}</h3>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>{t("units.common.row")}</th>
                      <th>{t("field.number")}</th>
                      <th>{t("units.common.errors")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {invalidRows.slice(0, 100).map((row) => (
                      <tr key={row.row}>
                        <td>{row.row}</td>
                        <td>{row.number ?? t("units.common.notSet")}</td>
                        <td>
                          <ErrorCell errors={row.errors} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </Section>
      )}
    </div>
  );
}

export default function UnitImportPage() {
  return (
    <Suspense fallback={<div />}>
      <ImportInner />
    </Suspense>
  );
}
