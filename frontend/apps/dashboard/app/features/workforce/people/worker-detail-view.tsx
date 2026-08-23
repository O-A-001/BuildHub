"use client";

// Саҳифаи тафсилоти КОРМАНД (Phase 8.1) — сарлавҳа + амалҳои гузариш + 9 таб.
//
// *** ГУЗАРИШҲО ***
// Тугмаҳо аз `workerActionsFor(status, hasPermission)` меоянд — ҳамон
// матритсаи `services_worker.TRANSITIONS`. Ҳар амал бо `expected_version`
// меравад; 409 `stale_version` диалоги ихтилофро мекушояд, на «маҷбуран».
//
// *** PII ***
// Бе `view_sensitive`: телефон/почтаи шахсӣ маскшуда (`MaskedField`),
// `date_of_birth` = null, суроғаҳо/тамосҳо УМУМАН дархост намешаванд — ба
// ҷояшон паёми «дастрасӣ маҳдуд».

import { useState } from "react";
import type { ReactNode } from "react";
import { useAuth } from "@buildhub/auth";
import type { Paginated, Worker } from "@buildhub/types";
import { useLocale } from "../../../locale";
import { useQueryState } from "../../../components/unit/useQueryState";
import {
  ASSIGNMENT_STATUS_TONES,
  ATTENDANCE_STATUS_TONES,
  CertificationStatusBadge,
  DOCUMENT_STATUS_TONES,
  LEAVE_STATUS_TONES,
  MaskedField,
  TIMESHEET_STATUS_TONES,
  WorkerStatusBadge,
  WorkforceAvatar,
  WorkforceDialog,
  WorkforceEmptyState,
  WorkforceErrorState,
  WorkforceField,
  WorkforceLoadingState,
  WorkforcePageHeader,
  WorkforceStatusBadge,
  WorkforceTable,
  WorkforceTabs,
  WorkforceVersionConflictDialog,
  controlStyle,
  dateText,
  minutesText,
  panelStyle,
  useWorkforceError,
  useWorkforceMutation,
  type WorkforceColumn,
  type WorkforceQueryState,
} from "../shared";
import {
  WORKFORCE_NAMESPACES,
  workforcePeopleRoutes,
  workerActionsFor,
  type WorkerAction,
  type WorkforceActionSpec,
} from "./constants";
import {
  useCanViewSensitive,
  useWorker,
  useWorkerAddresses,
  useWorkerAssignments,
  useWorkerAttendance,
  useWorkerCertifications,
  useWorkerDocuments,
  useWorkerEmergencyContacts,
  useWorkerInductions,
  useWorkerLeave,
  useWorkerSkills,
  useWorkerTimesheets,
} from "./hooks";

const TAB_IDS = [
  "overview",
  "assignments",
  "attendance",
  "timesheets",
  "skills",
  "certifications",
  "documents",
  "leave",
  "safety",
] as const;

type WorkerTabId = (typeof TAB_IDS)[number];

function isTabId(value: string): value is WorkerTabId {
  return (TAB_IDS as readonly string[]).includes(value);
}

// --- сатри «label: value» барои шабакаи маълумот ------------------------------

function InfoRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="stack" style={{ gap: 2, minWidth: 0 }}>
      <span className="muted" style={{ fontSize: 12, fontWeight: 600 }}>
        {label}
      </span>
      <span style={{ fontSize: 14 }}>{children}</span>
    </div>
  );
}

// --- ҷадвали умумии таб (боркунӣ/хато/холӣ дар як ҷо) -------------------------

function TabTable<TRow>({
  query,
  columns,
  caption,
  rowKey,
}: {
  query: WorkforceQueryState<Paginated<TRow>>;
  columns: ReadonlyArray<WorkforceColumn<TRow>>;
  caption: string;
  rowKey: (row: TRow) => string;
}) {
  const errors = useWorkforceError();

  if (query.error !== null) {
    return (
      <WorkforceErrorState
        compact
        message={errors.message(query.error)}
        requestId={errors.requestId(query.error)}
        requiredPermission={errors.requiredPermission(query.error)}
        onRetry={query.reload}
      />
    );
  }
  if (query.loading && query.data === null) {
    return <WorkforceLoadingState rows={3} />;
  }
  const rows = query.data?.results ?? [];
  if (rows.length === 0) {
    return <WorkforceEmptyState compact />;
  }
  return (
    <WorkforceTable caption={caption} columns={columns} rows={rows} rowKey={rowKey} />
  );
}

// =============================================================================
// Саҳифа
// =============================================================================

