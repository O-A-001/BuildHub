"use client";

// Мактубҳои ҳамроҳӣ (transmittal) — ЯГОНА роҳи расмии тақсимоти ҳуҷҷат.
//
// *** ЧАРО САХТАН БО САТРҲО ДАР ЯК ДАРХОСТ ***
// `TransmittalCreateSerializer` ҳуҷҷатҳо ва гирандагонро ҲАМРОҲ мегирад
// (1…50 адад). Сохтани мактуби холӣ ва баъд илова кардани сатрҳо ду ҳолати
// нимкора медод, ки ҳеҷ кас онҳоро тоза намекард — барои ҳамин форма низ
// якбора мефиристад.
//
// *** ЧАРО «ТАСДИҚИ ГИРИФТАН» ИҶОЗАТИ ПАСТТАР ДОРАД ***
// `views_document.DocumentTransmittalViewSet.required_permissions`:
// `acknowledge` -> `construction.view`, на `manage`. Тасдиқи гирифтан амали
// ХУДИ гиранда аст; агар он `manage`-ро мехост, пудратчии танҳо-хонанда
// гирифтани ҳуҷҷатро тасдиқ карда наметавонист ва ҳисоботи «тасдиқнашуда»
// ҳамеша сурх мемонд.

import { useCallback, useState } from "react";
import { useAuth } from "@buildhub/auth";
import { IconAdd, IconChevronLeft, IconChevronRight } from "@buildhub/ui";
import {
  DISTRIBUTION_PURPOSES,
  TRANSMITTAL_STATUSES,
  type DocumentTransmittal,
  type DocumentTransmittalListItem,
  type DistributionPurpose,
} from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  ConstructionDialog,
  ConstructionErrorState,
  ConstructionField,
  ConstructionFilters,
  ConstructionPageHeader,
  ConstructionStatusBadge,
  ConstructionVersionConflictDialog,
  controlStyle,
  parseManualIds,
  useConstructionError,
  useConstructionMutation,
  constructionColors,
} from "../../../features/construction/shared";
import {
  CodeSelect,
  DocsAsyncState,
  DocsDate,
  DocsDateTime,
  DocsTable,
  ProjectSelect,
  type DocsColumn,
} from "../../../features/construction/docs/components/DocsPrimitives";
import {
  DOCS_PERMISSIONS,
  TRANSMITTAL_ORDERING_FIELDS,
} from "../../../features/construction/docs/constants";
import {
  useProjectNames,
  useTransmittalList,
} from "../../../features/construction/docs/hooks";
import { useDocsText } from "../../../features/construction/docs/messages";

const ORDERING_LABEL_KEYS: Readonly<
  Record<(typeof TRANSMITTAL_ORDERING_FIELDS)[number], string>
> = {
  transmittal_number: "construction.documents.transmittal.field.transmittalNumber",
  created_at: "construction.common.createdAt",
  issued_at: "construction.documents.transmittal.field.issuedAt",
  status: "construction.documents.transmittal.field.status",
};

