"use client";

// Саҳифаи ҲУҶҶАТИ API (Phase 12) — истинодии сарҳади БЕРУНӢ.
//
// *** ЧАРО ИН САҲИФА ДАР МАҲСУЛОТ АСТ, НА ДАР САЙТИ ҲУҶҶАТ ***
// Ду чизи ин ҷо ба ШИРКАТИ мушаххас вобастаанд ва дар ҳуҷҷати умумӣ буда
// наметавонанд: рӯйхати доираҳое, ки маъмур ҳангоми сохтани калид мебинад, ва
// тарзи тасдиқи имзо бо сирри ҲАМИН ширкат. Ҳамзамон корбар маҳз дар лаҳзаи
// сохтани интегратсия ин ҷост — рафтан ба сайти бегона занҷири кориро мешикаст.
//
// *** ЯГОН ДАРХОСТ БА `/api/ext/v1/` ***
// Саҳифа сарҳади беруниро ТАВСИФ мекунад. Худи он танҳо каталоги доираҳоро аз
// сарҳади ДОХИЛӢ (`GET /integrations/scopes/`) мехонад, то ҷадвал бо реестри
// ВОҚЕИИ backend мувофиқ бошад ва номи доира тарҷумаи ҳақиқӣ дошта бошад.

import { useAuth } from "@buildhub/auth";
import type { IntegrationScopeDefinition } from "@buildhub/types";
import { useLocale } from "../../../locale";
import { integrationNavTrail } from "../navigation";
import {
  CURL_SYNC_SAMPLE,
  EXT_API_BASE,
  EXT_AUTH_HEADER,
  EXT_AUTH_SCHEME,
  EXT_CURSOR_PARAM,
  EXT_DEFAULT_PAGE_SIZE,
  EXT_ENDPOINTS,
  EXT_KEY_FORMAT,
  EXT_KEY_FORMAT_TEST,
  EXT_MAX_PAGE_SIZE,
  EXT_PAGE_SIZE_PARAM,
  EXT_UPDATED_SINCE_PARAM,
  IntegrationCodeBlock,
  IntegrationErrorState,
  IntegrationLoadingState,
  IntegrationPageHeader,
  IntegrationSection,
  IntegrationTable,
  NODE_VERIFY_SAMPLE,
  PYTHON_VERIFY_SAMPLE,
  RATE_LIMIT_HEADERS,
  WEBHOOK_HEADERS,
  WEBHOOK_SIGNATURE_VERSION,
  WEBHOOK_TOLERANCE_SECONDS,
  integrationRoutes,
  monoStyle,
  scopeNameKey,
  useIntegrationError,
  useIntegrationQuery,
  type ExtEndpoint,
  type IntegrationColumn,
} from "../shared";

/** Сарлавҳаи `RateLimit-*` ва маънои он — тартиб собит аст. */
const RATE_HEADER_KEYS = [
  "integrations.docs.rateLimitLimit",
  "integrations.docs.rateLimitRemaining",
  "integrations.docs.rateLimitReset",
] as const;

/** Сарлавҳаи таҳвили webhook ва маънои он. */
const WEBHOOK_HEADER_ROWS = [
  { header: WEBHOOK_HEADERS.event, key: "integrations.docs.webhookEventHeader" },
  { header: WEBHOOK_HEADERS.delivery, key: "integrations.docs.webhookDeliveryHeader" },
  { header: WEBHOOK_HEADERS.timestamp, key: "integrations.docs.webhookTimestampHeader" },
  { header: WEBHOOK_HEADERS.signature, key: "integrations.docs.webhookSignatureHeader" },
] as const;

interface HeaderRow {
  header: string;
  meaning: string;
}

