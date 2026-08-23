"use client";

// Саҳифаи КАЛИДҲОИ API (Phase 12).
//
// Се амали ҳаётӣ ва ҳар кадоме қоидаи худро дорад:
//
//   * СОХТАН — `Idempotency-Key`-и ҲАТМӢ + экрани сирри ЯКДАФЪАИНА;
//   * БЕКОР КАРДАН — тасдиқ бо НАВИШТАНИ НОМ (даҳ калид дар як ҷадвал,
//     номҳои монанд — «Оё мутмаинед?» ин хаторо намебандад);
//   * РОТАТСИЯ — огоҳии ошкор, ки калиди кӯҳна ФАВРАН мемирад, ва боз ҳамон
//     экрани сирр.
//
// *** СИРР ФАҚАТ ДАР ҲОЛАТИ REACT МЕМОНАД ***
// `createdSecret` ягона ҷои нигоҳдорӣ аст ва ҳангоми пӯшидани диалог ба `null`
// гузошта мешавад. Ҳеҷ `localStorage`, ҳеҷ URL, ҳеҷ `console` — ниг.
// `shared/secret.tsx` ва тести `__tests__/secret.test.tsx`.

import { useCallback, useId, useState } from "react";
import { useAuth } from "@buildhub/auth";
import type { ApiKey, IntegrationScopeDefinition } from "@buildhub/types";
import { Button, IconAdd, IconDelete } from "@buildhub/ui";
import { useLocale } from "../../../locale";
import { integrationNavTrail } from "../navigation";
import {
  API_KEY_STATUS_TONES,
  EMPTY_TEXT,
  EXT_API_BASE,
  INTEGRATION_NAMESPACES,
  IntegrationBadge,
  IntegrationConfirmByNameDialog,
  IntegrationDialog,
  IntegrationEmptyState,
  IntegrationErrorState,
  IntegrationField,
  IntegrationPageHeader,
  IntegrationPagination,
  IntegrationSecretDialog,
  IntegrationTable,
  ScopePicker,
  apiKeyCurlSample,
  dateText,
  dateTimeText,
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

interface KeyFilters {
  status: string;
  [key: string]: string;
}

const DEFAULT_FILTERS: KeyFilters = { status: "" };

export function IntegrationApiKeysView() {
  const { client } = useAuth();
  const { t, locale } = useLocale();
  const errors = useIntegrationError();
  const generatedId = useId();

  // --- каталоги доираҳо: як бор, барои формаи сохтан ---
  const scopesQuery = useIntegrationQuery<IntegrationScopeDefinition[]>(async () =>
    client.integrations.apiKeys.scopes()
  );

  const list = useIntegrationList<ApiKey, KeyFilters>({
    defaults: DEFAULT_FILTERS,
    fetch: (params) =>
      client.integrations.apiKeys.list({
        page: params.page,
        page_size: params.page_size,
        ...(params.status === "" ? {} : { status: params.status }),
      }),
  });

  // --- ҳолати формаи сохтан ---
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [scopes, setScopes] = useState<string[]>([]);
  const [touched, setTouched] = useState(false);

  /**
   * Сирри ЯКДАФЪАИНА.
   *
   * Ҳолати React ягона ҷои зиндагии он аст ва `closeSecret` онро мекушад.
   */
  const [createdSecret, setCreatedSecret] = useState<string | null>(null);

  const [revokeTarget, setRevokeTarget] = useState<ApiKey | null>(null);
  const [rotateTarget, setRotateTarget] = useState<ApiKey | null>(null);

  const resetForm = useCallback(() => {
    setName("");
    setExpiresAt("");
    setScopes([]);
    setTouched(false);
  }, []);

  const closeSecret = useCallback(() => {
    // Тоза кардани сирр аз ҳолати React — маҳз ҳамин лаҳза он аз хотираи
    // компонент мебарояд ва дигар ҳеҷ ҷо нусхаи он намемонад.
    setCreatedSecret(null);
  }, []);

  const createMutation = useIntegrationMutation(
    async () =>
      client.integrations.apiKeys.create(
        {
          name: name.trim(),
          scopes,
          ...(expiresAt === "" ? {} : { expires_at: new Date(expiresAt).toISOString() }),
        },
        // Калид ҲАТМИСТ: view `@idempotent("api_key_create")` дорад ва бе
        // сарлавҳа 400 бармегардад. Ҳар кӯшиши НАВ калиди НАВ мегирад —
        // вагарна такрори баъди хато ҳамон ҷавоби кэшшударо медод.
        newIdempotencyKey()
      ),
    {
      onSuccess: (created) => {
        setCreateOpen(false);
        resetForm();
        setCreatedSecret(created.key);
        list.reload();
      },
    }
  );

  const revokeMutation = useIntegrationMutation(
    async (id: string, reason: string) =>
      client.integrations.apiKeys.revoke(id, reason === "" ? {} : { reason }),
    {
      onSuccess: () => {
        setRevokeTarget(null);
        list.reload();
      },
    }
  );

  const rotateMutation = useIntegrationMutation(
    async (id: string) => client.integrations.apiKeys.rotate(id),
    {
      onSuccess: (created) => {
        setRotateTarget(null);
        setCreatedSecret(created.key);
        list.reload();
      },
    }
  );

  const nameInvalid = name.trim() === "";
  const scopesInvalid = scopes.length === 0;

  const columns: ReadonlyArray<IntegrationColumn<ApiKey>> = [
    {
      key: "name",
      header: t("integrations.apiKeys.name"),
      render: (row) => <span style={{ fontWeight: 600 }}>{row.name}</span>,
    },
    {
      key: "prefix",
      header: t("integrations.apiKeys.prefix"),
      render: (row) => <code style={monoStyle}>{row.prefix}</code>,
    },
    {
      key: "scopes",
      header: t("integrations.apiKeys.scopes"),
      hideOnMobile: true,
      render: (row) => (
        <span className="stack" style={{ gap: 2 }}>
          {row.scopes.map((code) => (
            <code key={code} style={monoStyle}>
              {code}
            </code>
          ))}
        </span>
      ),
    },
    {
      key: "status",
      header: t("integrations.apiKeys.status"),
      render: (row) => (
        <IntegrationBadge
          code={row.status}
          namespace={INTEGRATION_NAMESPACES.apiKeyStatus}
          toneMap={API_KEY_STATUS_TONES}
        />
      ),
    },
    {
      key: "lastUsed",
      header: t("integrations.apiKeys.lastUsed"),
      render: (row) =>
        row.last_used_at === null
          ? t("integrations.apiKeys.neverUsed")
          : dateTimeText(locale, row.last_used_at),
    },
    {
      key: "expiresAt",
      header: t("integrations.apiKeys.expiresAt"),
      hideOnMobile: true,
      render: (row) =>
        row.expires_at === null
          ? t("integrations.apiKeys.noExpiry")
          : dateText(locale, row.expires_at),
    },
    {
      key: "createdAt",
      header: t("integrations.apiKeys.createdAt"),
      hideOnMobile: true,
      render: (row) => dateText(locale, row.created_at),
    },
    {
      key: "actions",
      header: t("integrations.common.action.manage"),
      render: (row) =>
        row.status === "active" ? (
          <span className="row" style={{ gap: 6, flexWrap: "wrap" }}>
            <Button
              variant="secondary"
              size="sm"
              className="bhin-focusable"
              data-action="rotate"
              data-key={row.id}
              onClick={() => setRotateTarget(row)}
            >
              {t("integrations.apiKeys.rotate")}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="bhin-focusable"
              icon={<IconDelete size={14} />}
              data-action="revoke"
              data-key={row.id}
              onClick={() => setRevokeTarget(row)}
            >
              {t("integrations.apiKeys.revoke")}
            </Button>
          </span>
        ) : (
          <span className="muted">{EMPTY_TEXT}</span>
        ),
    },
  ];

  const fatal = list.error !== null && list.items.length === 0;

  return (
    <div className="stack" style={{ gap: 16 }}>
      <IntegrationPageHeader
        title={t("integrations.apiKeys.title")}
        subtitle={t("integrations.apiKeys.subtitle")}
        breadcrumbs={integrationNavTrail(integrationRoutes.apiKeys).map((item) => ({
          label: t(item.labelKey),
          href: item.href ?? undefined,
        }))}
        actions={
          <Button
            variant="primary"
            className="bhin-focusable"
            icon={<IconAdd size={16} />}
            data-action="create-key"
            onClick={() => {
              resetForm();
              createMutation.reset();
              setCreateOpen(true);
            }}
          >
            {t("integrations.apiKeys.create")}
          </Button>
        }
      />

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
          title={t("integrations.apiKeys.empty")}
          hint={t("integrations.apiKeys.emptyHint")}
        />
      ) : (
        <>
          <IntegrationTable
            columns={columns}
            rows={list.items}
            rowKey={(row) => row.id}
            caption={t("integrations.apiKeys.tableCaption")}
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

      {/* --- сохтани калид --- */}
      <IntegrationDialog
        open={createOpen}
        wide
        title={t("integrations.apiKeys.createTitle")}
        pending={createMutation.loading}
        error={createMutation.error === null ? null : errors.message(createMutation.error)}
        confirmLabel={t("integrations.common.action.create")}
        confirmDisabled={nameInvalid || scopesInvalid}
        onConfirm={() => {
          setTouched(true);
          if (nameInvalid || scopesInvalid) return;
          void createMutation.mutate();
        }}
        onCancel={() => {
          setCreateOpen(false);
          resetForm();
        }}
      >
        <IntegrationField
          label={t("integrations.apiKeys.name")}
          htmlFor={`bhin-key-name-${generatedId}`}
          hint={t("integrations.apiKeys.nameHint")}
          required
          error={touched && nameInvalid ? t("integrations.errors.validation_error") : undefined}
        >
          {({ describedBy, invalid }) => (
            <input
              id={`bhin-key-name-${generatedId}`}
              type="text"
              value={name}
              maxLength={120}
              autoComplete="off"
              disabled={createMutation.loading}
              aria-describedby={describedBy}
              aria-invalid={invalid || undefined}
              onChange={(event) => setName(event.target.value)}
              style={integrationControlStyle(invalid)}
            />
          )}
        </IntegrationField>

        <IntegrationField
          label={t("integrations.apiKeys.expiresAt")}
          htmlFor={`bhin-key-expires-${generatedId}`}
          hint={t("integrations.apiKeys.expiresHint")}
        >
          {({ describedBy }) => (
            <input
              id={`bhin-key-expires-${generatedId}`}
              type="date"
              value={expiresAt}
              disabled={createMutation.loading}
              aria-describedby={describedBy}
              onChange={(event) => setExpiresAt(event.target.value)}
              style={integrationControlStyle(false)}
            />
          )}
        </IntegrationField>

        {scopesQuery.error !== null ? (
          <IntegrationErrorState
            compact
            message={errors.message(scopesQuery.error)}
            requestId={errors.requestId(scopesQuery.error)}
            onRetry={scopesQuery.reload}
          />
        ) : (
          <ScopePicker
            scopes={scopesQuery.data ?? []}
            selected={scopes}
            disabled={createMutation.loading}
            onChange={setScopes}
            error={
              touched && scopesInvalid ? t("integrations.apiKeys.scopesRequired") : undefined
            }
          />
        )}
      </IntegrationDialog>

      {/* --- экрани сирри ЯКДАФЪАИНА --- */}
      <IntegrationSecretDialog
        secret={createdSecret}
        title={t("integrations.apiKeys.secretTitle")}
        warning={t("integrations.apiKeys.secretWarning")}
        label={t("integrations.apiKeys.secretLabel")}
        hint={t("integrations.apiKeys.secretCopyHint")}
        recovery={t("integrations.apiKeys.secretLost")}
        // Дар намуна ҶОЙГУЗИН меистад, на сирри воқеӣ — ниг. `shared/secret.tsx`.
        sample={{
          code: apiKeyCurlSample(EXT_API_BASE),
          label: t("integrations.apiKeys.curlTitle"),
          language: "bash",
        }}
        onClose={closeSecret}
      />

      {/* --- бекоркунӣ: тасдиқ бо НАВИШТАНИ НОМ --- */}
      <IntegrationConfirmByNameDialog
        open={revokeTarget !== null}
        title={t("integrations.apiKeys.revokeTitle")}
        message={t("integrations.apiKeys.revokeMessage")}
        expected={revokeTarget?.name ?? ""}
        withReason
        confirmLabel={t("integrations.apiKeys.revoke")}
        pending={revokeMutation.loading}
        error={revokeMutation.error === null ? null : errors.message(revokeMutation.error)}
        onConfirm={(reason) => {
          if (revokeTarget === null) return;
          void revokeMutation.mutate(revokeTarget.id, reason);
        }}
        onCancel={() => setRevokeTarget(null)}
      />

      {/* --- ротатсия --- */}
      <IntegrationDialog
        open={rotateTarget !== null}
        danger
        title={t("integrations.apiKeys.rotateTitle")}
        message={t("integrations.apiKeys.rotateMessage")}
        confirmLabel={t("integrations.apiKeys.rotateConfirm")}
        pending={rotateMutation.loading}
        error={rotateMutation.error === null ? null : errors.message(rotateMutation.error)}
        onConfirm={() => {
          if (rotateTarget === null) return;
          void rotateMutation.mutate(rotateTarget.id);
        }}
        onCancel={() => setRotateTarget(null)}
      >
        <p style={{ margin: 0, fontWeight: 600 }}>{rotateTarget?.name}</p>
        <code style={monoStyle}>{rotateTarget?.prefix}</code>
      </IntegrationDialog>
    </div>
  );
}
