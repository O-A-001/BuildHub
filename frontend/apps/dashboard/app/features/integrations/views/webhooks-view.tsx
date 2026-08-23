"use client";

// Саҳифаи WEBHOOK-ҳо (Phase 12).
//
// Чор ҷои нозук ва ҳар кадоме сабаби ошкор дорад:
//
//   1. **хатои `webhook_url_forbidden`** — ҳар яке аз 15 сабаб ҷумлаи ХУДРО
//      мегирад ва он ҳамчун хатои МАЙДОНИ `url` нишон дода мешавад, на ҳамчун
//      хатои умумии форма: маъмур бояд дарҳол бинад, ки кадом майдонро ислоҳ
//      кунад (ниг. `shared/errors.integrationErrorMessageFor`);
//
//   2. **`PATCH` бо `expected_version`** — версия аз `row_version`-и ҲАМОН
//      сатре меояд, ки форма аз он пур шудааст. 409 диалоги «касе дигар тағйир
//      дод»-ро мекушояд ва ягона роҳ аз нав хондан аст;
//
//   3. **тугмаи «Санҷиш»** — ҷавоб 202 аст, яъне таҳвил ҲАНӮЗ ИҶРО НАШУДА.
//      Матн маҳз «ба навбат гузошта шуд» мегӯяд, на «фиристода шуд»;
//
//   4. **`disabled_by_failures`** — banner-и намоён + роҳи барқарорсозӣ
//      (`PATCH status=active`), зеро худи ҳолатро дастӣ гузоштан мумкин нест.

import Link from "next/link";
import { useCallback, useId, useMemo, useState } from "react";
import { useAuth } from "@buildhub/auth";
import type {
  WebhookEndpoint,
  WebhookEventDefinition,
  WebhookExtraHeaders,
} from "@buildhub/types";
import { Button, IconAdd, IconDelete } from "@buildhub/ui";
import { useLocale } from "../../../locale";
import { integrationNavTrail } from "../navigation";
import {
  EMPTY_TEXT,
  INTEGRATION_NAMESPACES,
  INTEGRATION_PERMISSIONS,
  IntegrationBadge,
  IntegrationBanner,
  IntegrationConflictDialog,
  IntegrationConfirmByNameDialog,
  IntegrationDialog,
  IntegrationEmptyState,
  IntegrationErrorState,
  IntegrationField,
  IntegrationPageHeader,
  IntegrationPagination,
  IntegrationSecretDialog,
  IntegrationTable,
  EventPicker,
  WEBHOOK_STATUS_TONES,
  countText,
  dateTimeText,
  deliveriesRoute,
  failureTone,
  integrationControlStyle,
  integrationRoutes,
  monoStyle,
  newIdempotencyKey,
  useIntegrationError,
  useIntegrationList,
  useIntegrationMutation,
  useIntegrationQuery,
  type IntegrationColumn,
} from "../shared";

interface WebhookFilters {
  status: string;
  [key: string]: string;
}

const DEFAULT_FILTERS: WebhookFilters = { status: "" };

/** Як сатри таҳрири сарлавҳа — массив, на объект: тартиб ва майдони холӣ лозим. */
interface HeaderRow {
  name: string;
  value: string;
}

function headersToRows(headers: WebhookExtraHeaders): HeaderRow[] {
  return Object.entries(headers).map(([name, value]) => ({ name, value }));
}

function rowsToHeaders(rows: readonly HeaderRow[]): WebhookExtraHeaders {
  const out: WebhookExtraHeaders = {};
  for (const row of rows) {
    const name = row.name.trim();
    if (name === "") continue;
    out[name] = row.value;
  }
  return out;
}

