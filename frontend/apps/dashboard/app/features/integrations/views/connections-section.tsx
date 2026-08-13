"use client";

// Бахши «ПАЙВАНДҲО» дар саҳифаи асосии интегратсия (Phase 12, §W2-E).
//
// *** ЧАРО БАХШ, НА САҲИФАИ ҶУДО ***
// Дар Phase 12 маҳз ДУ provider вуҷуд дорад ва ҳарду асоси кории воқеӣ доранд
// (`generic_webhook` → `WebhookEndpoint`, `rest_api_key` → `ApiKey`). Ду корт
// саҳифаи алоҳидаро сазовор нест — он як клики иловагӣ ва як менюи нав медод,
// бе ҳеҷ маълумоти нав.
//
// *** МУҲИМТАРИН ҚОИДАИ ИН ФАЙЛ: «ПАЙВАСТ ШУД»-И ДУРӮҒ МАНЪ ***
// Ҷавоб СЕ майдони ҳолат дорад ва онҳо се саволи гуногунро ҷавоб медиҳанд:
//
//   * `status`           — ҳолати ВОҚЕӢ, ки сервер ҲИСОБ мекунад;
//   * `requested_status` — НИЯТи одам (сатри худи база);
//   * `status_reason`    — чаро ҳисоб аз ният фарқ мекунад.
//
// Нишона ҲАМЕША аз `status` сохта мешавад. `connected` танҳо он гоҳ меояд, ки
// объекти пуштибони ФАЪОЛ воқеан вуҷуд дошта бошад; вагарна `error` бо сабаби
// `no_active_backing`. Агар UI `requested_status`-ро мегирифт, соҳиб «Пайваст»
// медид ва рӯзҳо интизори маълумоте мешуд, ки ҳеҷ гоҳ намеомад.
//
// Кортҳо аз КАТАЛОГ сохта мешаванд, на аз рӯйхати пайвандҳо: provider-и ҳанӯз
// пайваст нашуда низ бояд дида шавад, вагарна корбар намедонист, ки чӣ имкон
// дорад.

import { useCallback, useMemo, useState } from "react";
import { useAuth } from "@buildhub/auth";
import type { CompanyIntegration, ProviderDefinition } from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  CONNECTION_STATUS_TONES,
  EMPTY_TEXT,
  INTEGRATION_NAMESPACES,
  INTEGRATION_PERMISSIONS,
  IntegrationBadge,
  IntegrationDialog,
  IntegrationErrorState,
  IntegrationLoadingState,
  IntegrationSection,
  dateTimeText,
  integrationColors,
  monoStyle,
  newIdempotencyKey,
  panelStyle,
  providerDescriptionKey,
  providerNameKey,
  useIntegrationError,
  useIntegrationMutation,
  useIntegrationQuery,
} from "../shared";

/** Ҳолати ҳисобшуда бо нияти эълоншуда мувофиқ аст? */
function statusMatchesIntent(connection: CompanyIntegration): boolean {
  return connection.status === connection.requested_status;
}

