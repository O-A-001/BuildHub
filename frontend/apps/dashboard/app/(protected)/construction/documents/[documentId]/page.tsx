"use client";

// Тафсилоти ҳуҷҷат: метаданна, ревизияҳо, тасдиқҳо, тақсимот ва таърих.
//
// *** ЧАРО ЧОР ДАРХОСТИ ҶУДОГОНА, НА ЯК ***
// Backend қасдан чор роҳ дорад (`/`, `/revisions/`, `/approvals/`,
// `/distributions/`, `/history/`): ҳар яке иҷозат ва ҳаҷми худро дорад.
// Ҷамъ кардани онҳо дар як ҷавоб маънои онро дошт, ки корбари танҳо-хонанда
// барои дидани сарлавҳа тамоми таърихро (даҳҳо ҳазор сатр) мегирифт.
//
// *** ЧАРО ҲАМАИ MUTATION-ҲО `expected_version` ДОРАНД ***
// Ҳар сатри модул `VersionedModel` аст; бе `expected_version` сервер 400
// медиҳад (`expected_version_required`), ва бо версияи кӯҳна — 409
// `stale_version`. Қимат ҳамеша аз ҷавоби ОХИРИНи сервер гирифта мешавад
// (`document.row_version`) ва ҳеҷ гоҳ бо даст ҳисоб намешавад.
//
// 404 ва 403 ду ҳолати ГУНОГУНАНД, вале барои ҳуҷҷати МАХФӢ сервер қасдан
// 404 медиҳад (`views_document.get_queryset` -> `restrict_visible`): мавҷудияти
// ҳуҷҷати махфӣ набояд ошкор шавад. Саҳифа ҳамин рафторро такрор мекунад ва
// «404»-ро ҳамчун «нест ё дастрас нест» тавзеҳ медиҳад.

import { useCallback, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useAuth } from "@buildhub/auth";
import { IconEdit } from "@buildhub/ui";
import {
  CONSTRUCTION_DOCUMENT_CONFIDENTIALITIES,
  CONSTRUCTION_DOCUMENT_DISCIPLINES,
  CONSTRUCTION_DOCUMENT_TYPES,
  type ConstructionDocument,
  type ConstructionDocumentConfidentiality,
  type ConstructionDocumentDiscipline,
  type ConstructionDocumentDistribution,
  type ConstructionDocumentType,
} from "@buildhub/types";
import { useLocale } from "../../../../locale";
import {
  ConstructionApprovalPanel,
  ConstructionAuditSummary,
  ConstructionErrorState,
  ConstructionField,
  ConstructionLoadingState,
  ConstructionPageHeader,
  ConstructionStatusBadge,
  ConstructionTimeline,
  ConstructionVersionConflictDialog,
  controlStyle,
  panelStyle,
  useConstructionError,
  useConstructionMutation,
  constructionColors,
} from "../../../../features/construction/shared";
import {
  CodeSelect,
  DocsAsyncState,
  DocsDate,
  DocsDateTime,
  DocsTable,
  type DocsColumn,
} from "../../../../features/construction/docs/components/DocsPrimitives";
import { DocumentWorkflow } from "../../../../features/construction/docs/components/DocumentWorkflow";
import { RevisionPanel } from "../../../../features/construction/docs/components/RevisionPanel";
import {
  documentApprovalRecord,
  documentHistoryRow,
} from "../../../../features/construction/docs/adapters";
import {
  DOCS_PERMISSIONS,
  docsRoutes,
} from "../../../../features/construction/docs/constants";
import {
  useDocument,
  useDocumentApprovals,
  useDocumentDistributions,
  useDocumentHistory,
  useDocumentRevisions,
} from "../../../../features/construction/docs/hooks";
import { useDocsText } from "../../../../features/construction/docs/messages";