export function IntegrationWebhooksView() {
  const { client, hasPermission } = useAuth();
  const { t, locale } = useLocale();
  const errors = useIntegrationError();
  const generatedId = useId();

  const canManage = hasPermission(INTEGRATION_PERMISSIONS.manageWebhooks);
  const canDeliveries = hasPermission(INTEGRATION_PERMISSIONS.viewDeliveries);

  // --- каталоги 136 рӯйдод: як бор, барои форма ---
  const eventsQuery = useIntegrationQuery<WebhookEventDefinition[]>(async () =>
    client.integrations.webhooks.events()
  );

  const list = useIntegrationList<WebhookEndpoint, WebhookFilters>({
    defaults: DEFAULT_FILTERS,
    fetch: (params) =>
      client.integrations.webhooks.list({
        page: params.page,
        page_size: params.page_size,
        ...(params.status === "" ? {} : { status: params.status }),
      }),
  });

  // --- форма ---
  const [formOpen, setFormOpen] = useState(false);
  /** `null` = сохтани нав; вагарна таҳрири ҳамин сатр. */
  const [editing, setEditing] = useState<WebhookEndpoint | null>(null);
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [description, setDescription] = useState("");
  const [events, setEvents] = useState<string[]>([]);
  const [headerRows, setHeaderRows] = useState<HeaderRow[]>([]);
  const [touched, setTouched] = useState(false);

  const [createdSecret, setCreatedSecret] = useState<string | null>(null);
  const [rotateTarget, setRotateTarget] = useState<WebhookEndpoint | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<WebhookEndpoint | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [conflict, setConflict] = useState<unknown>(null);

  const openCreate = useCallback(() => {
    setEditing(null);
    setName("");
    setUrl("");
    setDescription("");
    setEvents([]);
    setHeaderRows([]);
    setTouched(false);
    setFormOpen(true);
  }, []);

  const openEdit = useCallback((endpoint: WebhookEndpoint) => {
    setEditing(endpoint);
    setName(endpoint.name);
    setUrl(endpoint.url);
    setDescription(endpoint.description);
    setEvents([...endpoint.events]);
    setHeaderRows(headersToRows(endpoint.headers_extra));
    setTouched(false);
    setFormOpen(true);
  }, []);

  const closeSecret = useCallback(() => setCreatedSecret(null), []);

  const createMutation = useIntegrationMutation(
    async () =>
      client.integrations.webhooks.create(
        {
          name: name.trim(),
          url: url.trim(),
          events,
          description: description.trim(),
          headers_extra: rowsToHeaders(headerRows),
        },
        // `@idempotent("webhook_create")` бе `required=False` — сарлавҳа ҲАТМӢ.
        newIdempotencyKey()
      ),
    {
      onSuccess: (created) => {
        setFormOpen(false);
        setCreatedSecret(created.secret);
        list.reload();
      },
    }
  );

  const updateMutation = useIntegrationMutation(
    async (endpoint: WebhookEndpoint) =>
      client.integrations.webhooks.update(endpoint.id, {
        name: name.trim(),
        url: url.trim(),
        events,
        description: description.trim(),
        headers_extra: rowsToHeaders(headerRows),
        // Версия аз ҲАМОН сатре, ки форма аз он пур шудааст.
        expected_version: endpoint.row_version,
      }),
    {
      onSuccess: () => {
        setFormOpen(false);
        list.reload();
      },
      onStale: (error) => setConflict(error),
    }
  );

  /**
   * Тағйири ҳолат: `active` ⇄ `paused` ва барқарорсозӣ аз
   * `disabled_by_failures`.
   *
   * `disabled_by_failures`-ро одам гузошта НАМЕТАВОНАД (қарори система аст),
   * вале бозгашт ба `active` маҳз ҳамин роҳи расмии «ман суроғаро ислоҳ
   * кардам» мебошад.
   */
  const statusMutation = useIntegrationMutation(
    async (endpoint: WebhookEndpoint, status: "active" | "paused") =>
      client.integrations.webhooks.update(endpoint.id, {
        status,
        expected_version: endpoint.row_version,
      }),
    {
      onSuccess: () => list.reload(),
      onStale: (error) => setConflict(error),
    }
  );

  const rotateMutation = useIntegrationMutation(
    async (id: string) => client.integrations.webhooks.rotateSecret(id),
    {
      onSuccess: (updated) => {
        setRotateTarget(null);
        setCreatedSecret(updated.secret);
        list.reload();
      },
    }
  );

  /**
   * Санҷиш: ҷавоб **202** аст.
   *
   * Сервер сатри `WebhookDelivery`-и воқеиро бармегардонад, вале ҳолати он дар
   * ҳамон лаҳза одатан `pending` мебошад — task ҳанӯз ба worker нарасидааст.
   * Аз ин рӯ матн «ба навбат гузошта шуд» аст, на «фиристода шуд».
   */
  const testMutation = useIntegrationMutation(
    async (id: string) => client.integrations.webhooks.test(id),
    {
      onSuccess: () => {
        setNotice(t("integrations.webhooks.testQueued"));
        list.reload();
      },
    }
  );

  const deleteMutation = useIntegrationMutation(
    async (id: string) => client.integrations.webhooks.remove(id),
    {
      onSuccess: () => {
        setDeleteTarget(null);
        list.reload();
      },
    }
  );

  const disabled = useMemo(
    () => list.items.filter((endpoint) => endpoint.status === "disabled_by_failures"),
    [list.items]
  );

  const nameInvalid = name.trim() === "";
  const urlInvalid = url.trim() === "";
  const eventsInvalid = events.length === 0;

  const formError = editing === null ? createMutation.error : updateMutation.error;
  const formPending = editing === null ? createMutation.loading : updateMutation.loading;
  /** Сабаби SSRF — хатои МАЙДОНИ `url`, на хатои умумии форма. */
  const urlReason = errors.urlReason(formError);

  const columns: ReadonlyArray<IntegrationColumn<WebhookEndpoint>> = [
    {
      key: "name",
      header: t("integrations.webhooks.name"),
      render: (row) => <span style={{ fontWeight: 600 }}>{row.name}</span>,
    },
    {
      key: "url",
      header: t("integrations.webhooks.url"),
      render: (row) => <code style={monoStyle}>{row.url}</code>,
    },
    {
      key: "status",
      header: t("integrations.webhooks.status"),
      render: (row) => (
        <IntegrationBadge
          code={row.status}
          namespace={INTEGRATION_NAMESPACES.webhookStatus}
          toneMap={WEBHOOK_STATUS_TONES}
        />
      ),
    },
    {
      key: "events",
      header: t("integrations.webhooks.events"),
      numeric: true,
      render: (row) => `${countText(locale, row.events.length)} ${t("integrations.webhooks.eventCount")}`,
    },
    {
      key: "lastSuccess",
      header: t("integrations.webhooks.lastSuccess"),
      hideOnMobile: true,
      render: (row) =>
        row.last_success_at === null
          ? t("integrations.common.never")
          : dateTimeText(locale, row.last_success_at),
    },
    {
      key: "lastFailure",
      header: t("integrations.webhooks.lastFailure"),
      hideOnMobile: true,
      render: (row) =>
        row.last_failure_at === null
          ? t("integrations.common.never")
          : dateTimeText(locale, row.last_failure_at),
    },
    {
      key: "failures",
      header: t("integrations.webhooks.consecutiveFailures"),
      numeric: true,
      render: (row) => (
        // §28: рақам матн аст; оҳанг танҳо такрори визуалӣ.
        <IntegrationBadge
          label={countText(locale, row.consecutive_failures)}
          namespace={INTEGRATION_NAMESPACES.webhookStatus}
          tone={failureTone(row.consecutive_failures)}
          withDot={false}
        />
      ),
    },
    {
      key: "actions",
      header: t("integrations.common.action.manage"),
      render: (row) => (
        <span className="row" style={{ gap: 6, flexWrap: "wrap" }}>
          {canDeliveries ? (
            <Link className="bhin-focusable" href={deliveriesRoute(row.id)} data-deliveries={row.id}>
              {t("integrations.nav.deliveries")}
            </Link>
          ) : null}
          {canManage ? (
            <>
              <Button
                variant="secondary"
                size="sm"
                className="bhin-focusable"
                data-action="test"
                data-endpoint={row.id}
                disabled={testMutation.loading}
                onClick={() => void testMutation.mutate(row.id)}
              >
                {t("integrations.webhooks.test")}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                className="bhin-focusable"
                data-action="edit"
                data-endpoint={row.id}
                onClick={() => openEdit(row)}
              >
                {t("integrations.common.action.edit")}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                className="bhin-focusable"
                data-action="status"
                data-endpoint={row.id}
                disabled={statusMutation.loading}
                onClick={() =>
                  void statusMutation.mutate(row, row.status === "active" ? "paused" : "active")
                }
              >
                {row.status === "active"
                  ? t("integrations.webhooks.pause")
                  : t("integrations.webhooks.resume")}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                className="bhin-focusable"
                data-action="rotate-secret"
                data-endpoint={row.id}
                onClick={() => setRotateTarget(row)}
              >
                {t("integrations.webhooks.rotateSecret")}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="bhin-focusable"
                icon={<IconDelete size={14} />}
                data-action="delete"
                data-endpoint={row.id}
                onClick={() => setDeleteTarget(row)}
              >
                {t("integrations.common.action.delete")}
              </Button>
            </>
          ) : null}
        </span>
      ),
    },
  ];

  const fatal = list.error !== null && list.items.length === 0;

  return (
    <div className="stack" style={{ gap: 16 }}>
      <IntegrationPageHeader
        title={t("integrations.webhooks.title")}
        subtitle={t("integrations.webhooks.subtitle")}
        breadcrumbs={integrationNavTrail(integrationRoutes.webhooks).map((item) => ({
          label: t(item.labelKey),
          href: item.href ?? undefined,
        }))}
        actions={
          canManage ? (
            <Button
              variant="primary"
              className="bhin-focusable"
              icon={<IconAdd size={16} />}
              data-action="create-webhook"
              onClick={openCreate}
            >
              {t("integrations.webhooks.create")}
            </Button>
          ) : undefined
        }
      />

      {/* Banner-и хомӯшшавӣ — муҳимтарин хабари саҳифа, ҳамеша дар боло. */}
      {disabled.length > 0 ? (
        <IntegrationBanner
          tone="danger"
          testId="bhin-disabled-banner"
          title={t("integrations.webhooks.disabledTitle")}
          message={t("integrations.webhooks.disabledMessage")}
          hint={t("integrations.webhooks.disabledRecovery")}
          action={
            canManage ? (
              <Button
                variant="primary"
                size="sm"
                className="bhin-focusable"
                data-action="recover"
                disabled={statusMutation.loading}
                onClick={() => {
                  const first = disabled[0];
                  if (first === undefined) return;
                  void statusMutation.mutate(first, "active");
                }}
              >
                {t("integrations.webhooks.disabledAction")}
              </Button>
            ) : undefined
          }
        />
      ) : null}

      {notice === null ? null : (
        <IntegrationBanner
          tone="info"
          role="status"
          testId="bhin-test-notice"
          title={t("integrations.webhooks.test")}
          message={notice}
          hint={t("integrations.webhooks.testHint")}
          action={
            <Button
              variant="secondary"
              size="sm"
              className="bhin-focusable"
              onClick={() => setNotice(null)}
            >
              {t("integrations.common.action.close")}
            </Button>
          }
        />
      )}

      {testMutation.error === null ? null : (
        <IntegrationErrorState
          compact
          message={errors.message(testMutation.error)}
          requestId={errors.requestId(testMutation.error)}
        />
      )}

      {fatal ? (
        <IntegrationErrorState
          variant={
            errors.isFeatureLocked(list.error)
              ? "feature_locked"
              : errors.isForbidden(list.error)
                ? "forbidden"
                : "error"
          }
          message={errors.message(list.error)}
          requestId={errors.requestId(list.error)}
          requiredPermission={errors.requiredPermission(list.error)}
          onRetry={errors.isFeatureLocked(list.error) ? undefined : list.reload}
        />
      ) : list.items.length === 0 && !list.loading ? (
        <IntegrationEmptyState
          title={t("integrations.webhooks.empty")}
          hint={t("integrations.webhooks.emptyHint")}
        />
      ) : (
        <>
          <IntegrationTable
            columns={columns}
            rows={list.items}
            rowKey={(row) => row.id}
            caption={t("integrations.webhooks.tableCaption")}
            loading={list.loading}
          />
          <IntegrationPagination
            page={list.page}
            pageCount={list.pageCount}
            count={list.count}
            pageSize={list.pageSize}
            onPage={list.setPage}
            disabled={list.loading}
          />
        </>
      )}

      {/* --- форма: сохтан ва таҳрир --- */}
      <IntegrationDialog
        open={formOpen}
        wide
        title={
          editing === null
            ? t("integrations.webhooks.createTitle")
            : t("integrations.webhooks.editTitle")
        }
        pending={formPending}
        // Хатои SSRF ба МАЙДОН меравад, на ба хатои умумӣ — вагарна маъмур
        // намедонист, кадом майдонро ислоҳ кунад.
        error={formError === null || urlReason !== "" ? null : errors.message(formError)}
        confirmLabel={t("integrations.common.action.save")}
        confirmDisabled={nameInvalid || urlInvalid || eventsInvalid}
        onConfirm={() => {
          setTouched(true);
          if (nameInvalid || urlInvalid || eventsInvalid) return;
          if (editing === null) void createMutation.mutate();
          else void updateMutation.mutate(editing);
        }}
        onCancel={() => setFormOpen(false)}
      >
        <IntegrationField
          label={t("integrations.webhooks.name")}
          htmlFor={`bhin-hook-name-${generatedId}`}
          hint={t("integrations.webhooks.nameHint")}
          required
          error={touched && nameInvalid ? t("integrations.errors.validation_error") : undefined}
        >
          {({ describedBy, invalid }) => (
            <input
              id={`bhin-hook-name-${generatedId}`}
              type="text"
              value={name}
              maxLength={120}
              autoComplete="off"
              disabled={formPending}
              aria-describedby={describedBy}
              aria-invalid={invalid || undefined}
              onChange={(event) => setName(event.target.value)}
              style={integrationControlStyle(invalid)}
            />
          )}
        </IntegrationField>

        <IntegrationField
          label={t("integrations.webhooks.url")}
          htmlFor={`bhin-hook-url-${generatedId}`}
          hint={t("integrations.webhooks.urlHint")}
          required
          error={
            urlReason !== ""
              ? errors.message(formError)
              : touched && urlInvalid
                ? t("integrations.errors.validation_error")
                : undefined
          }
        >
          {({ describedBy, invalid }) => (
            <input
              id={`bhin-hook-url-${generatedId}`}
              type="url"
              value={url}
              maxLength={2048}
              autoComplete="off"
              spellCheck={false}
              disabled={formPending}
              aria-describedby={describedBy}
              aria-invalid={invalid || undefined}
              onChange={(event) => setUrl(event.target.value)}
              style={integrationControlStyle(invalid)}
            />
          )}
        </IntegrationField>

        <IntegrationField
          label={t("integrations.webhooks.description")}
          htmlFor={`bhin-hook-desc-${generatedId}`}
        >
          {({ describedBy }) => (
            <textarea
              id={`bhin-hook-desc-${generatedId}`}
              rows={2}
              value={description}
              maxLength={255}
              disabled={formPending}
              aria-describedby={describedBy}
              onChange={(event) => setDescription(event.target.value)}
              style={integrationControlStyle(false)}
            />
          )}
        </IntegrationField>

        {eventsQuery.error !== null ? (
          <IntegrationErrorState
            compact
            message={errors.message(eventsQuery.error)}
            requestId={errors.requestId(eventsQuery.error)}
            onRetry={eventsQuery.reload}
          />
        ) : (
          <EventPicker
            events={eventsQuery.data ?? []}
            selected={events}
            disabled={formPending}
            onChange={setEvents}
            error={touched && eventsInvalid ? t("integrations.webhooks.eventRequired") : undefined}
          />
        )}

        {/* --- сарлавҳаҳои иловагӣ --- */}
        <fieldset style={{ border: 0, margin: 0, padding: 0, minWidth: 0 }}>
          <legend style={{ fontSize: 13, fontWeight: 600, padding: 0 }}>
            {t("integrations.webhooks.headers")}
          </legend>
          <p className="muted" style={{ margin: "4px 0 8px", fontSize: 12 }}>
            {t("integrations.webhooks.headersHint")}
          </p>
          <div className="stack" style={{ gap: 6 }}>
            {headerRows.map((row, index) => (
              <div key={index} className="row" style={{ gap: 6, flexWrap: "wrap" }}>
                <input
                  type="text"
                  value={row.name}
                  aria-label={t("integrations.webhooks.headerName")}
                  disabled={formPending}
                  autoComplete="off"
                  onChange={(event) =>
                    setHeaderRows((rows) =>
                      rows.map((item, cursor) =>
                        cursor === index ? { ...item, name: event.target.value } : item
                      )
                    )
                  }
                  style={{ flex: "1 1 160px" }}
                />
                <input
                  type="text"
                  value={row.value}
                  aria-label={t("integrations.webhooks.headerValue")}
                  disabled={formPending}
                  autoComplete="off"
                  onChange={(event) =>
                    setHeaderRows((rows) =>
                      rows.map((item, cursor) =>
                        cursor === index ? { ...item, value: event.target.value } : item
                      )
                    )
                  }
                  style={{ flex: "1 1 160px" }}
                />
                <Button
                  variant="secondary"
                  size="sm"
                  className="bhin-focusable"
                  disabled={formPending}
                  onClick={() => setHeaderRows((rows) => rows.filter((_, cursor) => cursor !== index))}
                >
                  {t("integrations.webhooks.removeHeader")}
                </Button>
              </div>
            ))}
            <div className="row">
              <Button
                variant="secondary"
                size="sm"
                className="bhin-focusable"
                disabled={formPending}
                onClick={() => setHeaderRows((rows) => [...rows, { name: "", value: "" }])}
              >
                {t("integrations.webhooks.addHeader")}
              </Button>
            </div>
          </div>
        </fieldset>
      </IntegrationDialog>

      {/* --- экрани сирри ЯКДАФЪАИНА --- */}
      <IntegrationSecretDialog
        secret={createdSecret}
        title={t("integrations.webhooks.secretTitle")}
        warning={t("integrations.webhooks.secretWarning")}
        label={t("integrations.webhooks.secretLabel")}
        hint={t("integrations.webhooks.secretCopyHint")}
        onClose={closeSecret}
      />

      {/* --- ротатсияи сирр --- */}
      <IntegrationDialog
        open={rotateTarget !== null}
        danger
        title={t("integrations.webhooks.rotateSecretTitle")}
        message={t("integrations.webhooks.rotateSecretMessage")}
        confirmLabel={t("integrations.webhooks.rotateSecret")}
        pending={rotateMutation.loading}
        error={rotateMutation.error === null ? null : errors.message(rotateMutation.error)}
        onConfirm={() => {
          if (rotateTarget === null) return;
          void rotateMutation.mutate(rotateTarget.id);
        }}
        onCancel={() => setRotateTarget(null)}
      >
        <p style={{ margin: 0, fontWeight: 600 }}>{rotateTarget?.name ?? EMPTY_TEXT}</p>
      </IntegrationDialog>

      {/* --- ҳазф: тасдиқ бо навиштани ном --- */}
      <IntegrationConfirmByNameDialog
        open={deleteTarget !== null}
        title={t("integrations.webhooks.deleteTitle")}
        message={t("integrations.webhooks.deleteMessage")}
        expected={deleteTarget?.name ?? ""}
        confirmLabel={t("integrations.common.action.delete")}
        pending={deleteMutation.loading}
        error={deleteMutation.error === null ? null : errors.message(deleteMutation.error)}
        onConfirm={() => {
          if (deleteTarget === null) return;
          void deleteMutation.mutate(deleteTarget.id);
        }}
        onCancel={() => setDeleteTarget(null)}
      />

      {/* --- 409: касе дигар тағйир дод --- */}
      <IntegrationConflictDialog
        error={conflict}
        onReload={() => {
          setConflict(null);
          setFormOpen(false);
          list.reload();
        }}
        onDismiss={() => setConflict(null)}
      />
    </div>
  );
}