export function WorkerDetailView({ workerId }: { workerId: string }) {
  const { t } = useLocale();
  const { client, hasPermission } = useAuth();
  const errors = useWorkforceError();
  const canViewSensitive = useCanViewSensitive();

  const query = useWorker(workerId);
  const worker = query.data;

  const [tabState, setTabState] = useQueryState<{ tab: string }>({ tab: "overview" });
  const tab: WorkerTabId = isTabId(tabState.tab) ? tabState.tab : "overview";

  // --- амалҳои гузариш --------------------------------------------------------
  const [pendingAction, setPendingAction] = useState<WorkforceActionSpec<WorkerAction> | null>(
    null
  );
  const [reason, setReason] = useState("");

  const transition = useWorkforceMutation(
    (spec: WorkforceActionSpec<WorkerAction>, target: Worker) =>
      client.workforce.workers[spec.action](
        target.id,
        { reason: reason.trim() === "" ? undefined : reason.trim() },
        target.row_version
      ),
    {
      onSuccess: (updated) => {
        query.setData(updated);
        setPendingAction(null);
        setReason("");
      },
    }
  );

  const closeDialog = () => {
    if (transition.loading) return;
    setPendingAction(null);
    setReason("");
    transition.reset();
  };

  // --- табҳо (дархост танҳо барои таби фаъол) ---------------------------------
  const assignments = useWorkerAssignments(workerId, tab === "assignments");
  const attendance = useWorkerAttendance(workerId, tab === "attendance");
  const timesheets = useWorkerTimesheets(workerId, tab === "timesheets");
  const skills = useWorkerSkills(workerId, tab === "skills");
  const certifications = useWorkerCertifications(workerId, tab === "certifications");
  const documents = useWorkerDocuments(workerId, tab === "documents");
  const leave = useWorkerLeave(workerId, tab === "leave");
  const inductions = useWorkerInductions(workerId, tab === "safety");

  // PII-и тобеъ: бе иҷозат дархост УМУМАН намеравад.
  const addresses = useWorkerAddresses(workerId, canViewSensitive && tab === "overview");
  const emergencyContacts = useWorkerEmergencyContacts(
    workerId,
    canViewSensitive && tab === "overview"
  );

  // --- ҳолатҳои саҳифа --------------------------------------------------------
  if (query.error !== null) {
    const variant = errors.isNotFound(query.error)
      ? "notFound"
      : errors.isForbidden(query.error)
        ? "forbidden"
        : "error";
    return (
      <WorkforceErrorState
        variant={variant}
        message={errors.message(query.error)}
        requestId={errors.requestId(query.error)}
        requiredPermission={errors.requiredPermission(query.error)}
        onRetry={variant === "error" ? query.reload : undefined}
      />
    );
  }

  if (worker === null) {
    return <WorkforceLoadingState rows={4} variant="panel" />;
  }

  const title =
    worker.display_name === ""
      ? `${worker.last_name} ${worker.first_name}`.trim()
      : worker.display_name;

  const actions = workerActionsFor(worker.status, hasPermission);

  return (
    <div className="stack" style={{ gap: 16 }}>
      <WorkforcePageHeader
        title={title}
        subtitle={worker.worker_number}
        breadcrumbs={[
          { label: t("workforce.common.moduleName"), href: workforcePeopleRoutes.home },
          { label: t("workforce.workers.title"), href: workforcePeopleRoutes.workers },
          { label: worker.worker_number },
        ]}
        backHref={workforcePeopleRoutes.workers}
        badges={<WorkerStatusBadge status={worker.status} />}
        actions={
          actions.length === 0
            ? null
            : actions.map((spec) => (
                <button
                  key={spec.action}
                  type="button"
                  className="bh-btn"
                  data-variant={spec.danger === true ? "danger" : "secondary"}
                  onClick={() => {
                    transition.reset();
                    setReason("");
                    setPendingAction(spec);
                  }}
                >
                  {t(spec.labelKey)}
                </button>
              ))
        }
        meta={
          <>
            <span>
              {t("workforce.common.field.version")}: {worker.row_version}
            </span>
            <span>
              {t("workforce.common.field.updatedAt")}: {dateText(worker.updated_at)}
            </span>
          </>
        }
      />

      <WorkforceTabs
        label={t("workforce.workers.singular")}
        tabs={TAB_IDS.map((id) => ({ id, label: t(`workforce.workers.tab.${id}`) }))}
        active={tab}
        onSelect={(id) => setTabState({ tab: id })}
      />

      {tab === "overview" ? (
        <div className="stack" style={{ gap: 16 }}>
          <section className="stack" style={{ ...panelStyle, gap: 16 }}>
            <div className="row" style={{ gap: 14, alignItems: "center", flexWrap: "nowrap" }}>
              <WorkforceAvatar name={title} size="lg" />
              <div className="stack" style={{ gap: 2, minWidth: 0 }}>
                <span style={{ fontSize: 15, fontWeight: 600, overflowWrap: "anywhere" }}>
                  {title}
                </span>
                <span className="muted" style={{ fontSize: 12 }}>
                  {t(`${WORKFORCE_NAMESPACES.employmentType}.${worker.employment_type}`)}
                </span>
              </div>
            </div>
            <div className="bhwf-grid-3">
              <InfoRow label={t("workforce.common.field.workerNumber")}>
                {worker.worker_number}
              </InfoRow>
              <InfoRow label={t("workforce.workers.employmentType")}>
                {t(`${WORKFORCE_NAMESPACES.employmentType}.${worker.employment_type}`)}
              </InfoRow>
              <InfoRow label={t("workforce.common.field.status")}>
                <WorkerStatusBadge status={worker.status} />
              </InfoRow>
              <InfoRow label={t("workforce.workers.hireDate")}>
                {dateText(worker.hire_date)}
              </InfoRow>
              <InfoRow label={t("workforce.workers.endDate")}>{dateText(worker.end_date)}</InfoRow>
              <InfoRow label={t("workforce.gender.unspecified")}>
                {t(`${WORKFORCE_NAMESPACES.gender}.${worker.gender}`)}
              </InfoRow>
              <InfoRow label={t("workforce.workers.workPhone")}>
                {worker.work_phone === "" ? "—" : worker.work_phone}
              </InfoRow>
              <InfoRow label={t("workforce.workers.workEmail")}>
                {worker.work_email === "" ? "—" : worker.work_email}
              </InfoRow>
              <InfoRow label={t("workforce.workers.personalPhone")}>
                <MaskedField value={worker.personal_phone} canView={canViewSensitive} />
              </InfoRow>
              <InfoRow label={t("workforce.workers.personalEmail")}>
                <MaskedField value={worker.personal_email} canView={canViewSensitive} />
              </InfoRow>
              <InfoRow label={t("workforce.workers.dateOfBirth")}>
                {canViewSensitive ? (
                  dateText(worker.date_of_birth)
                ) : (
                  <MaskedField value="****" canView={false} />
                )}
              </InfoRow>
            </div>
            {worker.notes === "" ? null : (
              <InfoRow label={t("workforce.common.field.notes")}>{worker.notes}</InfoRow>
            )}
          </section>

          <section className="stack" style={{ ...panelStyle, gap: 12 }}>
            <h2 style={{ margin: 0, fontSize: 15 }}>{t("workforce.workers.addresses")}</h2>
            {canViewSensitive ? (
              <TabTable
                query={addresses}
                caption={t("workforce.workers.addresses")}
                rowKey={(row) => row.id}
                columns={[
                  {
                    key: "city",
                    header: t("workforce.common.field.name"),
                    render: (row) => [row.country, row.region, row.city].filter(Boolean).join(", "),
                  },
                  {
                    key: "address_line",
                    header: t("workforce.workers.addresses"),
                    render: (row) =>
                      [row.district, row.address_line].filter(Boolean).join(", ") || "—",
                  },
                ]}
              />
            ) : (
              <p className="muted" style={{ margin: 0 }} data-pii-restricted="1">
                {t("workforce.common.piiListRestricted")}
              </p>
            )}

            <h2 style={{ margin: 0, fontSize: 15 }}>{t("workforce.workers.emergencyContacts")}</h2>
            {canViewSensitive ? (
              <TabTable
                query={emergencyContacts}
                caption={t("workforce.workers.emergencyContacts")}
                rowKey={(row) => row.id}
                columns={[
                  {
                    key: "name",
                    header: t("workforce.common.field.name"),
                    render: (row) => row.name,
                  },
                  {
                    key: "relation",
                    header: t("workforce.common.field.type"),
                    render: (row) => (row.relation === "" ? "—" : row.relation),
                  },
                  {
                    key: "phone",
                    header: t("workforce.workers.workPhone"),
                    render: (row) => row.phone,
                  },
                ]}
              />
            ) : (
              <p className="muted" style={{ margin: 0 }} data-pii-restricted="1">
                {t("workforce.common.piiListRestricted")}
              </p>
            )}
          </section>
        </div>
      ) : null}

      {tab === "assignments" ? (
        <TabTable
          query={assignments}
          caption={t("workforce.assignments.title")}
          rowKey={(row) => row.id}
          columns={[
            {
              key: "project",
              header: t("workforce.common.field.project"),
              render: (row) =>
                row.project_name === "" ? row.project.slice(0, 8) : row.project_name,
            },
            {
              key: "start_date",
              header: t("workforce.common.field.startDate"),
              render: (row) => dateText(row.start_date),
            },
            {
              key: "end_date",
              header: t("workforce.common.field.endDate"),
              hideOnMobile: true,
              render: (row) => dateText(row.end_date),
            },
            {
              key: "allocation",
              header: t("workforce.assignments.allocation"),
              hideOnMobile: true,
              render: (row) =>
                row.allocation_percent === null
                  ? t("workforce.assignments.allocationHourly")
                  : `${row.allocation_percent}%`,
            },
            {
              key: "status",
              header: t("workforce.common.field.status"),
              render: (row) => (
                <WorkforceStatusBadge
                  code={row.status}
                  namespace={WORKFORCE_NAMESPACES.assignmentStatus}
                  toneMap={ASSIGNMENT_STATUS_TONES}
                />
              ),
            },
          ]}
        />
      ) : null}

      {tab === "attendance" ? (
        <TabTable
          query={attendance}
          caption={t("workforce.attendance.title")}
          rowKey={(row) => row.id}
          columns={[
            {
              key: "date",
              header: t("workforce.common.field.date"),
              render: (row) => dateText(row.date),
            },
            {
              key: "worked",
              header: t("workforce.attendance.workedMinutes"),
              numeric: true,
              render: (row) => minutesText(row.worked_minutes),
            },
            {
              key: "overtime",
              header: t("workforce.attendance.overtimeMinutes"),
              hideOnMobile: true,
              numeric: true,
              render: (row) => minutesText(row.overtime_minutes),
            },
            {
              key: "status",
              header: t("workforce.common.field.status"),
              render: (row) => (
                <WorkforceStatusBadge
                  code={row.status}
                  namespace={WORKFORCE_NAMESPACES.attendanceStatus}
                  toneMap={ATTENDANCE_STATUS_TONES}
                />
              ),
            },
          ]}
        />
      ) : null}

      {tab === "timesheets" ? (
        <TabTable
          query={timesheets}
          caption={t("workforce.timesheets.title")}
          rowKey={(row) => row.id}
          columns={[
            {
              key: "period",
              header: t("workforce.timesheets.period"),
              render: (row) => `${dateText(row.period_start)} — ${dateText(row.period_end)}`,
            },
            {
              key: "regular",
              header: t("workforce.timesheets.regularMinutes"),
              numeric: true,
              render: (row) => minutesText(row.regular_minutes),
            },
            {
              key: "overtime",
              header: t("workforce.timesheets.overtimeMinutes"),
              hideOnMobile: true,
              numeric: true,
              render: (row) => minutesText(row.overtime_minutes),
            },
            {
              key: "status",
              header: t("workforce.common.field.status"),
              render: (row) => (
                <WorkforceStatusBadge
                  code={row.status}
                  namespace={WORKFORCE_NAMESPACES.timesheetStatus}
                  toneMap={TIMESHEET_STATUS_TONES}
                />
              ),
            },
          ]}
        />
      ) : null}

      {tab === "skills" ? (
        <TabTable
          query={skills}
          caption={t("workforce.workerSkills.title")}
          rowKey={(row) => row.id}
          columns={[
            {
              key: "skill",
              header: t("workforce.skills.singular"),
              render: (row) => (row.skill_name === "" ? row.skill.slice(0, 8) : row.skill_name),
            },
            {
              key: "level",
              header: t("workforce.requirements.minLevel"),
              render: (row) => t(`${WORKFORCE_NAMESPACES.skillLevel}.${row.level}`),
            },
            {
              key: "verified",
              header: t("workforce.workerSkills.verified"),
              render: (row) =>
                row.verified
                  ? t("workforce.workerSkills.verified")
                  : t("workforce.workerSkills.notVerified"),
            },
          ]}
        />
      ) : null}

      {tab === "certifications" ? (
        <TabTable
          query={certifications}
          caption={t("workforce.certifications.title")}
          rowKey={(row) => row.id}
          columns={[
            {
              key: "number",
              header: t("workforce.certifications.number"),
              render: (row) => (
                <MaskedField value={row.certificate_number} canView={canViewSensitive} />
              ),
            },
            {
              key: "issued",
              header: t("workforce.certifications.issuedDate"),
              hideOnMobile: true,
              render: (row) => dateText(row.issued_date),
            },
            {
              key: "expiry",
              header: t("workforce.certifications.expiryDate"),
              render: (row) => dateText(row.expiry_date),
            },
            {
              key: "status",
              header: t("workforce.common.field.status"),
              render: (row) => <CertificationStatusBadge status={row.status} />,
            },
          ]}
        />
      ) : null}

      {tab === "documents" ? (
        <TabTable
          query={documents}
          caption={t("workforce.documents.title")}
          rowKey={(row) => row.id}
          columns={[
            {
              key: "number",
              header: t("workforce.documents.number"),
              render: (row) => (
                <MaskedField value={row.document_number} canView={canViewSensitive} />
              ),
            },
            {
              key: "issued",
              header: t("workforce.documents.issuedDate"),
              hideOnMobile: true,
              render: (row) => dateText(row.issued_date),
            },
            {
              key: "expiry",
              header: t("workforce.documents.expiryDate"),
              render: (row) => dateText(row.expiry_date),
            },
            {
              key: "status",
              header: t("workforce.common.field.status"),
              render: (row) => (
                <WorkforceStatusBadge
                  code={row.derived_status}
                  namespace={WORKFORCE_NAMESPACES.documentStatus}
                  toneMap={DOCUMENT_STATUS_TONES}
                />
              ),
            },
          ]}
        />
      ) : null}

      {tab === "leave" ? (
        <TabTable
          query={leave}
          caption={t("workforce.leaveRequests.title")}
          rowKey={(row) => row.id}
          columns={[
            {
              key: "type",
              header: t("workforce.common.field.type"),
              render: (row) => row.leave_type_code,
            },
            {
              key: "start",
              header: t("workforce.common.field.startDate"),
              render: (row) => dateText(row.start_date),
            },
            {
              key: "end",
              header: t("workforce.common.field.endDate"),
              render: (row) => dateText(row.end_date),
            },
            {
              key: "status",
              header: t("workforce.common.field.status"),
              render: (row) => (
                <WorkforceStatusBadge
                  code={row.status}
                  namespace={WORKFORCE_NAMESPACES.leaveStatus}
                  toneMap={LEAVE_STATUS_TONES}
                />
              ),
            },
          ]}
        />
      ) : null}

      {tab === "safety" ? (
        <TabTable
          query={inductions}
          caption={t("workforce.inductions.title")}
          rowKey={(row) => row.id}
          columns={[
            {
              key: "type",
              header: t("workforce.common.field.type"),
              render: (row) => t(`${WORKFORCE_NAMESPACES.inductionType}.${row.induction_type}`),
            },
            {
              key: "completed",
              header: t("workforce.inductions.completedAt"),
              render: (row) => dateText(row.completed_at),
            },
            {
              key: "expires",
              header: t("workforce.inductions.expiresAt"),
              hideOnMobile: true,
              render: (row) => dateText(row.expires_at),
            },
            {
              key: "status",
              header: t("workforce.common.field.status"),
              render: (row) =>
                row.status === "valid"
                  ? t("workforce.certificationStatus.valid")
                  : t("workforce.certificationStatus.expired"),
            },
          ]}
        />
      ) : null}

      {/* --- диалоги амали гузариш --- */}
      <WorkforceDialog
        open={pendingAction !== null && !errors.isStale(transition.error)}
        title={pendingAction === null ? "" : t(pendingAction.labelKey)}
        message={t("workforce.common.confirmTitle")}
        danger={pendingAction?.danger === true}
        pending={transition.loading}
        error={
          transition.error === null || errors.isStale(transition.error)
            ? null
            : errors.message(transition.error)
        }
        confirmDisabled={pendingAction?.requiresReason === true && reason.trim() === ""}
        onConfirm={() => {
          if (pendingAction === null) return;
          void transition.mutate(pendingAction, worker);
        }}
        onCancel={closeDialog}
      >
        {pendingAction?.requiresReason === true ? (
          <WorkforceField
            label={t("workforce.common.field.reason")}
            htmlFor="worker-transition-reason"
            required
          >
            {({ describedBy, invalid }) => (
              <textarea
                id="worker-transition-reason"
                rows={3}
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              />
            )}
          </WorkforceField>
        ) : null}
      </WorkforceDialog>

      {/* --- 409 stale_version --- */}
      <WorkforceVersionConflictDialog
        error={transition.error}
        onReload={() => {
          transition.reset();
          setPendingAction(null);
          setReason("");
          query.reload();
        }}
        onDismiss={() => {
          transition.reset();
        }}
      />
    </div>
  );
}