export function IntegrationConnectionsSection() {
  const { client, hasPermission } = useAuth();
  const { t, locale } = useLocale();
  const errors = useIntegrationError();

  const canManage = hasPermission(INTEGRATION_PERMISSIONS.manage);

  const providersQuery = useIntegrationQuery<ProviderDefinition[]>(async () =>
    client.integrations.connections.providers()
  );

  const connectionsQuery = useIntegrationQuery(async () =>
    client.integrations.connections.list({ page: 1, page_size: 50 })
  );

  const [disconnectTarget, setDisconnectTarget] = useState<CompanyIntegration | null>(null);
  const [removeTarget, setRemoveTarget] = useState<CompanyIntegration | null>(null);

  const reload = useCallback(() => {
    connectionsQuery.reload();
  }, [connectionsQuery]);

  const connectMutation = useIntegrationMutation(
    async (providerCode: string) =>
      client.integrations.connections.create(
        { provider_code: providerCode },
        // `@idempotent("integration_connection_create")` бе `required=False`.
        newIdempotencyKey()
      ),
    { onSuccess: reload }
  );

  const statusMutation = useIntegrationMutation(
    async (connection: CompanyIntegration, status: "connected" | "disconnected") =>
      client.integrations.connections.update(connection.id, {
        status,
        // Версия аз ҲАМОН сатре, ки корт аз он сохта шудааст.
        expected_version: connection.row_version,
      }),
    {
      onSuccess: () => {
        setDisconnectTarget(null);
        reload();
      },
    }
  );

  const removeMutation = useIntegrationMutation(
    async (id: string) => client.integrations.connections.remove(id),
    {
      onSuccess: () => {
        setRemoveTarget(null);
        reload();
      },
    }
  );

  const byProvider = useMemo(() => {
    const map = new Map<string, CompanyIntegration>();
    for (const connection of connectionsQuery.data?.results ?? []) {
      map.set(connection.provider_code, connection);
    }
    return map;
  }, [connectionsQuery.data]);

  const writeError =
    connectMutation.error ?? statusMutation.error ?? removeMutation.error ?? null;
  const secretKeys = errors.secretLikeKeys(writeError);

  if (providersQuery.loading && providersQuery.data === null) {
    return (
      <IntegrationSection title={t("integrations.connections.title")}>
        <IntegrationLoadingState rows={3} />
      </IntegrationSection>
    );
  }

  if (providersQuery.error !== null) {
    return (
      <IntegrationSection title={t("integrations.connections.title")}>
        <IntegrationErrorState
          compact
          message={errors.message(providersQuery.error)}
          requestId={errors.requestId(providersQuery.error)}
          onRetry={providersQuery.reload}
        />
      </IntegrationSection>
    );
  }

  return (
    <IntegrationSection
      title={t("integrations.connections.title")}
      description={t("integrations.connections.subtitle")}
    >
      {/* --- хатои навишт: се ҳолати ҶУДО --- */}
      {writeError === null ? null : secretKeys.length > 0 ? (
        <IntegrationErrorState
          compact
          variant="businessRule"
          title={t("integrations.connections.secretLikeKey")}
          message={secretKeys.join(", ")}
          hint={t("integrations.connections.secretLikeKeyHint")}
          requestId={errors.requestId(writeError)}
        />
      ) : errors.isDuplicateConnection(writeError) ? (
        <IntegrationErrorState
          compact
          variant="businessRule"
          message={t("integrations.connections.duplicate")}
          requestId={errors.requestId(writeError)}
          onRetry={reload}
        />
      ) : errors.isStale(writeError) ? (
        <IntegrationErrorState
          compact
          message={t("integrations.connections.conflictMessage")}
          requestId={errors.requestId(writeError)}
          onRetry={reload}
        />
      ) : (
        <IntegrationErrorState
          compact
          message={errors.message(writeError)}
          requestId={errors.requestId(writeError)}
        />
      )}

      <div className="bhin-cards" data-testid="bhin-connections">
        {(providersQuery.data ?? []).map((provider) => {
          const connection = byProvider.get(provider.code) ?? null;
          const nameKey = providerNameKey(provider.code);
          const name = t(nameKey);
          const descriptionKey = providerDescriptionKey(provider.code);
          const description = t(descriptionKey);
          const kindKey = `${INTEGRATION_NAMESPACES.providerKind}.${provider.kind}`;
          const kindText = t(kindKey);
          const busy =
            connectMutation.loading || statusMutation.loading || removeMutation.loading;

          return (
            <section
              key={provider.code}
              data-provider={provider.code}
              data-status={connection?.status ?? "none"}
              aria-label={name === nameKey ? provider.code : name}
              className="stack"
              style={{ ...panelStyle, gap: 8, minWidth: 0 }}
            >
              <div
                className="row"
                style={{ justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}
              >
                <h3 style={{ margin: 0, fontSize: 16 }}>
                  {name === nameKey ? provider.code : name}
                </h3>
                {/*
                  Нишона ҲАМЕША аз `status`-и ҲИСОБШУДА сохта мешавад — ҳеҷ гоҳ
                  аз `requested_status`. Ниг. эзоҳи болои файл.
                */}
                {connection === null ? (
                  <IntegrationBadge
                    label={t("integrations.connections.notConnected")}
                    namespace={INTEGRATION_NAMESPACES.connectionStatus}
                    tone="neutral"
                    withDot={false}
                  />
                ) : (
                  <IntegrationBadge
                    code={connection.status}
                    namespace={INTEGRATION_NAMESPACES.connectionStatus}
                    toneMap={CONNECTION_STATUS_TONES}
                  />
                )}
              </div>

              <p className="muted" style={{ margin: 0, fontSize: 13 }}>
                {description === descriptionKey ? "" : description}
              </p>
              <p className="muted" style={{ margin: 0, fontSize: 12 }}>
                {kindText === kindKey ? provider.kind : kindText}
              </p>

              {/* --- қобилиятҳо: рӯйхати МАТНӢ, на нишонаҳои беном --- */}
              {provider.capabilities.length === 0 ? null : (
                <ul
                  className="stack"
                  style={{ margin: 0, paddingLeft: 18, gap: 2, fontSize: 12 }}
                >
                  {provider.capabilities.map((capability) => {
                    const key = `${INTEGRATION_NAMESPACES.capability}.${capability}`;
                    const label = t(key);
                    return <li key={capability}>{label === key ? capability : label}</li>;
                  })}
                </ul>
              )}

              {connection === null ? (
                <p className="muted" style={{ margin: 0, fontSize: 12 }}>
                  {t("integrations.connections.notConnectedHint")}
                </p>
              ) : (
                <>
                  {/*
                    Сабаб МАҲЗ он ҷумлаест, ки корбарро аз «чизе кор намекунад»
                    ба «ман чӣ кор кунам» мебарад.
                  */}
                  {connection.status_reason === "" ? null : (
                    <p
                      data-reason={connection.status_reason}
                      style={{ margin: 0, fontSize: 12, color: integrationColors.danger }}
                    >
                      {t(
                        `${INTEGRATION_NAMESPACES.connectionReason}.${connection.status_reason}`
                      ) ===
                      `${INTEGRATION_NAMESPACES.connectionReason}.${connection.status_reason}`
                        ? t("integrations.connectionReason.unknown")
                        : t(
                            `${INTEGRATION_NAMESPACES.connectionReason}.${connection.status_reason}`
                          )}
                    </p>
                  )}

                  {/*
                    Нияти эълоншуда танҳо он гоҳ нишон дода мешавад, ки он аз
                    ҳолати воқеӣ ФАРҚ кунад — вагарна ду сатри якхела корбарро
                    гумроҳ мекард.
                  */}
                  {statusMatchesIntent(connection) ? null : (
                    <p className="muted" style={{ margin: 0, fontSize: 12 }}>
                      {t("integrations.connections.requested")}:{" "}
                      <span data-requested={connection.requested_status} style={monoStyle}>
                        {t(
                          `${INTEGRATION_NAMESPACES.connectionStatus}.${connection.requested_status}`
                        )}
                      </span>
                    </p>
                  )}

                  <p className="muted" style={{ margin: 0, fontSize: 12 }}>
                    {t("integrations.connections.connectedAt")}:{" "}
                    {dateTimeText(locale, connection.connected_at)}
                    {connection.last_sync_at === null
                      ? null
                      : ` · ${t("integrations.connections.lastSync")}: ${dateTimeText(
                          locale,
                          connection.last_sync_at
                        )}`}
                  </p>

                  {connection.is_demo ? (
                    <IntegrationBadge
                      label={t("integrations.connections.demo")}
                      namespace={INTEGRATION_NAMESPACES.connectionStatus}
                      tone="info"
                      withDot={false}
                    />
                  ) : null}
                </>
              )}

              {canManage ? (
                <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
                  {connection === null ? (
                    <button
                      type="button"
                      className="bhin-focusable"
                      data-action="connect"
                      data-provider={provider.code}
                      disabled={busy}
                      onClick={() => void connectMutation.mutate(provider.code)}
                      style={{
                        background: integrationColors.accent,
                        borderColor: integrationColors.accent,
                        color: "#fff",
                        fontWeight: 600,
                      }}
                    >
                      {t("integrations.connections.connect")}
                    </button>
                  ) : connection.requested_status === "connected" ? (
                    <button
                      type="button"
                      className="bhin-focusable"
                      data-action="disconnect"
                      data-provider={provider.code}
                      disabled={busy}
                      onClick={() => setDisconnectTarget(connection)}
                    >
                      {t("integrations.connections.disconnect")}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="bhin-focusable"
                      data-action="reconnect"
                      data-provider={provider.code}
                      disabled={busy}
                      onClick={() => void statusMutation.mutate(connection, "connected")}
                    >
                      {t("integrations.connections.reconnect")}
                    </button>
                  )}

                  {connection === null ? null : (
                    <button
                      type="button"
                      className="bhin-focusable"
                      data-action="remove"
                      data-provider={provider.code}
                      disabled={busy}
                      onClick={() => setRemoveTarget(connection)}
                    >
                      {t("integrations.connections.remove")}
                    </button>
                  )}
                </div>
              ) : null}
            </section>
          );
        })}
      </div>

      {/* --- қатъи пайванд --- */}
      <IntegrationDialog
        open={disconnectTarget !== null}
        title={t("integrations.connections.disconnectTitle")}
        message={t("integrations.connections.disconnectMessage")}
        confirmLabel={t("integrations.connections.disconnect")}
        pending={statusMutation.loading}
        error={statusMutation.error === null ? null : errors.message(statusMutation.error)}
        onConfirm={() => {
          if (disconnectTarget === null) return;
          void statusMutation.mutate(disconnectTarget, "disconnected");
        }}
        onCancel={() => setDisconnectTarget(null)}
      >
        <p style={{ margin: 0, fontWeight: 600 }}>
          {removeTargetLabel(disconnectTarget, t)}
        </p>
      </IntegrationDialog>

      {/* --- несткунии пайванд --- */}
      <IntegrationDialog
        open={removeTarget !== null}
        danger
        title={t("integrations.connections.removeTitle")}
        message={t("integrations.connections.removeMessage")}
        confirmLabel={t("integrations.connections.remove")}
        pending={removeMutation.loading}
        error={removeMutation.error === null ? null : errors.message(removeMutation.error)}
        onConfirm={() => {
          if (removeTarget === null) return;
          void removeMutation.mutate(removeTarget.id);
        }}
        onCancel={() => setRemoveTarget(null)}
      >
        <p style={{ margin: 0, fontWeight: 600 }}>{removeTargetLabel(removeTarget, t)}</p>
      </IntegrationDialog>
    </IntegrationSection>
  );
}

/** Номи provider барои диалог; коди хом танҳо ҳамчун охирин чора. */
function removeTargetLabel(
  connection: CompanyIntegration | null,
  t: (key: string) => string
): string {
  if (connection === null) return EMPTY_TEXT;
  const key = providerNameKey(connection.provider_code);
  const label = t(key);
  return label === key ? connection.provider_code : label;
}
