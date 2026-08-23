"use client";

// Идораи нашри пешрафт (§69) — `/customers/progress-publications`.
//
// *** ЧАРО ИН САҲИФА ДАР `/customers/`, НА ДАР `/construction/` ***
// Ин экран пешрафти ДОХИЛИИ сохтмонро идора намекунад — он ҳамон чизеро
// идора мекунад, ки ХАРИДОР дар портал мебинад: матни таҳририӣ, аксҳои
// ОММАВӢ ва қарори «нашр/бекор». Иҷозаташ низ `customers.*` аст
// (`customers.manage_progress_publication`), на `construction.*`. Гузоштани
// он дар бахши сохтмон як саҳифаро бо ду системаи иҷозат мекард ва
// `hasPermission` дар меню ҷавоби нодуруст медод.
//
// *** `blockers` ҲИСОБИ ДУЮМ НЕСТ ***
// Рӯйхати монеаҳо ҲАМОН функсияеро даъват мекунад, ки `publish` месанҷад.
// Frontend онро ҳеҷ гоҳ худаш намесозад — вагарна экран «ҳама чиз тайёр»
// нишон медод ва сервер нашрро рад мекард.

import { useState } from "react";
import { useAuth } from "@buildhub/auth";
import {
  PROGRESS_PUBLICATION_STATUSES,
  type StaffProgressBlockers,
  type StaffProgressPublication,
} from "@buildhub/types";
import {
  CUSTOMERS_NAMESPACES,
  CUSTOMERS_PERMISSIONS,
  CustomersDialog,
  CustomersEmptyState,
  CustomersErrorState,
  CustomersField,
  CustomersPageHeader,
  CustomersPagination,
  CustomersPanel,
  CustomersStatusBadge,
  CustomersTable,
  CustomersVersionConflictDialog,
  PUBLICATION_FILTER_DEFAULTS,
  PUBLICATION_STATUS_TONES,
  checkboxStyle,
  controlStyle,
  customersRoutes,
  dateText,
  dateTimeText,
  isForbiddenError,
  toQuery,
  useCustomersError,
  useCustomersList,
  useCustomersMutation,
  useCustomersQuery,
  useCustomersText,
  type CustomersColumn,
  type PublicationFilterValues,
} from "./shared";

type OpenDialog = "none" | "create" | "media" | "unpublish";

