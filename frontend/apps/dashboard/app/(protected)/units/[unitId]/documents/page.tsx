"use client";

// Ҳуҷҷатҳои воҳид. Serializer барои ҳуҷҷат `url` намедиҳад — барои кушодан
// `/unit-documents/{id}/download/` (URL-и имзошуда) истифода мешавад.

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@buildhub/auth";
import { IconBack } from "@buildhub/ui";
import { useCoreSharedStyles, useInventoryStyles } from "../../../../components/coreStyles";
import { PageHeader } from "../../../projects/_shared/state";
import { formatDateTime } from "@buildhub/i18n";
import type { UnitDocument, UnitDocumentType } from "@buildhub/types";
import Pagination from "../../../../components/Pagination";
import { useQueryState } from "../../../../components/unit/useQueryState";
import { useApiError } from "../../../../components/unit/useApiError";
import { useRouteId } from "../../../../components/unit/useRouteId";
import { useUnitLocale } from "../../../../components/unit/unitI18n";
import { ErrorBanner, LabeledField, LoadingBlock, Section } from "../../../../components/unit/ui";

const DOC_TYPES: readonly UnitDocumentType[] = [
  "contract",
  "plan",
  "passport",
  "certificate",
  "legal",
  "other",
];

const DEFAULTS = { page: 1, page_size: 25 };

function DocumentsInner() {
  const unitId = useRouteId("unitId");
  const { client, hasPermission } = useAuth();
  const { t, locale } = useUnitLocale();
  useCoreSharedStyles();
  useInventoryStyles();
  const { error, setError, fail } = useApiError();
  const [query, setQuery] = useQueryState<typeof DEFAULTS>(DEFAULTS);

  const [rows, setRows] = useState<UnitDocument[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [fileId, setFileId] = useState("");
  const [docType, setDocType] = useState<UnitDocumentType>("contract");
  const [title, setTitle] = useState("");
  const [confidential, setConfidential] = useState(false);

  const canUpload = hasPermission("unit_document.upload");
  const canDelete = hasPermission("unit_document.delete");

  const load = useCallback(() => {
    if (!unitId) return;
    setLoading(true);
    setError(null);
    client
      .unitDocuments({ unit: unitId, page: query.page, page_size: query.page_size })
      .then((page) => {
        setRows(page.results);
        setTotal(page.count);
      })
      .catch(fail)
      .finally(() => setLoading(false));
  }, [client, unitId, query.page, query.page_size, fail, setError]);

  useEffect(() => {
    load();
  }, [load]);

  const attach = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy || !unitId) return;
    setBusy(true);
    setError(null);
    try {
      await client.createUnitDocument({
        unit: unitId,
        file: fileId.trim(),
        doc_type: docType,
        title: title.trim(),
        is_confidential: confidential,
      });
      setFileId("");
      setTitle("");
      setConfidential(false);
      load();
    } catch (raised) {
      fail(raised);
    } finally {
      setBusy(false);
    }
  };

  const open = async (id: string) => {
    setError(null);
    try {
      const link = await client.unitDocumentDownload(id);
      if (typeof window !== "undefined") window.open(link.url, "_blank", "noopener");
    } catch (raised) {
      fail(raised);
    }
  };

  const remove = async (id: string) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await client.deleteUnitDocument(id);
      load();
    } catch (raised) {
      fail(raised);
    } finally {
      setBusy(false);
    }
  };

  const dash = t("units.common.notSet");

  return (
    <div className="stack">
      <PageHeader
        title={t("nav.documents")}
        breadcrumbs={[
          { href: "/units", label: t("nav.units") },
          { href: `/units/${unitId}`, label: t("common.details") },
        ]}
      >
        <Link href={`/units/${unitId}`} className="bh-btn" data-variant="ghost">
          <IconBack size={16} />
          {t("common.back")}
        </Link>
      </PageHeader>

      <ErrorBanner message={error} />

      {canUpload && (
        <Section title={t("units.documents.attach")}>
          <form className="bhinv-form-grid" onSubmit={attach}>
            <LabeledField
              label={`${t("units.media.fileId")} *`}
              htmlFor="bh-doc-file"
              hint={t("units.media.fileIdHint")}
            >
              <input
                id="bh-doc-file"
                value={fileId}
                required
                onChange={(e) => setFileId(e.target.value)}
              />
            </LabeledField>
            <LabeledField label={t("field.type")} htmlFor="bh-doc-type">
              <select
                id="bh-doc-type"
                value={docType}
                onChange={(e) => setDocType(e.target.value as UnitDocumentType)}
              >
                {DOC_TYPES.map((item) => (
                  <option key={item} value={item}>
                    {t(`docType.${item}`)}
                  </option>
                ))}
              </select>
            </LabeledField>
            <LabeledField label={t("field.title")} htmlFor="bh-doc-title">
              <input id="bh-doc-title" value={title} onChange={(e) => setTitle(e.target.value)} />
            </LabeledField>
            <LabeledField label={t("units.documents.confidential")} htmlFor="bh-doc-conf">
              <select
                id="bh-doc-conf"
                value={confidential ? "1" : "0"}
                onChange={(e) => setConfidential(e.target.value === "1")}
              >
                <option value="0">{t("common.no")}</option>
                <option value="1">{t("common.yes")}</option>
              </select>
            </LabeledField>
            <button type="submit" className="bh-btn" data-variant="primary" disabled={busy} style={{ alignSelf: "end" }}>
              {busy ? t("common.saving") : t("common.add")}
            </button>
          </form>
        </Section>
      )}

      {loading ? (
        <LoadingBlock />
      ) : (
        <div className="bhcore-table-wrap">
          <table className="bhcore-table">
            <thead>
              <tr>
                <th>{t("field.type")}</th>
                <th>{t("field.title")}</th>
                <th>{t("field.file")}</th>
                <th>{t("units.documents.confidential")}</th>
                <th>{t("field.createdAt")}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td>
                    <span className="bhcore-cell-label" aria-hidden="true">
                      {t("field.type")}
                    </span>
                    {t(`docType.${row.doc_type}`)}</td>
                  <td>
                    <span className="bhcore-cell-label" aria-hidden="true">
                      {t("field.title")}
                    </span>
                    {row.title || dash}</td>
                  <td>
                    <span className="bhcore-cell-label" aria-hidden="true">
                      {t("field.file")}
                    </span>
                    {row.original_filename}</td>
                  <td>
                    <span className="bhcore-cell-label" aria-hidden="true">
                      {t("units.documents.confidential")}
                    </span>
                    {row.is_confidential ? t("common.yes") : t("common.no")}</td>
                  <td>
                    <span className="bhcore-cell-label" aria-hidden="true">
                      {t("field.createdAt")}
                    </span>
                    {formatDateTime(locale, row.created_at)}</td>
                  <td>
                    <div className="row">
                      <button type="button" className="bh-btn" data-variant="secondary" data-size="sm" onClick={() => void open(row.id)}>
                        {t("common.download")}
                      </button>
                      {canDelete && (
                        <button type="button" className="bh-btn" data-variant="ghost" data-size="sm" onClick={() => void remove(row.id)} disabled={busy}>
                          {t("common.delete")}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={6} className="muted">
                    {t("common.empty")}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      <Pagination
        page={query.page}
        pageSize={query.page_size}
        count={total}
        onPageChange={(page) => setQuery({ page })}
        onPageSizeChange={(size) => setQuery({ page_size: size, page: 1 })}
      />
    </div>
  );
}

export default function UnitDocumentsPage() {
  return (
    <Suspense fallback={<div />}>
      <DocumentsInner />
    </Suspense>
  );
}