export function IntegrationDocsView() {
  const { client } = useAuth();
  const { t } = useLocale();
  const errors = useIntegrationError();

  const scopesQuery = useIntegrationQuery<IntegrationScopeDefinition[]>(async () =>
    client.integrations.apiKeys.scopes()
  );

  const scopeColumns: ReadonlyArray<IntegrationColumn<IntegrationScopeDefinition>> = [
    {
      key: "code",
      header: t("integrations.docs.scopeCode"),
      render: (row) => <code style={monoStyle}>{row.code}</code>,
    },
    {
      key: "name",
      header: t("integrations.docs.scopeName"),
      render: (row) => {
        const key = scopeNameKey(row.code);
        const label = t(key);
        return label === key ? row.code : label;
      },
    },
    {
      key: "kind",
      header: t("integrations.docs.scopeKind"),
      render: (row) =>
        row.write ? t("integrations.docs.scopeWrite") : t("integrations.docs.scopeRead"),
    },
  ];

  const endpointColumns: ReadonlyArray<IntegrationColumn<ExtEndpoint>> = [
    {
      key: "method",
      header: t("integrations.docs.endpointMethod"),
      render: (row) => <code style={monoStyle}>{row.methods.join(", ")}</code>,
    },
    {
      key: "path",
      header: t("integrations.docs.endpointPath"),
      render: (row) => (
        <code style={monoStyle}>
          {EXT_API_BASE}
          {row.path}
        </code>
      ),
    },
    {
      key: "scope",
      header: t("integrations.docs.endpointScope"),
      render: (row) => <code style={monoStyle}>{row.scope}</code>,
    },
  ];

  const headerColumns: ReadonlyArray<IntegrationColumn<HeaderRow>> = [
    {
      key: "header",
      header: t("integrations.docs.headerName"),
      render: (row) => <code style={monoStyle}>{row.header}</code>,
    },
    {
      key: "meaning",
      header: t("integrations.docs.headerMeaning"),
      render: (row) => row.meaning,
    },
  ];

  const rateRows: HeaderRow[] = RATE_LIMIT_HEADERS.map((header, index) => ({
    header,
    meaning: t(RATE_HEADER_KEYS[index] ?? RATE_HEADER_KEYS[0]),
  }));

  const webhookRows: HeaderRow[] = WEBHOOK_HEADER_ROWS.map((row) => ({
    header: row.header,
    meaning: t(row.key),
  }));

  return (
    <div className="stack" style={{ gap: 20 }}>
      <IntegrationPageHeader
        title={t("integrations.docs.title")}
        subtitle={t("integrations.docs.subtitle")}
        breadcrumbs={integrationNavTrail(integrationRoutes.docs).map((item) => ({
          label: t(item.labelKey),
          href: item.href ?? undefined,
        }))}
      />

      {/* --- сарҳад --- */}
      <IntegrationSection
        title={t("integrations.docs.baseTitle")}
        description={t("integrations.docs.baseBody")}
      >
        <p style={{ margin: 0 }}>
          {t("integrations.docs.baseUrl")}: <code style={monoStyle}>{EXT_API_BASE}</code>
        </p>
      </IntegrationSection>

      {/* --- аутентификатсия --- */}
      <IntegrationSection
        title={t("integrations.docs.authTitle")}
        description={t("integrations.docs.authBody")}
      >
        <p style={{ margin: 0 }}>
          {t("integrations.docs.authHeader")}:{" "}
          <code style={monoStyle}>
            {EXT_AUTH_HEADER}: {EXT_AUTH_SCHEME} {EXT_KEY_FORMAT}
          </code>
        </p>
        <p className="muted" style={{ margin: 0, fontSize: 13 }}>
          {t("integrations.docs.authFormat")} <code style={monoStyle}>{EXT_KEY_FORMAT_TEST}</code>
        </p>
        <p className="muted" style={{ margin: 0, fontSize: 13 }}>
          {t("integrations.docs.authErrors")}
        </p>
      </IntegrationSection>

      {/* --- доираҳо: аз реестри ВОҚЕИИ backend --- */}
      <IntegrationSection
        title={t("integrations.docs.scopesTitle")}
        description={t("integrations.docs.scopesBody")}
      >
        {scopesQuery.loading && scopesQuery.data === null ? (
          <IntegrationLoadingState rows={4} />
        ) : scopesQuery.error !== null ? (
          <IntegrationErrorState
            compact
            message={errors.message(scopesQuery.error)}
            requestId={errors.requestId(scopesQuery.error)}
            onRetry={scopesQuery.reload}
          />
        ) : (
          <IntegrationTable
            columns={scopeColumns}
            rows={scopesQuery.data ?? []}
            rowKey={(row) => row.code}
            caption={t("integrations.docs.scopesTableCaption")}
          />
        )}
      </IntegrationSection>

      {/* --- ресурсҳо --- */}
      <IntegrationSection
        title={t("integrations.docs.endpointsTitle")}
        description={t("integrations.docs.endpointsBody")}
      >
        <IntegrationTable
          columns={endpointColumns}
          rows={EXT_ENDPOINTS}
          rowKey={(row) => `${row.methods.join("-")}-${row.path}`}
          caption={t("integrations.docs.endpointsTableCaption")}
        />
      </IntegrationSection>

      {/* --- пагинатсия --- */}
      <IntegrationSection
        title={t("integrations.docs.paginationTitle")}
        description={t("integrations.docs.paginationBody")}
      >
        <ul className="stack" style={{ margin: 0, paddingLeft: 18, gap: 4, fontSize: 13 }}>
          <li>
            <code style={monoStyle}>{EXT_PAGE_SIZE_PARAM}</code> ·{" "}
            <code style={monoStyle}>{EXT_CURSOR_PARAM}</code> —{" "}
            {t("integrations.docs.paginationParams")}
          </li>
          <li>
            <code style={monoStyle}>
              {EXT_DEFAULT_PAGE_SIZE} / {EXT_MAX_PAGE_SIZE}
            </code>
          </li>
          <li>{t("integrations.docs.paginationNoCount")}</li>
        </ul>
      </IntegrationSection>

      {/* --- синхронизатсияи инкременталӣ --- */}
      <IntegrationSection
        title={t("integrations.docs.syncTitle")}
        description={t("integrations.docs.syncBody")}
      >
        <p style={{ margin: 0, fontSize: 13 }}>
          <code style={monoStyle}>{EXT_UPDATED_SINCE_PARAM}</code>
        </p>
        <p className="muted" style={{ margin: 0, fontSize: 13 }}>
          {t("integrations.docs.syncOrdering")}
        </p>
        <IntegrationCodeBlock
          code={CURL_SYNC_SAMPLE}
          label={t("integrations.docs.sampleCurl")}
          language="bash"
          testId="bhin-docs-curl"
        />
      </IntegrationSection>

      {/* --- ҳадди суръат --- */}
      <IntegrationSection
        title={t("integrations.docs.rateTitle")}
        description={t("integrations.docs.rateBody")}
      >
        <p className="muted" style={{ margin: 0, fontSize: 13 }}>
          {t("integrations.docs.rateHeaders")}
        </p>
        <IntegrationTable
          columns={headerColumns}
          rows={rateRows}
          rowKey={(row) => row.header}
          caption={t("integrations.docs.rateHeadersTableCaption")}
        />
      </IntegrationSection>

      {/* --- тасдиқи имзои webhook --- */}
      <IntegrationSection
        title={t("integrations.docs.webhookTitle")}
        description={t("integrations.docs.webhookBody")}
      >
        <IntegrationTable
          columns={headerColumns}
          rows={webhookRows}
          rowKey={(row) => row.header}
          caption={t("integrations.docs.webhookHeadersTableCaption")}
        />

        <p style={{ margin: 0, fontSize: 13 }}>
          <code style={monoStyle}>
            {WEBHOOK_HEADERS.signature}: {WEBHOOK_SIGNATURE_VERSION}=hex(hmac_sha256(secret,
            &quot;&#123;ts&#125;.&#123;body&#125;&quot;))
          </code>
        </p>
        <p style={{ margin: 0, fontSize: 13 }}>
          <code style={monoStyle}>{WEBHOOK_TOLERANCE_SECONDS}s</code>
        </p>

        <h3 style={{ margin: "8px 0 0", fontSize: 14 }}>
          {t("integrations.docs.webhookSteps")}
        </h3>
        <ol className="stack" style={{ margin: 0, paddingLeft: 18, gap: 4, fontSize: 13 }}>
          <li>{t("integrations.docs.webhookStep1")}</li>
          <li>{t("integrations.docs.webhookStep2")}</li>
          <li>{t("integrations.docs.webhookStep3")}</li>
        </ol>

        <IntegrationCodeBlock
          code={PYTHON_VERIFY_SAMPLE}
          label={t("integrations.docs.samplePython")}
          language="python"
          testId="bhin-docs-python"
        />
        <IntegrationCodeBlock
          code={NODE_VERIFY_SAMPLE}
          label={t("integrations.docs.sampleNode")}
          language="javascript"
          testId="bhin-docs-node"
        />

        <p className="muted" style={{ margin: 0, fontSize: 13 }}>
          {t("integrations.docs.webhookIdempotency")}
        </p>
        <p className="muted" style={{ margin: 0, fontSize: 13 }}>
          {t("integrations.docs.webhookRetry")}
        </p>
      </IntegrationSection>
    </div>
  );
}