export function ProgressPublicationsView() {
  const { ct } = useCustomersText();
  const { client, hasPermission } = useAuth();
  const errors = useCustomersError();

  const canManage = hasPermission(CUSTOMERS_PERMISSIONS.manageProgressPublication);

  const [selected, setSelected] = useState<StaffProgressPublication | null>(null);
  const [dialog, setDialog] = useState<OpenDialog>("none");

  const [project, setProject] = useState("");
  const [building, setBuilding] = useState("");
  const [title, setTitle] = useState("");
  const [periodLabel, setPeriodLabel] = useState("");
  const [asOfDate, setAsOfDate] = useState("");
  const [showPercent, setShowPercent] = useState(true);
  const [showPhotos, setShowPhotos] = useState(true);

  const [fileId, setFileId] = useState("");
  const [caption, setCaption] = useState("");
  const [reason, setReason] = useState("");

  const list = useCustomersList<StaffProgressPublication, PublicationFilterValues>({
    defaults: PUBLICATION_FILTER_DEFAULTS,
    fetch: (params) =>
      client.customerPortal.staff.progressPublications.list(toQuery(params)),
  });

  const blockers = useCustomersQuery<StaffProgressBlockers>(
    () => client.customerPortal.staff.progressPublications.blockers(selected?.id ?? ""),
    { enabled: selected !== null, deps: [selected?.id ?? ""] }
  );

  const afterMutation = () => {
    setDialog("none");
    setReason("");
    list.reload();
    if (selected !== null) blockers.reload();
  };

  const create = useCustomersMutation(
    () =>
      client.customerPortal.staff.progressPublications.create({
        project,
        building: building.trim() === "" ? null : building.trim(),
        title,
        period_label: periodLabel,
        as_of_date: asOfDate,
        show_percent: showPercent,
        show_photos: showPhotos,
      }),
    {
      onSuccess: () => {
        setTitle("");
        afterMutation();
      },
    }
  );

  const addMedia = useCustomersMutation(
    () =>
      client.customerPortal.staff.progressPublications.addMedia(selected?.id ?? "", {
        file: fileId,
        caption,
      }),
    {
      onSuccess: () => {
        setFileId("");
        setCaption("");
        afterMutation();
      },
    }
  );

  const removeMedia = useCustomersMutation((publicationId: string, mediaId: string) =>
    client.customerPortal.staff.progressPublications.removeMedia(publicationId, mediaId)
  );

  const publish = useCustomersMutation(
    (row: StaffProgressPublication) =>
      client.customerPortal.staff.progressPublications.publish(row.id, row.row_version),
    { onSuccess: afterMutation }
  );

  const unpublish = useCustomersMutation(
    () =>
      client.customerPortal.staff.progressPublications.unpublish(
        selected?.id ?? "",
        { reason },
        selected?.row_version ?? 0
      ),
    { onSuccess: afterMutation }
  );

  const columns: ReadonlyArray<CustomersColumn<StaffProgressPublication>> = [
    {
      key: "title",
      header: ct("customers.progress.name"),
      render: (row) => (
        <button
          type="button"
          className="bh-btn"
          data-variant="secondary"
          aria-pressed={selected?.id === row.id}
          onClick={() => setSelected(row)}
        >
          {row.title}
        </button>
      ),
    },
    {
      key: "project_name",
      header: ct("customers.field.project"),
      hideOnMobile: true,
      render: (row) => (row.project_name === "" ? "—" : row.project_name),
    },
    {
      key: "period_label",
      header: ct("customers.progress.period"),
      hideOnMobile: true,
      render: (row) => (row.period_label === "" ? "—" : row.period_label),
    },
    {
      key: "as_of_date",
      header: ct("customers.progress.asOfDate"),
      render: (row) => dateText(row.as_of_date),
    },
    {
      key: "publication_status",
      header: ct("customers.field.status"),
      render: (row) => (
        <CustomersStatusBadge
          code={row.publication_status}
          namespace={CUSTOMERS_NAMESPACES.publicationStatus}
          toneMap={PUBLICATION_STATUS_TONES}
        />
      ),
    },
    {
      key: "published_at",
      header: ct("customers.progress.publishedAt"),
      hideOnMobile: true,
      render: (row) => dateTimeText(row.published_at),
    },
    {
      key: "actions",
      header: ct("customers.field.actions"),
      render: (row) =>
        canManage ? (
          <span className="row" style={{ gap: 8, flexWrap: "wrap" }}>
            <button
              type="button"
              className="bh-btn"
              data-variant="ghost"
              data-size="sm"
              onClick={() => void publish.mutate(row)}
              disabled={publish.loading}
            >
              {ct("customers.progress.publish")}
            </button>
            <button
              type="button"
              className="bh-btn"
              data-variant="ghost"
              data-size="sm"
              onClick={() => {
                setSelected(row);
                setDialog("unpublish");
              }}
            >
              {ct("customers.progress.unpublish")}
            </button>
          </span>
        ) : (
          "—"
        ),
    },
  ];

  if (isForbiddenError(list.error)) {
    return (
      <CustomersErrorState
        variant="forbidden"
        message={errors.message(list.error)}
        requestId={errors.requestId(list.error)}
        requiredPermission={errors.requiredPermission(list.error) || CUSTOMERS_PERMISSIONS.view}
      />
    );
  }

  return (
    <div className="stack" style={{ gap: 16 }}>
      <CustomersPageHeader
        title={ct("customers.progress.title")}
        subtitle={ct("customers.progress.subtitle")}
        backHref={customersRoutes.list}
        backLabel={ct("customers.list.title")}
        breadcrumbs={[
          { label: ct("customers.common.moduleName"), href: customersRoutes.list },
          { label: ct("customers.progress.title") },
        ]}
        actions={
          canManage ? (
            <button type="button" className="bh-btn" data-variant="primary" onClick={() => setDialog("create")}>
              {ct("customers.progress.create")}
            </button>
          ) : null
        }
      />

      <CustomersPanel>
        <div className="bhcu-grid-3">
          <CustomersField label={ct("customers.field.status")} htmlFor="customers-publication-status">
            {({ describedBy }) => (
              <select
                id="customers-publication-status"
                value={String(list.filters.publication_status)}
                aria-describedby={describedBy}
                style={controlStyle(false)}
                onChange={(event) => list.setFilters({ publication_status: event.target.value })}
              >
                <option value="">{ct("customers.common.all")}</option>
                {PROGRESS_PUBLICATION_STATUSES.map((code) => (
                  <option key={code} value={code}>
                    {ct(`${CUSTOMERS_NAMESPACES.publicationStatus}.${code}`)}
                  </option>
                ))}
              </select>
            )}
          </CustomersField>

          <CustomersField label={ct("customers.common.search")} htmlFor="customers-publication-search">
            {({ describedBy }) => (
              <input
                id="customers-publication-search"
                type="search"
                value={String(list.filters.search)}
                aria-describedby={describedBy}
                style={controlStyle(false)}
                onChange={(event) => list.setFilters({ search: event.target.value })}
              />
            )}
          </CustomersField>
        </div>

        {list.error ? (
          <CustomersErrorState
            message={errors.message(list.error)}
            requestId={errors.requestId(list.error)}
            onRetry={list.reload}
            compact
          />
        ) : null}

        {publish.error ? (
          <CustomersErrorState message={errors.message(publish.error)} compact />
        ) : null}

        {!list.loading && list.items.length === 0 && list.error === null ? (
          <CustomersEmptyState variant={list.hasActiveFilters ? "noResults" : "empty"} compact />
        ) : (
          <CustomersTable
            columns={columns}
            rows={list.items}
            rowKey={(row) => row.id}
            caption={ct("customers.progress.caption")}
            loading={list.loading}
          />
        )}

        <CustomersPagination
          page={list.page}
          pageCount={list.pageCount}
          count={list.count}
          pageSize={list.pageSize}
          onPage={list.setPage}
          disabled={list.loading}
        />
      </CustomersPanel>

      {selected !== null ? (
        <>
          <CustomersPanel title={ct("customers.progress.blockers")}>
            {blockers.loading ? (
              <p className="muted" style={{ margin: 0 }}>
                {ct("customers.common.loading")}
              </p>
            ) : blockers.error ? (
              <CustomersErrorState
                message={errors.message(blockers.error)}
                onRetry={blockers.reload}
                compact
              />
            ) : blockers.data === null || blockers.data.missing.length === 0 ? (
              <p style={{ margin: 0 }}>{ct("customers.progress.blockersEmpty")}</p>
            ) : (
              <ul style={{ margin: 0, paddingLeft: 20 }}>
                {blockers.data.missing.map((code) => (
                  <li key={code}>{code}</li>
                ))}
              </ul>
            )}
          </CustomersPanel>

          <CustomersPanel
            title={ct("customers.progress.media")}
            actions={
              canManage ? (
                <button type="button" className="bh-btn" data-variant="secondary" onClick={() => setDialog("media")}>
                  {ct("customers.progress.addMedia")}
                </button>
              ) : null
            }
          >
            {selected.media.length === 0 ? (
              <CustomersEmptyState compact />
            ) : (
              <ul className="stack" style={{ gap: 8, listStyle: "none", margin: 0, padding: 0 }}>
                {selected.media.map((media) => (
                  <li key={media.id} className="row" style={{ gap: 8, alignItems: "center" }}>
                    <span>{media.file_name}</span>
                    {media.is_private ? (
                      <CustomersStatusBadge
                        label={ct("customers.progress.private")}
                        tone="warning"
                        withDot={false}
                      />
                    ) : null}
                    {canManage ? (
                      <button
                        type="button"
                        className="bh-btn"
                        data-variant="secondary"
                        onClick={() => {
                          void removeMedia.mutate(selected.id, media.id).then(() => list.reload());
                        }}
                      >
                        {ct("customers.progress.removeMedia")}
                      </button>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </CustomersPanel>
        </>
      ) : null}

      {/* --- нашри нав --- */}
      <CustomersDialog
        open={dialog === "create"}
        title={ct("customers.progress.create")}
        pending={create.loading}
        error={create.error ? errors.message(create.error) : null}
        confirmDisabled={project.trim() === "" || title.trim() === "" || asOfDate === ""}
        onConfirm={() => void create.mutate()}
        onCancel={() => setDialog("none")}
      >
        <CustomersField
          label={ct("customers.progress.projectId")}
          htmlFor="customers-publication-project"
          required
          error={errors.fieldErrors(create.error).project}
        >
          {({ describedBy, invalid }) => (
            <input
              id="customers-publication-project"
              value={project}
              aria-describedby={describedBy}
              style={controlStyle(invalid)}
              onChange={(event) => setProject(event.target.value)}
            />
          )}
        </CustomersField>

        <CustomersField
          label={ct("customers.progress.buildingId")}
          htmlFor="customers-publication-building"
        >
          {({ describedBy }) => (
            <input
              id="customers-publication-building"
              value={building}
              aria-describedby={describedBy}
              style={controlStyle(false)}
              onChange={(event) => setBuilding(event.target.value)}
            />
          )}
        </CustomersField>

        <CustomersField
          label={ct("customers.progress.name")}
          htmlFor="customers-publication-title"
          required
          error={errors.fieldErrors(create.error).title}
        >
          {({ describedBy, invalid }) => (
            <input
              id="customers-publication-title"
              value={title}
              aria-describedby={describedBy}
              style={controlStyle(invalid)}
              onChange={(event) => setTitle(event.target.value)}
            />
          )}
        </CustomersField>

        <CustomersField
          label={ct("customers.progress.period")}
          htmlFor="customers-publication-period"
        >
          {({ describedBy }) => (
            <input
              id="customers-publication-period"
              value={periodLabel}
              aria-describedby={describedBy}
              style={controlStyle(false)}
              onChange={(event) => setPeriodLabel(event.target.value)}
            />
          )}
        </CustomersField>

        <CustomersField
          label={ct("customers.progress.asOfDate")}
          htmlFor="customers-publication-as-of"
          required
          error={errors.fieldErrors(create.error).as_of_date}
        >
          {({ describedBy, invalid }) => (
            <input
              id="customers-publication-as-of"
              type="date"
              value={asOfDate}
              aria-describedby={describedBy}
              style={controlStyle(invalid)}
              onChange={(event) => setAsOfDate(event.target.value)}
            />
          )}
        </CustomersField>

        <label className="row" style={{ gap: 8, alignItems: "center" }}>
          <input
            type="checkbox"
            checked={showPercent}
            style={checkboxStyle}
            onChange={(event) => setShowPercent(event.target.checked)}
          />
          <span>{ct("customers.progress.showPercent")}</span>
        </label>

        <label className="row" style={{ gap: 8, alignItems: "center" }}>
          <input
            type="checkbox"
            checked={showPhotos}
            style={checkboxStyle}
            onChange={(event) => setShowPhotos(event.target.checked)}
          />
          <span>{ct("customers.progress.showPhotos")}</span>
        </label>
      </CustomersDialog>

      {/* --- илова кардани акс --- */}
      <CustomersDialog
        open={dialog === "media"}
        title={ct("customers.progress.addMedia")}
        pending={addMedia.loading}
        error={addMedia.error ? errors.message(addMedia.error) : null}
        confirmDisabled={fileId.trim() === ""}
        onConfirm={() => void addMedia.mutate()}
        onCancel={() => setDialog("none")}
      >
        <CustomersField
          label={ct("customers.progress.fileId")}
          htmlFor="customers-publication-file"
          required
          error={errors.fieldErrors(addMedia.error).file}
        >
          {({ describedBy, invalid }) => (
            <input
              id="customers-publication-file"
              value={fileId}
              aria-describedby={describedBy}
              style={controlStyle(invalid)}
              onChange={(event) => setFileId(event.target.value)}
            />
          )}
        </CustomersField>

        <CustomersField
          label={ct("customers.progress.mediaCaption")}
          htmlFor="customers-publication-caption"
        >
          {({ describedBy }) => (
            <input
              id="customers-publication-caption"
              value={caption}
              aria-describedby={describedBy}
              style={controlStyle(false)}
              onChange={(event) => setCaption(event.target.value)}
            />
          )}
        </CustomersField>
      </CustomersDialog>

      {/* --- бекор кардани нашр --- */}
      <CustomersDialog
        open={dialog === "unpublish"}
        title={ct("customers.progress.unpublish")}
        message={ct("customers.progress.unpublishHint")}
        pending={unpublish.loading}
        error={unpublish.error ? errors.message(unpublish.error) : null}
        onConfirm={() => void unpublish.mutate()}
        onCancel={() => setDialog("none")}
      >
        <CustomersField
          label={ct("customers.field.reason")}
          htmlFor="customers-publication-reason"
          error={errors.fieldErrors(unpublish.error).reason}
        >
          {({ describedBy, invalid }) => (
            <textarea
              id="customers-publication-reason"
              rows={2}
              value={reason}
              aria-describedby={describedBy}
              style={controlStyle(invalid)}
              onChange={(event) => setReason(event.target.value)}
            />
          )}
        </CustomersField>
      </CustomersDialog>

      <CustomersVersionConflictDialog
        error={publish.error ?? unpublish.error ?? create.error ?? addMedia.error}
        onReload={() => {
          publish.reset();
          unpublish.reset();
          create.reset();
          addMedia.reset();
          setDialog("none");
          list.reload();
        }}
        onDismiss={() => {
          publish.reset();
          unpublish.reset();
          create.reset();
          addMedia.reset();
        }}
      />
    </div>
  );
}
