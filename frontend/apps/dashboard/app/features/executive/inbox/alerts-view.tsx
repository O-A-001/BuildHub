"use client";

// `/executive/alerts` — рӯйхати огоҳиномаҳо (Phase 10.6, §64, §65, §132).
//
// *** §132 — ҲЕҶ ОГОҲИИ «МУРДА» ***
// Ҳар банд бояд ба объекти ВОҚЕӢ бибарад. `ExecutiveAlert.source_link` танҳо
// `{type, id}` медиҳад (роҳи frontend дар backend навишта намешавад), ва роҳ
// аз `executiveSourceHref` сохта мешавад. Агар навъ ношинос бошад, тугма
// ҒАЙРИФАЪОЛ мешавад ва сабабро мегӯяд — на «истиноди вайрон», ки корбарро
// ба 404 мебарад ва фикр мекунонад, ки объект нест шудааст.
//
// *** ЧАРО `dismiss` ДИАЛОГ ДОРАД ***
// `services_alert.dismiss_alert` бе сабаб 422 медиҳад. Тугмаи бевосита
// дархости ҳатман ноком мефиристод; диалог сабабро ПЕШ аз дархост мегирад ва
// тугмаи тасдиқ то пур шудани он ғайрифаъол аст.
//
// *** ЧАРО `resolve`-и такрорӣ паёми ҶУДО дорад ***
// Сервер 409 `alert_already_resolved` медиҳад (на 200-и idempotent): ду
// қарори мустақил бо ду сабаб набояд якеро хомӯшона гум кунанд. Паёми умумии
// «Хатогӣ» роҳбарро ба такрор мебурд — ин ҷо матни ошкор меояд.

import Link from "next/link";
import { useState } from "react";
import { useAuth } from "@buildhub/auth";
import type { ExecutiveAlert } from "@buildhub/types";
import { ALERT_CATEGORIES, ALERT_SEVERITIES, ALERT_STATUSES } from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  ALERT_FILTER_DEFAULTS,
  ALERT_SEVERITY_TONES,
  ALERT_STATUS_TONES,
  EXECUTIVE_NAMESPACES,
  EXECUTIVE_PERMISSIONS,
  ExecutiveFilterBar,
  ExecutiveFilterField,
  ExecutivePageHeader,
  ExecutivePagination,
  ExecutiveSectionState,
  ExecutiveStatusBadge,
  ExecutiveTable,
  controlStyle,
  countText,
  dateText,
  executiveRoutes,
  executiveSourceHref,
  panelStyle,
  toQuery,
  useExecutiveError,
  useExecutiveList,
  useExecutiveMutation,
  withSignal,
  type AlertFilterValues,
  type ExecutiveColumn,
} from "../shared";
import { ExecutiveSubnav } from "../overview";
import { alertTitle } from "./format";

type DialogKind = "dismiss" | "resolve" | "assign";

interface DialogState {
  kind: DialogKind;
  alert: ExecutiveAlert;
}