export default function ConstructionDocumentDetailPage() {
  const params = useParams<{ documentId: string }>();
  // `useParams` метавонад массив диҳад (роҳи catch-all). Ин ҷо роҳ якто аст,
  // вале санҷиш арзон аст ва аз «[object Object]» дар URL ҳимоя мекунад.
  const raw = params?.documentId;
  const documentId = Array.isArray(raw) ? (raw[0] ?? "") : (raw ?? "");

  const { client, hasPermission } = useAuth();
  const { t } = useLocale();
  const dt = useDocsText();
  const errors = useConstructionError();

  const canView = hasPermission(DOCS_PERMISSIONS.view);
  const canManage = hasPermission(DOCS_PERMISSIONS.manage);

  const doc = useDocument(canView ? documentId : "");
  const revisions = useDocumentRevisions(canView ? documentId : "");
  const approvals = useDocumentApprovals(canView ? documentId : "");
  const distributions = useDocumentDistributions(canView ? documentId : "");
  const history = useDocumentHistory(canView ? documentId : "");

  const [editing, setEditing] = useState(false);
  const [staleError, setStaleError] = useState<unknown>(null);
  const [form, setForm] = useState({
    title: "",
    description: "",
    doc_type: "",
    discipline: "",
    confidentiality: "",
  });

  const reloadAll = useCallback(() => {
    doc.reload();
    revisions.reload();
    approvals.reload();
    distributions.reload();
    history.reload();
  }, [approvals, distributions, doc, history, revisions]);

  const save = useConstructionMutation<[], ConstructionDocument | null>(
    async () => {
      const current = doc.data;
      if (current === null) return null;
      return client.construction.documents.update(
        current.id,
        {
          expected_version: current.row_version,
          title: form.title,
          description: form.description,
          doc_type: form.doc_type as ConstructionDocumentType,
          discipline: form.discipline as ConstructionDocumentDiscipline,
          confidentiality: form.confidentiality as ConstructionDocumentConfidentiality,
        },
        current.row_version
      );
    },
    {
      onSuccess: () => {
        setEditing(false);
        reloadAll();
      },
      onStale: (staleness) => setStaleError(staleness),
    }
  );

  if (!canView) {
    return (
      <div className="stack" style={{ gap: 16 }}>
        <ConstructionPageHeader
          title={t("construction.documents.detailTitle")}
          backHref={docsRoutes.documents}
        />
        <ConstructionErrorState variant="forbidden" requiredPermission={DOCS_PERMISSIONS.view} />
      </div>
    );
  }

  if (doc.loading && doc.data === null) {
    return (
      <div className="stack" style={{ gap: 16 }}>
        <ConstructionPageHeader
          title={t("construction.documents.detailTitle")}
          backHref={docsRoutes.documents}
        />
        <ConstructionLoadingState rows={5} variant="panel" />
      </div>
    );
  }

  if (doc.error !== null || doc.data === null) {
    const notFound = errors.message(doc.error) !== "" && doc.data === null;
    return (
      <div className="stack" style={{ gap: 16 }}>
        <ConstructionPageHeader
          title={t("construction.documents.detailTitle")}
          backHref={docsRoutes.documents}
        />
        <ConstructionErrorState
          variant={notFound ? "notFound" : "error"}
          message={errors.message(doc.error)}
          requestId={errors.requestId(doc.error)}
          requiredPermission={errors.requiredPermission(doc.error)}
          onRetry={doc.reload}
        />
      </div>
    );
  }

  const row = doc.data;
  const fieldErrors = errors.fieldErrors(save.error);

  const startEditing = () => {
    setForm({
      title: row.title,
      description: row.description,
      doc_type: row.doc_type,
      discipline: row.discipline,
      confidentiality: row.confidentiality,
    });
    setEditing(true);
  };

  const distributionColumns: ReadonlyArray<DocsColumn<ConstructionDocumentDistribution>> = [
    {
      key: "recipient",
      header: t("construction.documents.distribution.field.recipient"),
      render: (item) => <code style={{ fontSize: 11 }}>{item.recipient}</code>,
    },
    {
      key: "revision",
      header: t("construction.documents.distribution.field.revision"),
      render: (item) => <code style={{ fontSize: 11 }}>{item.revision}</code>,
    },
    {
      key: "issued_at",
      header: t("construction.documents.distribution.field.issuedAt"),
      render: (item) => <DocsDateTime value={item.issued_at} />,
    },
    {
      key: "acknowledged_at",
      header: t("construction.documents.distribution.field.acknowledgedAt"),
      render: (item) => <DocsDateTime value={item.acknowledged_at} />,
    },
  ];

  return (
    <div className="stack" style={{ gap: 20 }}>
      <ConstructionPageHeader
        title={row.document_number === "" ? row.id : row.document_number}
        subtitle={row.title}
        backHref={docsRoutes.documents}
        breadcrumbs={[
          { label: t("construction.documents.title"), href: docsRoutes.documents },
          { label: row.document_number === "" ? row.id : row.document_number },
        ]}
        badges={
          <ConstructionStatusBadge code={row.status} namespace="construction.documentStatus" />
        }
        actions={
          <>
            <DocumentWorkflow document={row} onChanged={reloadAll} />
            {canManage && !editing ? (
              <button type="button" className="bh-btn" data-variant="primary" onClick={startEditing}>
                <IconEdit size={16} />
                {t("construction.common.edit")}
              </button>
            ) : null}
          </>
        }
        meta={
          <ConstructionAuditSummary
            compact
            createdAt={row.created_at}
            updatedAt={row.updated_at}
            rowVersion={row.row_version}
            archivedAt={row.archived_at}
          />
        }
      />

      {/* --- метаданна --- */}
      <section aria-label={t("construction.common.details")} style={panelStyle}>
        {editing ? (
          <form
            className="stack"
            style={{ gap: 12 }}
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              void save.mutate();
            }}
          >
            <ConstructionField
              label={t("construction.documents.field.title")}
              htmlFor="document-edit-title"
              required
              error={fieldErrors.title}
            >
              {({ describedBy, invalid }) => (
                <input
                  id="document-edit-title"
                  type="text"
                  maxLength={255}
                  value={form.title}
                  onChange={(event) => setForm({ ...form, title: event.target.value })}
                  aria-describedby={describedBy}
                  aria-invalid={invalid || undefined}
                  style={controlStyle(invalid)}
                />
              )}
            </ConstructionField>

            <ConstructionField
              label={t("construction.documents.field.description")}
              htmlFor="document-edit-description"
              error={fieldErrors.description}
            >
              {({ describedBy, invalid }) => (
                <textarea
                  id="document-edit-description"
                  rows={3}
                  value={form.description}
                  onChange={(event) => setForm({ ...form, description: event.target.value })}
                  aria-describedby={describedBy}
                  aria-invalid={invalid || undefined}
                  style={controlStyle(invalid)}
                />
              )}
            </ConstructionField>

            <div className="row" style={{ gap: 12, flexWrap: "wrap" }}>
              <CodeSelect
                id="document-edit-type"
                label={t("construction.documents.field.docType")}
                value={form.doc_type}
                onChange={(value) => setForm({ ...form, doc_type: value })}
                codes={CONSTRUCTION_DOCUMENT_TYPES}
                namespace="construction.documentType"
                allLabel={t("construction.common.select")}
              />
              <CodeSelect
                id="document-edit-discipline"
                label={t("construction.documents.field.discipline")}
                value={form.discipline}
                onChange={(value) => setForm({ ...form, discipline: value })}
                codes={CONSTRUCTION_DOCUMENT_DISCIPLINES}
                namespace="construction.discipline"
                allLabel={t("construction.common.select")}
              />
              <CodeSelect
                id="document-edit-confidentiality"
                label={t("construction.documents.field.confidentiality")}
                value={form.confidentiality}
                onChange={(value) => setForm({ ...form, confidentiality: value })}
                codes={CONSTRUCTION_DOCUMENT_CONFIDENTIALITIES}
                namespace="construction.confidentiality"
                allLabel={t("construction.common.select")}
              />
            </div>

            {save.error !== null && !errors.isStale(save.error) ? (
              <ConstructionErrorState
                compact
                variant={errors.isBusinessRule(save.error) ? "businessRule" : "error"}
                message={errors.message(save.error)}
                requestId={errors.requestId(save.error)}
              />
            ) : null}

            <div className="row" style={{ gap: 8 }}>
              <button type="submit" className="bh-btn" data-variant="primary" disabled={save.loading}>
                {save.loading
                  ? t("construction.common.saving")
                  : dt("construction.documents.action.saveMetadata")}
              </button>
              <button
                type="button"
                className="bh-btn"
                data-variant="secondary"
                disabled={save.loading}
                onClick={() => setEditing(false)}
              >
                {t("construction.common.cancel")}
              </button>
            </div>
          </form>
        ) : (
          <dl
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))",
              gap: 12,
              margin: 0,
            }}
          >
            <Pair term={t("construction.documents.field.docType")}>
              {t(`construction.documentType.${row.doc_type}`)}
            </Pair>
            <Pair term={t("construction.documents.field.discipline")}>
              {t(`construction.discipline.${row.discipline}`)}
            </Pair>
            <Pair term={t("construction.documents.field.confidentiality")}>
              {t(`construction.confidentiality.${row.confidentiality}`)}
            </Pair>
            <Pair term={t("construction.documents.field.currentRevision")}>
              {row.current_revision?.revision_code ?? t("construction.common.notSet")}
            </Pair>
            <Pair term={t("construction.documents.field.revisionsCount")}>
              {String(row.revisions_count)}
            </Pair>
            <Pair term={t("construction.documents.field.effectiveDate")}>
              <DocsDate value={row.effective_date} />
            </Pair>
            <Pair term={t("construction.documents.field.supersededDate")}>
              <DocsDate value={row.superseded_date} />
            </Pair>
            <Pair term={t("construction.documents.field.supersededBy")}>
              {row.superseded_by ? (
                <Link href={docsRoutes.document(row.superseded_by)} className="bhc-focusable">
                  {row.superseded_by}
                </Link>
              ) : (
                t("construction.common.none")
              )}
            </Pair>
            <Pair term={t("construction.documents.field.description")}>
              {row.description === "" ? t("construction.common.none") : row.description}
            </Pair>
          </dl>
        )}
      </section>

      {/* --- ревизияҳо --- */}
      <RevisionPanel
        document={row}
        revisions={revisions.data ?? []}
        loading={revisions.loading}
        error={revisions.error}
        canManage={canManage}
        onChanged={reloadAll}
        onReloadRevisions={revisions.reload}
      />

      {/* --- қарорҳои тасдиқ (танҳо намоиш; қарор аз тугмаҳои гардиш меравад) --- */}
      <section aria-label={t("construction.documents.approval.title")} className="stack" style={{ gap: 8 }}>
        <h2 style={{ margin: 0, fontSize: 16 }}>{t("construction.documents.approval.title")}</h2>
        <ConstructionApprovalPanel
          records={(approvals.data ?? []).map(documentApprovalRecord)}
          currentStatus={row.status}
          statusNamespace="construction.documentStatus"
          error={approvals.error === null ? null : errors.message(approvals.error)}
        />
      </section>

      {/* --- тақсимот --- */}
      <section aria-label={t("construction.documents.distribution.title")} className="stack" style={{ gap: 8 }}>
        <h2 style={{ margin: 0, fontSize: 16 }}>
          {t("construction.documents.distribution.title")}
        </h2>
        <DocsAsyncState
          loading={distributions.loading}
          error={distributions.error}
          empty={(distributions.data ?? []).length === 0}
          errorMessage={errors.message(distributions.error)}
          requestId={errors.requestId(distributions.error)}
          onRetry={distributions.reload}
        >
          <DocsTable
            caption={t("construction.documents.distribution.title")}
            columns={distributionColumns}
            rows={distributions.data ?? []}
            rowKey={(item) => item.id}
          />
        </DocsAsyncState>
      </section>

      {/* --- таърих --- */}
      <ConstructionTimeline
        entries={(history.data ?? []).map(documentHistoryRow)}
        loading={history.loading}
        error={history.error === null ? null : errors.message(history.error)}
        onRetry={history.reload}
        statusNamespace="construction.documentStatus"
        emptyTitle={t("construction.documents.history.emptyTitle")}
      />

      <ConstructionVersionConflictDialog
        error={staleError}
        onReload={() => {
          reloadAll();
          setStaleError(null);
        }}
        onDismiss={() => setStaleError(null)}
        hasUnsavedChanges={editing}
      />
    </div>
  );
}

/** Ҷуфти «ном -> қимат» дар `<dl>`. */
function Pair({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <div className="stack" style={{ gap: 2 }}>
      <dt style={{ fontSize: 12, color: constructionColors.textMuted }}>{term}</dt>
      <dd style={{ margin: 0, fontSize: 14 }}>{children}</dd>
    </div>
  );
}