export default function ConstructionTransmittalsPage() {
  const { client, hasPermission } = useAuth();
  const { t } = useLocale();
  const dt = useDocsText();
  const errors = useConstructionError();

  const canView = hasPermission(DOCS_PERMISSIONS.view);
  const canManage = hasPermission(DOCS_PERMISSIONS.manage);

  const list = useTransmittalList(canView);
  const projects = useProjectNames(canView);

  const [creating, setCreating] = useState(false);
  const [staleError, setStaleError] = useState<unknown>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [form, setForm] = useState({
    project: "",
    transmittal_number: "",
    subject: "",
    note: "",
    purpose: "for_information",
    due_date: "",
    documents: "",
    recipients: "",
  });

  const resetForm = useCallback(() => {
    setForm({
      project: "",
      transmittal_number: "",
      subject: "",
      note: "",
      purpose: "for_information",
      due_date: "",
      documents: "",
      recipients: "",
    });
    setLocalError(null);
  }, []);

  const create = useConstructionMutation<[], DocumentTransmittal>(
    () =>
      client.construction.transmittals.create({
        project: form.project,
        transmittal_number: form.transmittal_number,
        subject: form.subject,
        note: form.note,
        purpose: form.purpose as DistributionPurpose,
        // Сатри холӣ бояд `null` шавад: `DateField` онро ҳамчун хатои
        // валидатсия мегирад ва форма 400-и норавшан мегирифт.
        due_date: form.due_date === "" ? null : form.due_date,
        document_ids: parseManualIds(form.documents),
        recipient_ids: parseManualIds(form.recipients),
      }),
    {
      onSuccess: () => {
        setCreating(false);
        resetForm();
        list.reload();
      },
    }
  );

  /**
   * `issue` ва `acknowledge` — ҳарду `expected_version`-и ҲАМИН сатрро
   * мегиранд. Қимат аз худи сатри рӯйхат меояд: `DocumentTransmittalListItem`
   * `row_version`-ро дорад, бинобар ин дархости иловагӣ лозим нест.
   */
  const act = useConstructionMutation<
    ["issue" | "acknowledge", string, number],
    DocumentTransmittal
  >(
    (kind, id, version) =>
      kind === "issue"
        ? client.construction.transmittals.issue(id, version)
        : client.construction.transmittals.acknowledge(id, version),
    {
      onSuccess: () => list.reload(),
      onStale: (staleness) => setStaleError(staleness),
    }
  );

  if (!canView) {
    return (
      <div className="stack" style={{ gap: 16 }}>
        <ConstructionPageHeader title={t("construction.documents.transmittal.title")} />
        <ConstructionErrorState variant="forbidden" requiredPermission={DOCS_PERMISSIONS.view} />
      </div>
    );
  }

  const columns: ReadonlyArray<DocsColumn<DocumentTransmittalListItem>> = [
    {
      key: "transmittal_number",
      header: t("construction.documents.transmittal.field.transmittalNumber"),
      render: (row) => <strong>{row.transmittal_number}</strong>,
    },
    {
      key: "subject",
      header: t("construction.documents.transmittal.field.subject"),
      render: (row) => row.subject,
    },
    {
      key: "status",
      header: t("construction.documents.transmittal.field.status"),
      render: (row) => (
        <ConstructionStatusBadge code={row.status} namespace="construction.transmittalStatus" />
      ),
    },
    {
      key: "purpose",
      header: t("construction.documents.transmittal.field.purpose"),
      hideOnMobile: true,
      render: (row) => t(`construction.distributionPurpose.${row.purpose}`),
    },
    {
      key: "project",
      header: t("construction.common.project"),
      hideOnMobile: true,
      render: (row) => projects.names[row.project] ?? row.project,
    },
    {
      key: "due_date",
      header: t("construction.documents.transmittal.field.dueDate"),
      hideOnMobile: true,
      render: (row) => <DocsDate value={row.due_date} />,
    },
    {
      key: "issued_at",
      header: t("construction.documents.transmittal.field.issuedAt"),
      render: (row) => <DocsDateTime value={row.issued_at} />,
    },
    {
      key: "acknowledged_at",
      header: t("construction.documents.transmittal.field.acknowledgedAt"),
      hideOnMobile: true,
      render: (row) => <DocsDateTime value={row.acknowledged_at} />,
    },
    {
      key: "actions",
      header: t("construction.common.actions"),
      render: (row) => (
        <span className="row" style={{ gap: 6 }}>
          {canManage && row.status === "draft" ? (
            <button
              type="button"
              className="bh-btn"
              data-variant="secondary"
              data-size="sm"
              data-action="issue"
              disabled={act.loading}
              onClick={() => void act.mutate("issue", row.id, row.row_version)}
            >
              {dt("construction.documents.transmittal.action.issue")}
            </button>
          ) : null}
          {row.status === "issued" ? (
            <button
              type="button"
              className="bh-btn"
              data-variant="secondary"
              data-size="sm"
              data-action="acknowledge"
              disabled={act.loading}
              onClick={() => void act.mutate("acknowledge", row.id, row.row_version)}
            >
              {dt("construction.documents.transmittal.action.acknowledge")}
            </button>
          ) : null}
        </span>
      ),
    },
  ];

  const submitCreate = () => {
    setLocalError(null);
    if (parseManualIds(form.documents).length === 0) {
      setLocalError(t("construction.validation.required"));
      return;
    }
    if (parseManualIds(form.recipients).length === 0) {
      setLocalError(t("construction.validation.required"));
      return;
    }
    void create.mutate();
  };

  const createFieldErrors = errors.fieldErrors(create.error);

  return (
    <div className="stack" style={{ gap: 16 }}>
      <ConstructionPageHeader
        title={t("construction.documents.transmittal.title")}
        subtitle={t("construction.documents.transmittal.subtitle")}
        actions={
          canManage ? (
            <button
              type="button"
              className="bh-btn"
              data-variant="primary"
              onClick={() => {
                resetForm();
                setCreating(true);
              }}
            >
              <IconAdd size={16} />
              {dt("construction.documents.transmittal.action.create")}
            </button>
          ) : null
        }
      />

      {act.error !== null && !errors.isStale(act.error) ? (
        <ConstructionErrorState
          compact
          variant={errors.isBusinessRule(act.error) ? "businessRule" : "error"}
          message={errors.message(act.error)}
          requestId={errors.requestId(act.error)}
          requiredPermission={errors.requiredPermission(act.error)}
        />
      ) : null}

      <ConstructionFilters
        activeCount={list.activeFilterCount}
        onClear={list.clearFilters}
        toolbar={
          <label style={{ display: "grid", gap: 4, minWidth: 220 }}>
            <span style={{ fontSize: 13, fontWeight: 600 }}>{t("construction.common.search")}</span>
            <input
              type="search"
              value={list.filters.search}
              placeholder={t("construction.common.searchPlaceholder")}
              onChange={(event) => list.setFilters({ search: event.target.value })}
              style={controlStyle(false)}
            />
          </label>
        }
      >
        <ProjectSelect
          id="transmittals-filter-project"
          value={list.filters.project}
          onChange={(value) => list.setFilters({ project: value })}
          options={projects.options}
          loading={projects.loading}
          loadFailed={projects.options.length === 0 && !projects.loading}
        />
        <CodeSelect
          id="transmittals-filter-status"
          label={t("construction.documents.transmittal.field.status")}
          value={list.filters.status}
          onChange={(value) => list.setFilters({ status: value })}
          codes={TRANSMITTAL_STATUSES}
          namespace="construction.transmittalStatus"
        />
        <CodeSelect
          id="transmittals-filter-purpose"
          label={t("construction.documents.transmittal.field.purpose")}
          value={list.filters.purpose}
          onChange={(value) => list.setFilters({ purpose: value })}
          codes={DISTRIBUTION_PURPOSES}
          namespace="construction.distributionPurpose"
        />
        <label style={{ display: "grid", gap: 4, minWidth: 200 }}>
          <span style={{ fontSize: 13, fontWeight: 600 }}>{t("construction.common.sort")}</span>
          <select
            value={list.filters.ordering}
            onChange={(event) => list.setFilters({ ordering: event.target.value })}
            style={controlStyle(false)}
          >
            {TRANSMITTAL_ORDERING_FIELDS.map((field) => (
              <option key={field} value={field}>
                {t(ORDERING_LABEL_KEYS[field])}
              </option>
            ))}
            <option value="-created_at">{t("construction.common.createdAt")}</option>
          </select>
        </label>
      </ConstructionFilters>

      <DocsAsyncState
        loading={list.loading}
        error={list.error}
        empty={list.items.length === 0}
        errorMessage={errors.message(list.error)}
        requestId={errors.requestId(list.error)}
        requiredPermission={errors.requiredPermission(list.error)}
        forbidden={Boolean(errors.requiredPermission(list.error))}
        onRetry={list.reload}
        filtered={list.hasActiveFilters}
      >
        <DocsTable
          caption={t("construction.documents.transmittal.title")}
          columns={columns}
          rows={list.items}
          rowKey={(row) => row.id}
        />
      </DocsAsyncState>

      <nav
        aria-label={t("construction.common.page")}
        className="row"
        style={{ gap: 12, alignItems: "center", flexWrap: "wrap" }}
      >
        <button
          type="button"
          className="bh-btn"
          data-variant="secondary"
          data-size="sm"
          disabled={list.page <= 1 || list.loading}
          onClick={() => list.setPage(list.page - 1)}
        >
          <IconChevronLeft size={14} />
          {t("construction.common.previous")}
        </button>
        <span style={{ fontSize: 12, color: constructionColors.textMuted, fontVariantNumeric: "tabular-nums" }}>
          {t("construction.common.page")} {list.page} {t("construction.common.of")} {list.pageCount}{" "}
          · {t("construction.common.total")}: {list.count}
        </span>
        <button
          type="button"
          className="bh-btn"
          data-variant="secondary"
          data-size="sm"
          disabled={list.page >= list.pageCount || list.loading}
          onClick={() => list.setPage(list.page + 1)}
        >
          {t("construction.common.next")}
          <IconChevronRight size={14} />
        </button>
      </nav>

      <ConstructionDialog
        open={creating}
        title={t("construction.documents.transmittal.createTitle")}
        confirmLabel={t("construction.common.create")}
        pending={create.loading}
        error={localError ?? (create.error !== null ? errors.message(create.error) : null)}
        onConfirm={submitCreate}
        onCancel={() => {
          if (create.loading) return;
          setCreating(false);
          resetForm();
        }}
      >
        <ProjectSelect
          id="transmittal-create-project"
          value={form.project}
          onChange={(value) => setForm({ ...form, project: value })}
          options={projects.options}
          loading={projects.loading}
          loadFailed={projects.options.length === 0 && !projects.loading}
          required
          error={createFieldErrors.project}
        />

        <ConstructionField
          label={t("construction.documents.transmittal.field.transmittalNumber")}
          htmlFor="transmittal-create-number"
          required
          error={createFieldErrors.transmittal_number}
        >
          {({ describedBy, invalid }) => (
            <input
              id="transmittal-create-number"
              type="text"
              maxLength={64}
              value={form.transmittal_number}
              onChange={(event) => setForm({ ...form, transmittal_number: event.target.value })}
              aria-describedby={describedBy}
              aria-invalid={invalid || undefined}
              style={controlStyle(invalid)}
            />
          )}
        </ConstructionField>

        <ConstructionField
          label={t("construction.documents.transmittal.field.subject")}
          htmlFor="transmittal-create-subject"
          required
          error={createFieldErrors.subject}
        >
          {({ describedBy, invalid }) => (
            <input
              id="transmittal-create-subject"
              type="text"
              maxLength={255}
              value={form.subject}
              onChange={(event) => setForm({ ...form, subject: event.target.value })}
              aria-describedby={describedBy}
              aria-invalid={invalid || undefined}
              style={controlStyle(invalid)}
            />
          )}
        </ConstructionField>

        <CodeSelect
          id="transmittal-create-purpose"
          label={t("construction.documents.transmittal.field.purpose")}
          value={form.purpose}
          onChange={(value) => setForm({ ...form, purpose: value })}
          codes={DISTRIBUTION_PURPOSES}
          namespace="construction.distributionPurpose"
          allLabel={t("construction.common.select")}
          error={createFieldErrors.purpose}
        />

        <ConstructionField
          label={t("construction.documents.transmittal.field.dueDate")}
          htmlFor="transmittal-create-due"
          error={createFieldErrors.due_date}
        >
          {({ describedBy, invalid }) => (
            <input
              id="transmittal-create-due"
              type="date"
              value={form.due_date}
              onChange={(event) => setForm({ ...form, due_date: event.target.value })}
              aria-describedby={describedBy}
              aria-invalid={invalid || undefined}
              style={controlStyle(invalid)}
            />
          )}
        </ConstructionField>

        <ConstructionField
          label={dt("construction.documents.transmittal.documentsLabel")}
          htmlFor="transmittal-create-documents"
          hint={dt("construction.documents.transmittal.idsHint")}
          required
          error={createFieldErrors.document_ids}
        >
          {({ describedBy, invalid }) => (
            <textarea
              id="transmittal-create-documents"
              rows={2}
              value={form.documents}
              onChange={(event) => setForm({ ...form, documents: event.target.value })}
              aria-describedby={describedBy}
              aria-invalid={invalid || undefined}
              style={controlStyle(invalid)}
            />
          )}
        </ConstructionField>

        <ConstructionField
          label={dt("construction.documents.transmittal.recipientsLabel")}
          htmlFor="transmittal-create-recipients"
          hint={dt("construction.documents.transmittal.idsHint")}
          required
          error={createFieldErrors.recipient_ids}
        >
          {({ describedBy, invalid }) => (
            <textarea
              id="transmittal-create-recipients"
              rows={2}
              value={form.recipients}
              onChange={(event) => setForm({ ...form, recipients: event.target.value })}
              aria-describedby={describedBy}
              aria-invalid={invalid || undefined}
              style={controlStyle(invalid)}
            />
          )}
        </ConstructionField>

        <ConstructionField
          label={t("construction.documents.transmittal.field.note")}
          htmlFor="transmittal-create-note"
          error={createFieldErrors.note}
        >
          {({ describedBy, invalid }) => (
            <textarea
              id="transmittal-create-note"
              rows={2}
              value={form.note}
              onChange={(event) => setForm({ ...form, note: event.target.value })}
              aria-describedby={describedBy}
              aria-invalid={invalid || undefined}
              style={controlStyle(invalid)}
            />
          )}
        </ConstructionField>
      </ConstructionDialog>

      <ConstructionVersionConflictDialog
        error={staleError}
        onReload={() => {
          list.reload();
          setStaleError(null);
        }}
        onDismiss={() => setStaleError(null)}
      />
    </div>
  );
}