export function ExecutiveAlertsView() {
  const { t, locale } = useLocale();
  const { client, hasPermission } = useAuth();
  const errors = useExecutiveError();

  const canManage = hasPermission(EXECUTIVE_PERMISSIONS.manageAlerts);
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [reason, setReason] = useState("");
  const [assignee, setAssignee] = useState("");

  const list = useExecutiveList<ExecutiveAlert, AlertFilterValues>({
    defaults: ALERT_FILTER_DEFAULTS,
    fetch: (params, signal) =>
      withSignal(signal, () => client.executive.alerts.list(toQuery(params))),
  });

  const closeDialog = (): void => {
    setDialog(null);
    setReason("");
    setAssignee("");
  };

  const acknowledge = useExecutiveMutation(
    (alert: ExecutiveAlert) => client.executive.alerts.acknowledge(alert.id),
    { onSuccess: () => list.reload() }
  );

  const resolve = useExecutiveMutation(
    (alert: ExecutiveAlert, text: string) =>
      client.executive.alerts.resolve(alert.id, text === "" ? {} : { reason: text }),
    {
      onSuccess: () => {
        closeDialog();
        list.reload();
      },
    }
  );

  const dismiss = useExecutiveMutation(
    (alert: ExecutiveAlert, text: string) =>
      client.executive.alerts.dismiss(alert.id, { reason: text }),
    {
      onSuccess: () => {
        closeDialog();
        list.reload();
      },
    }
  );

  const assign = useExecutiveMutation(
    (alert: ExecutiveAlert, user: string) => client.executive.alerts.assign(alert.id, { user }),
    {
      onSuccess: () => {
        closeDialog();
        list.reload();
      },
    }
  );

  /** Паёми ошкори «аллакай ҳал шудааст» — ниг. эзоҳи модул. */
  const actionMessage = (error: unknown): string => {
    if (error === null || error === undefined) return "";
    if (errors.isConflict(error)) return t("executive.alerts.alreadyResolved");
    return errors.message(error);
  };

  const columns: ExecutiveColumn<ExecutiveAlert>[] = [
    {
      key: "title",
      header: t("executive.alerts.title"),
      render: (row) => (
        <span className="stack" style={{ gap: 2 }}>
          <span>{alertTitle(t, row)}</span>
          {row.ready_for_review ? (
            <ExecutiveStatusBadge
              label={t("executive.alerts.readyForReview")}
              tone="warning"
              withDot={false}
            />
          ) : null}
        </span>
      ),
    },
    {
      key: "severity",
      header: t("executive.alerts.field.severity"),
      render: (row) => (
        <ExecutiveStatusBadge
          code={row.severity}
          namespace={EXECUTIVE_NAMESPACES.alertSeverity}
          toneMap={ALERT_SEVERITY_TONES}
        />
      ),
    },
    {
      key: "category",
      header: t("executive.alerts.field.category"),
      hideOnMobile: true,
      render: (row) => t(`${EXECUTIVE_NAMESPACES.alertCategory}.${row.category}`),
    },
    {
      key: "status",
      header: t("executive.alerts.field.status"),
      render: (row) => (
        <ExecutiveStatusBadge
          code={row.status}
          namespace={EXECUTIVE_NAMESPACES.alertStatus}
          toneMap={ALERT_STATUS_TONES}
        />
      ),
    },
    {
      key: "occurrences",
      header: t("executive.alerts.field.occurrences"),
      numeric: true,
      hideOnMobile: true,
      render: (row) => countText(locale, row.occurrence_count),
    },
    {
      key: "last_seen",
      header: t("executive.alerts.field.lastSeenAt"),
      hideOnMobile: true,
      render: (row) => dateText(locale, row.last_seen_at),
    },
    {
      key: "source",
      header: t("executive.alerts.source"),
      render: (row) => {
        const href = executiveSourceHref(row.source_link);
        // §132: банди бе манбаъ тугмаи ҒАЙРИФАЪОЛ мегирад, на истиноди вайрон.
        if (href === null) {
          return (
            <button
              type="button"
              disabled
              title={t("executive.alerts.sourceMissing")}
              className="bhx-focusable"
            >
              {t("executive.alerts.sourceMissing")}
            </button>
          );
        }
        return (
          <Link href={href} className="bhx-focusable">
            {t("executive.alerts.openSource")}
          </Link>
        );
      },
    },
    {
      key: "actions",
      header: t("executive.alerts.action.acknowledge"),
      render: (row) =>
        canManage ? (
          <span className="row" style={{ gap: 6, flexWrap: "wrap" }}>
            <button
              type="button"
              className="bhx-focusable"
              disabled={acknowledge.loading}
              onClick={() => void acknowledge.mutate(row)}
            >
              {t("executive.alerts.action.acknowledge")}
            </button>
            <button
              type="button"
              className="bhx-focusable"
              onClick={() => {
                setDialog({ kind: "assign", alert: row });
                setAssignee("");
              }}
            >
              {t("executive.alerts.action.assign")}
            </button>
            <button
              type="button"
              className="bhx-focusable"
              onClick={() => {
                setDialog({ kind: "resolve", alert: row });
                setReason("");
              }}
            >
              {t("executive.alerts.action.resolve")}
            </button>
            <button
              type="button"
              className="bhx-focusable"
              onClick={() => {
                setDialog({ kind: "dismiss", alert: row });
                setReason("");
              }}
            >
              {t("executive.alerts.action.dismiss")}
            </button>
          </span>
        ) : null,
    },
  ];

  return (
    <div className="stack" style={{ gap: 20 }}>
      <ExecutivePageHeader
        title={t("executive.alerts.title")}
        subtitle={t("executive.alerts.subtitle")}
        breadcrumbs={[
          { label: t("executive.common.moduleName"), href: executiveRoutes.overview },
          { label: t("executive.alerts.title") },
        ]}
        actions={
          <Link href={executiveRoutes.alertRules} className="bhx-focusable">
            {t("executive.alerts.rulesTitle")}
          </Link>
        }
      />

      <ExecutiveSubnav />

      <ExecutiveFilterBar
        activeCount={list.activeFilterCount}
        onClear={list.clearFilters}
        toolbar={
          <ExecutiveFilterField
            label={t("executive.common.field.search")}
            htmlFor="executive-alert-search"
          >
            {() => (
              <input
                id="executive-alert-search"
                type="search"
                value={list.filters.search}
                onChange={(event) => list.setFilters({ search: event.target.value })}
                style={controlStyle(false)}
              />
            )}
          </ExecutiveFilterField>
        }
      >
        <ExecutiveFilterField
          label={t("executive.alerts.field.status")}
          htmlFor="executive-alert-status"
        >
          {() => (
            <select
              id="executive-alert-status"
              value={list.filters.status}
              onChange={(event) => list.setFilters({ status: event.target.value })}
              style={controlStyle(false)}
            >
              <option value="">{t("executive.alerts.allStatuses")}</option>
              {ALERT_STATUSES.map((code) => (
                <option key={code} value={code}>
                  {t(`${EXECUTIVE_NAMESPACES.alertStatus}.${code}`)}
                </option>
              ))}
            </select>
          )}
        </ExecutiveFilterField>

        <ExecutiveFilterField
          label={t("executive.alerts.field.severity")}
          htmlFor="executive-alert-severity"
        >
          {() => (
            <select
              id="executive-alert-severity"
              value={list.filters.severity}
              onChange={(event) => list.setFilters({ severity: event.target.value })}
              style={controlStyle(false)}
            >
              <option value="">{t("executive.alerts.allSeverities")}</option>
              {ALERT_SEVERITIES.map((code) => (
                <option key={code} value={code}>
                  {t(`${EXECUTIVE_NAMESPACES.alertSeverity}.${code}`)}
                </option>
              ))}
            </select>
          )}
        </ExecutiveFilterField>

        <ExecutiveFilterField
          label={t("executive.alerts.field.category")}
          htmlFor="executive-alert-category"
        >
          {() => (
            <select
              id="executive-alert-category"
              value={list.filters.category}
              onChange={(event) => list.setFilters({ category: event.target.value })}
              style={controlStyle(false)}
            >
              <option value="">{t("executive.alerts.allCategories")}</option>
              {ALERT_CATEGORIES.map((code) => (
                <option key={code} value={code}>
                  {t(`${EXECUTIVE_NAMESPACES.alertCategory}.${code}`)}
                </option>
              ))}
            </select>
          )}
        </ExecutiveFilterField>

        <ExecutiveFilterField
          label={t("executive.alerts.field.project")}
          htmlFor="executive-alert-project"
          hint={t("executive.alerts.allProjects")}
        >
          {({ describedBy }) => (
            <input
              id="executive-alert-project"
              aria-describedby={describedBy}
              value={list.filters.project}
              onChange={(event) => list.setFilters({ project: event.target.value })}
              style={controlStyle(false)}
            />
          )}
        </ExecutiveFilterField>
      </ExecutiveFilterBar>

      {acknowledge.error === null ? null : (
        <p role="alert" style={{ margin: 0 }}>
          {actionMessage(acknowledge.error)}
        </p>
      )}

      {dialog === null ? null : (
        <div
          role="dialog"
          aria-label={t(
            dialog.kind === "dismiss"
              ? "executive.alerts.dismissTitle"
              : dialog.kind === "resolve"
                ? "executive.alerts.resolveTitle"
                : "executive.alerts.assignTitle"
          )}
          className="stack"
          style={{ ...panelStyle, gap: 10 }}
        >
          <h2 style={{ margin: 0 }}>{alertTitle(t, dialog.alert)}</h2>

          {dialog.kind === "assign" ? (
            <label className="stack" style={{ gap: 4 }}>
              <span style={{ fontSize: 13, fontWeight: 600 }}>
                {t("executive.alerts.assignUser")}
              </span>
              <input
                value={assignee}
                onChange={(event) => setAssignee(event.target.value)}
                style={controlStyle(false)}
              />
            </label>
          ) : (
            <label className="stack" style={{ gap: 4 }}>
              <span style={{ fontSize: 13, fontWeight: 600 }}>
                {t("executive.alerts.field.reason")}
              </span>
              <input
                required={dialog.kind === "dismiss"}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                style={controlStyle(dialog.kind === "dismiss" && reason.trim() === "")}
              />
            </label>
          )}

          <p className="muted" style={{ margin: 0, fontSize: 12 }}>
            {t(
              dialog.kind === "dismiss"
                ? "executive.alerts.dismissHint"
                : dialog.kind === "resolve"
                  ? "executive.alerts.resolveHint"
                  : "executive.alerts.assignTitle"
            )}
          </p>

          <div className="row" style={{ gap: 8 }}>
            <button
              type="button"
              className="bh-btn"
              data-variant="primary"
              disabled={
                (dialog.kind === "dismiss" && reason.trim() === "") ||
                (dialog.kind === "assign" && assignee.trim() === "") ||
                dismiss.loading ||
                resolve.loading ||
                assign.loading
              }
              onClick={() => {
                if (dialog.kind === "dismiss") {
                  // Дархости бе сабаб УМУМАН фиристода намешавад.
                  if (reason.trim() === "") return;
                  void dismiss.mutate(dialog.alert, reason.trim());
                  return;
                }
                if (dialog.kind === "resolve") {
                  void resolve.mutate(dialog.alert, reason.trim());
                  return;
                }
                if (assignee.trim() === "") return;
                void assign.mutate(dialog.alert, assignee.trim());
              }}
            >
              {t("executive.alerts.confirm")}
            </button>
            <button type="button" className="bh-btn" data-variant="secondary" onClick={closeDialog}>
              {t("executive.common.action.cancel")}
            </button>
          </div>

          {[dismiss.error, resolve.error, assign.error]
            .filter((error) => error !== null && error !== undefined)
            .map((error, index) => (
              <span key={index} role="alert" style={{ fontSize: 13 }}>
                {actionMessage(error)}
              </span>
            ))}
        </div>
      )}

      <div className="stack" style={{ ...panelStyle, gap: 12 }}>
        <ExecutiveSectionState
          loading={list.loading}
          error={list.error}
          errorMessage={errors.message(list.error)}
          requestId={errors.requestId(list.error)}
          requiredPermission={errors.requiredPermission(list.error)}
          forbidden={errors.isForbidden(list.error)}
          onRetry={list.reload}
          empty={!list.loading && list.items.length === 0}
          emptyVariant={list.hasActiveFilters ? "noResults" : "empty"}
          emptyTitle={list.hasActiveFilters ? undefined : t("executive.alerts.empty")}
        >
          <ExecutiveTable
            caption={t("executive.alerts.title")}
            columns={columns}
            rows={list.items}
            rowKey={(row) => row.id}
            loading={list.loading}
          />
          <ExecutivePagination
            page={list.page}
            pageCount={list.pageCount}
            count={list.count}
            pageSize={list.pageSize}
            onPage={list.setPage}
            disabled={list.loading}
          />
        </ExecutiveSectionState>
      </div>
    </div>
  );
}
