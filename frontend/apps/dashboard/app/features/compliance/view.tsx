"use client";

// САҲИФАИ МАРКАЗИ РИОЯИ ҚОНУН (Phase 17) — сатҳи ҲАДДИ АҚАЛИ КОРӢ.
//
// =============================================================================
// ЧАРО ИН САҲИФА ВУҶУД ДОРАД
// =============================================================================
//
// `apps/compliance` пурра тайёр буд — 2803 сатр, реестри 39 dataset, роҳи
// васлшуда дар `/api/v1/compliance/**` — вале дар frontend ҲЕҶ мизоҷ вуҷуд
// надошт. Яъне ширкат воқеан маълумоти худро бароварда наметавонист ва
// ҳисобашро баста наметавонист, ҳол он ки backend ҳарду қобилиятро эълон
// мекард. Ин саҳифа маҳз ҳамон фосиларо мебандад.
//
// =============================================================================
// ДУ ҚОИДАИ ҲАТМИИ ИН ФАЙЛ
// =============================================================================
//
// 1. **Ҳеҷ ваъдаи иҷрои несткунӣ.** Backend дархостро бо
//    `execute_after = now + 30 рӯз` қабул мекунад, вале иҷрокунандаи он
//    (`apps/compliance/tasks.py`) пушти `COMPLIANCE_DELETION_ENABLED` меистад,
//    ки дар `config/settings/base.py` ПЕШФАРЗ ХОМӮШ аст. Аз ин рӯ ҳолати
//    `pending` ошкоро мегӯяд «ҳанӯз ҳеҷ чиз тағйир наёфтааст», ва матни
//    «иҷро шуд» ТАНҲО он вақт пайдо мешавад, ки сервер ХУДАШ ҳолати
//    `completed`-ро гузошта бошад (`deletionExecutionIsProven`).
//
// 2. **Ҳеҷ тахмини иҷозат.** Рамзҳо аз `COMPLIANCE_PERMISSIONS`-и
//    `@buildhub/types` (нусхаи реестри `apps/permissions/constants.py`)
//    меоянд, ва доштани онҳо аз `me.permissions`-и СЕРВЕР хонда мешавад.
//    Амали ХУДӢ ҳеҷ иҷозат намехоҳад — саҳифа онро гейт намекунад.

import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@buildhub/auth";
import {
  complianceErrorMessage,
  complianceScopeLabel,
  deletionStatusLabel,
  exportStatusLabel,
} from "@buildhub/i18n";
import type {
  AccountDeletionRequest,
  DataExportJob,
  DeletionDisclosure,
  ExportScope,
} from "@buildhub/types";
import {
  deletionExecutionIsProven,
  isDeletionCancellable,
  isExportDownloadable,
  isExportInFlight,
  retainedEntries,
} from "@buildhub/types";
import {
  Badge,
  Button,
  EmptyState,
  IconDownload,
  IconInbox,
  IconRefresh,
  PageHeader,
  Panel,
  bhColors,
  bhRadius,
  moduleCss,
  useInjectedStyles,
} from "@buildhub/ui";
import { useLocale } from "../../locale";
import {
  COMPLIANCE_PERMISSION_CODES,
  EMPTY_TEXT,
  complianceDateText,
  errorCodeOf,
  errorRequestId,
  isPermissionError,
  newComplianceIdempotencyKey,
  requiredPermissionOf,
} from "./constants";

// =============================================================================
// Услубҳо — варақаи ХУДИ модул (`bhcp-`), на варақаи домени SaaS
// =============================================================================
//
// Саҳифа қасдан ба `useSaasSharedStyles` такя намекунад: он варақаи домени
// SaaS аст ва тағйири он набояд саҳифаи ҳуқуқии корбарро шиканад. Қоидаҳои
// умумӣ (ҷадвал → корт дар экрани танг, скелет) аз `moduleCss` меоянд.

const COMPLIANCE_STYLE_ELEMENT_ID = "compliance-shared-styles";
const COMPLIANCE_CSS = `${moduleCss("bhcp")}
.bhcp-note { margin: 0; border: 1px solid ${bhColors.border}; border-left: 3px solid ${bhColors.warning}; border-radius: ${bhRadius.lg}px; background: ${bhColors.surface}; padding: 10px 14px; font-size: 13px; color: ${bhColors.text}; display: grid; gap: 4px; }
.bhcp-note[data-kind="danger"] { border-left-color: ${bhColors.danger}; }
.bhcp-note code { word-break: break-all; }
.bhcp-sub { font-size: 11px; color: ${bhColors.textMuted}; margin-top: 2px; }
`;

function useComplianceStyles(): void {
  useInjectedStyles(COMPLIANCE_STYLE_ELEMENT_ID, COMPLIANCE_CSS);
}

const TITLE: React.CSSProperties = { margin: 0, fontSize: 15, fontWeight: 600 };
const MUTED: React.CSSProperties = { margin: 0, fontSize: 13, color: bhColors.textMuted };

/** Тамғаи ячейка барои намуди КОРТӢ (≤720px); дар миз пинҳон аст. */
function CellLabel({ children }: { children: string }): React.JSX.Element {
  return (
    <span className="bhcp-cell-label" aria-hidden="true">
      {children}
    </span>
  );
}

// =============================================================================
// Ҳолатҳои муштарак
// =============================================================================

/**
 * Ҳолати «иҷозат нест» ҲАМЕША рамзи лозимиро нишон медиҳад.
 *
 * «Дастрасӣ манъ»-и бе ном корбарро водор мекард ҳамаашро аз дастгирӣ пурсад;
 * ҳоло вай маҳз ҳамон як рамзро мебинад ва аз маъмур маҳз ҳаминро мехоҳад.
 */
function ForbiddenNote({ code }: { code: string }): React.JSX.Element {
  const { t } = useLocale();
  return (
    <p role="note" data-testid="compliance-forbidden" className="bhcp-note">
      <span>
        <strong>{t("compliance.common.forbidden")}</strong>
        {" · "}
        {t("compliance.common.requiredPermission")}: <code>{code}</code>
      </span>
    </p>
  );
}

function ErrorNote({
  error,
  onRetry,
  testId,
}: {
  error: unknown;
  onRetry?: () => void;
  testId: string;
}): React.JSX.Element {
  const { locale, t } = useLocale();
  const requestId = errorRequestId(error);
  const required = requiredPermissionOf(error);

  return (
    <div role="alert" data-testid={testId} className="bhcp-note" data-kind="danger">
      <div style={{ fontWeight: 600 }}>{complianceErrorMessage(locale, errorCodeOf(error))}</div>
      {required !== null ? (
        <div>
          {t("compliance.common.requiredPermission")}: <code>{required}</code>
        </div>
      ) : null}
      {requestId !== null ? (
        <div>
          {t("compliance.common.requestId")}: <code>{requestId}</code>
        </div>
      ) : null}
      {onRetry !== undefined ? (
        <div style={{ marginTop: 6 }}>
          <Button variant="secondary" size="sm" onClick={onRetry}>
            {t("compliance.common.retry")}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

// =============================================================================
// Компоненти асосӣ
// =============================================================================

export function ComplianceView(): React.JSX.Element {
  const { client, hasPermission } = useAuth();
  const { locale, t } = useLocale();
  useComplianceStyles();

  const [exportRows, setExportRows] = useState<DataExportJob[] | null>(null);
  const [deletionRows, setDeletionRows] = useState<AccountDeletionRequest[] | null>(null);
  const [disclosure, setDisclosure] = useState<DeletionDisclosure | null>(null);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [actionError, setActionError] = useState<unknown>(null);

  const [creating, setCreating] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [scope, setScope] = useState<ExportScope>("user");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [acknowledged, setAcknowledged] = useState(false);
  const [reason, setReason] = useState("");
  const [reloadToken, setReloadToken] = useState(0);

  const canExportCompany = hasPermission(COMPLIANCE_PERMISSION_CODES.exportCompany);

  /**
   * Қулфи submit-и дукарата дар `ref`, на дар `state`.
   *
   * `state` дар ҳамон tick навсозӣ намешавад ва ду клики тез ду job-и якхела
   * месохт. Калиди идемпотентӣ такрори ШАБАКАВӢ-ро мебандад, вале ду клик ду
   * калиди ҶУДО медиҳад — яъне қулф ҳамоно лозим аст.
   */
  const busyRef = useRef(false);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [exportPage, deletionPage] = await Promise.all([
        client.compliance.exports.list({ page_size: 20 }),
        client.compliance.deletions.list({ page_size: 20 }),
      ]);
      setExportRows(exportPage.results);
      setDeletionRows(deletionPage.results);
    } catch (error) {
      setLoadError(error);
      setExportRows(null);
      setDeletionRows(null);
    } finally {
      setLoading(false);
    }

    // Ошкорнома ҶУДО бор мешавад ва хатои он саҳифаро НАМЕШИКАНАД: рӯйхатҳо
    // бе он ҳам маъно доранд. Вале бе ошкорнома тугмаи несткунӣ КУШОДА
    // намешавад — ниг. `openConfirm`.
    try {
      setDisclosure(await client.compliance.deletions.disclosure());
    } catch {
      setDisclosure(null);
    }
  }, [client]);

  useEffect(() => {
    void load();
  }, [load, reloadToken]);

  const reload = useCallback(() => setReloadToken((token) => token + 1), []);

  // --- содирот ---------------------------------------------------------------
  const createExport = useCallback(async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setCreating(true);
    setActionError(null);
    try {
      await client.compliance.exports.create(
        // `subject_user_id` фиристода НАМЕШАВАД: холӣ будани он маънои
        // «маълумоти ХУДИ ман»-ро дорад ва маҳз ҳамон ҳолатест, ки ҳеҷ
        // иҷозат намехоҳад.
        { scope },
        newComplianceIdempotencyKey()
      );
      reload();
    } catch (error) {
      setActionError(error);
    } finally {
      busyRef.current = false;
      setCreating(false);
    }
  }, [client, reload, scope]);

  const download = useCallback(
    async (job: DataExportJob) => {
      if (busyRef.current) return;
      busyRef.current = true;
      setDownloadingId(job.id);
      setActionError(null);
      try {
        // URL кэш КАРДА НАМЕШАВАД: он имзошуда ва кӯтоҳумр аст ва истиноди
        // «кӯҳна» маҳз он ҷоест, ки корбар 403-и нофаҳмо мебинад.
        const link = await client.compliance.exports.downloadUrl(
          job.id,
          newComplianceIdempotencyKey()
        );
        window.open(link.url, "_blank", "noopener,noreferrer");
      } catch (error) {
        setActionError(error);
      } finally {
        busyRef.current = false;
        setDownloadingId(null);
      }
    },
    [client]
  );

  // --- несткунӣ --------------------------------------------------------------
  const submitDeletion = useCallback(async () => {
    if (busyRef.current || !acknowledged || disclosure === null) return;
    busyRef.current = true;
    setSubmitting(true);
    setActionError(null);
    try {
      await client.compliance.deletions.create(
        {
          scope: "user",
          reason,
          // Аз амали ВОҚЕИИ корбар меояд — сахт `true` навиштани он тасдиқро
          // ба расмияти холӣ табдил медод.
          acknowledge_effect: acknowledged,
        },
        newComplianceIdempotencyKey()
      );
      setConfirmOpen(false);
      setAcknowledged(false);
      setReason("");
      reload();
    } catch (error) {
      setActionError(error);
    } finally {
      busyRef.current = false;
      setSubmitting(false);
    }
  }, [acknowledged, client, disclosure, reason, reload]);

  const cancelDeletion = useCallback(
    async (row: AccountDeletionRequest) => {
      if (busyRef.current) return;
      busyRef.current = true;
      setCancellingId(row.id);
      setActionError(null);
      try {
        await client.compliance.deletions.cancel(row.id, newComplianceIdempotencyKey());
        reload();
      } catch (error) {
        setActionError(error);
      } finally {
        busyRef.current = false;
        setCancellingId(null);
      }
    },
    [client, reload]
  );

  // ---------------------------------------------------------------------------
  if (loading) {
    return (
      <p role="status" data-testid="compliance-loading" style={MUTED}>
        {t("compliance.common.loading")}
      </p>
    );
  }

  // 403-и рӯйхат маънои ГЕЙТИ саҳифаро надорад, вале агар сервер маҳз ҳаминро
  // гуфта бошад, матн бояд ҳамон рамзро нишон диҳад, на «Хатогӣ».
  if (loadError !== null) {
    return (
      <div className="stack" style={{ gap: 16 }}>
        <PageHeader title={t("compliance.common.title")} />
        {isPermissionError(loadError) ? (
          <ForbiddenNote code={requiredPermissionOf(loadError) ?? "compliance"} />
        ) : null}
        <ErrorNote error={loadError} onRetry={reload} testId="compliance-load-error" />
      </div>
    );
  }

  const exports = exportRows ?? [];
  const deletions = deletionRows ?? [];

  return (
    <div className="stack" style={{ gap: 16 }}>
      <PageHeader
        title={t("compliance.common.title")}
        subtitle={t("compliance.common.subtitle")}
        breadcrumbLabel={t("compliance.nav.compliance")}
        // Зинаҳо БЕ истинод — ҳамон матни пешина, ҳеҷ роҳи нав.
        breadcrumbs={[
          { label: t("compliance.nav.settings") },
          { label: t("compliance.nav.company") },
          { label: t("compliance.nav.compliance") },
        ]}
      />

      {actionError !== null ? (
        <ErrorNote error={actionError} testId="compliance-action-error" />
      ) : null}

      {/* =====================================================================
          СОДИРОТИ МАЪЛУМОТ
          ================================================================== */}
      <Panel as="section" aria-labelledby="compliance-exports-heading" style={{ display: "grid", gap: 14 }}>
        <div className="stack" style={{ gap: 4 }}>
          <h2 id="compliance-exports-heading" style={TITLE}>
            {t("compliance.exports.title")}
          </h2>
          <p style={MUTED}>{t("compliance.exports.description")}</p>
          {/* Қарзи ОШКОР: `get_queryset` бе ҳеҷ шарт `created_by=request.user`
              мекунад — ҳатто соҳиби ширкат job-и ҳамкорашро намебинад. */}
          <p style={{ ...MUTED, fontSize: 12 }}>{t("compliance.exports.onlyOwn")}</p>
        </div>

        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <label htmlFor="compliance-scope" style={{ fontSize: 13, fontWeight: 600 }}>
            {t("compliance.exports.column.scope")}
          </label>
          <select
            id="compliance-scope"
            data-testid="compliance-scope"
            value={scope}
            style={{ width: "auto", minWidth: 180 }}
            onChange={(event) => setScope(event.target.value as ExportScope)}
          >
            <option value="user">{t("compliance.scope.self")}</option>
            {/* Доираи ШИРКАТ танҳо бо иҷозати воқеӣ пешниҳод мешавад: варианти
                ҳамеша намоён корбарро ба 403-и кафолатнок мебурд. */}
            {canExportCompany ? (
              <option value="company">{t("compliance.scope.company")}</option>
            ) : null}
          </select>
          <Button
            variant="primary"
            data-testid="compliance-create-export"
            disabled={creating}
            onClick={() => void createExport()}
          >
            {creating ? t("compliance.exports.creating") : t("compliance.exports.create")}
          </Button>
          <Button
            variant="ghost"
            icon={<IconRefresh size={16} />}
            data-testid="compliance-refresh"
            onClick={reload}
          >
            {t("compliance.common.refresh")}
          </Button>
        </div>

        {!canExportCompany ? (
          <ForbiddenNote code={COMPLIANCE_PERMISSION_CODES.exportCompany} />
        ) : null}

        {exports.length === 0 ? (
          <div data-testid="compliance-exports-empty">
            <EmptyState
              compact
              icon={<IconInbox size={22} />}
              title={t("compliance.exports.empty")}
              hint={t("compliance.exports.emptyHint")}
            />
          </div>
        ) : (
          <div className="bhcp-table-wrap">
            <table className="bhcp-table" data-testid="compliance-exports-table">
              <thead>
                <tr>
                  <th scope="col">{t("compliance.exports.column.created")}</th>
                  <th scope="col">{t("compliance.exports.column.scope")}</th>
                  <th scope="col">{t("compliance.exports.column.status")}</th>
                  <th scope="col" data-numeric="1">{t("compliance.exports.column.rows")}</th>
                  <th scope="col">{t("compliance.exports.column.expires")}</th>
                  <th scope="col">{t("compliance.exports.column.actions")}</th>
                </tr>
              </thead>
              <tbody>
                {exports.map((job) => (
                  <tr key={job.id} data-testid={`compliance-export-${job.id}`}>
                    <td>
                      <CellLabel>{t("compliance.exports.column.created")}</CellLabel>
                      <span>{complianceDateText(locale, job.created_at)}</span>
                    </td>
                    <td>
                      <CellLabel>{t("compliance.exports.column.scope")}</CellLabel>
                      <span>{complianceScopeLabel(locale, job.scope)}</span>
                    </td>
                    <td>
                      <CellLabel>{t("compliance.exports.column.status")}</CellLabel>
                      <span>
                        <Badge
                          tone={
                            isExportDownloadable(job.status)
                              ? "success"
                              : isExportInFlight(job.status)
                                ? "info"
                                : "neutral"
                          }
                          withDot
                        >
                          {exportStatusLabel(locale, job.status)}
                        </Badge>
                        {job.truncated ? (
                          <div className="bhcp-sub">{t("compliance.exports.truncated")}</div>
                        ) : null}
                        {job.error_note !== "" ? (
                          <div className="bhcp-sub">
                            {t("compliance.exports.errorNote")}: {job.error_note}
                          </div>
                        ) : null}
                      </span>
                    </td>
                    <td data-numeric="1">
                      <CellLabel>{t("compliance.exports.column.rows")}</CellLabel>
                      <span>{job.row_count}</span>
                    </td>
                    <td>
                      <CellLabel>{t("compliance.exports.column.expires")}</CellLabel>
                      <span>{complianceDateText(locale, job.expires_at)}</span>
                    </td>
                    <td>
                      <CellLabel>{t("compliance.exports.column.actions")}</CellLabel>
                      {isExportDownloadable(job.status) ? (
                        <Button
                          variant="secondary"
                          size="sm"
                          icon={<IconDownload size={14} />}
                          data-testid={`compliance-download-${job.id}`}
                          disabled={downloadingId === job.id}
                          onClick={() => void download(job)}
                        >
                          {downloadingId === job.id
                            ? t("compliance.exports.downloading")
                            : t("compliance.exports.download")}
                        </Button>
                      ) : (
                        // Тугмаи ҒАЙРИФАЪОЛ намесозем: матни рост фаҳмотар аст
                        // аз тугмае, ки ба 409/410 мебарад.
                        <span style={{ color: bhColors.textMuted }}>
                          {isExportInFlight(job.status)
                            ? t("compliance.exports.inFlight")
                            : t("compliance.exports.notReady")}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {/* =====================================================================
          БАСТАНИ ҲИСОБ
          ================================================================== */}
      <Panel as="section" aria-labelledby="compliance-deletion-heading" style={{ display: "grid", gap: 14 }}>
        <div className="stack" style={{ gap: 4 }}>
          <h2 id="compliance-deletion-heading" style={TITLE}>
            {t("compliance.deletion.title")}
          </h2>
          <p style={MUTED}>{t("compliance.deletion.description")}</p>
        </div>

        {disclosure === null ? (
          <p role="note" data-testid="compliance-disclosure-missing" className="bhcp-note">
            {t("compliance.deletion.disclosureUnavailable")}
          </p>
        ) : null}

        {/* =====================================================================
            ГЕЙТИ ИҶРОКУНАНДА — `execution_enabled`
            ==================================================================
            Вақте ки байрақи `COMPLIANCE_DELETION_ENABLED` хомӯш аст, сарҳад
            `503 compliance_deletion_unavailable` медиҳад. Тугмаи фаъол дар он
            ҳолат кафолатан ба хато мебарад — ва пеш аз ислоҳи backend бадтар
            буд: `201` бо санаи 30-рӯза бармегашт ва дархост АБАДӢ дар
            `pending` мемонд. Саҳифа ҳолати ВОҚЕИРО мегӯяд ва ҳеҷ сана ваъда
            намедиҳад. */}
        {disclosure !== null && !disclosure.execution_enabled ? (
          <div role="note" data-testid="compliance-deletion-unavailable" className="bhcp-note">
            <div style={{ fontWeight: 600 }}>{t("compliance.deletion.unavailable")}</div>
            <div style={{ color: bhColors.textMuted }}>
              {t("compliance.deletion.unavailableHint")}
            </div>
          </div>
        ) : null}

        {!confirmOpen ? (
          <div>
            <Button
              variant="secondary"
              data-testid="compliance-open-deletion"
              // Ду шарт, ҳарду ҳатмӣ:
              //   * бе ошкорнома тасдиқ кушода намешавад — диалоги бе матн
              //     маҳз ҳамон ваъдаи кӯр аст, ки тамоми домен барои пешгирии
              //     он сохта шудааст;
              //   * бо иҷрокунандаи ХОМӮШ тугма умуман маъно надорад.
              disabled={disclosure === null || !disclosure.execution_enabled}
              onClick={() => setConfirmOpen(true)}
            >
              {t("compliance.deletion.request")}
            </Button>
          </div>
        ) : null}

        {confirmOpen && disclosure !== null ? (
          <div
            role="dialog"
            aria-labelledby="compliance-confirm-heading"
            data-testid="compliance-confirm"
            className="stack"
            style={{
              gap: 12,
              padding: 16,
              border: `1px solid ${bhColors.border}`,
              borderLeft: `3px solid ${bhColors.danger}`,
              borderRadius: bhRadius.lg,
              background: bhColors.surfaceMuted,
            }}
          >
            <h3 id="compliance-confirm-heading" style={TITLE}>
              {t("compliance.deletion.confirmTitle")}
            </h3>
            <p style={{ margin: 0 }}>{t("compliance.deletion.confirmIntro")}</p>

            {/* МАТНИ СЕРВЕР — айнан ҳамон ҷумлае, ки реестри иҷрокунанда
                медиҳад. Тарҷумаи маҳаллии он рӯзи тағйири реестр ба ваъдаи
                дурӯғ табдил меёфт. */}
            <p data-testid="compliance-disclosure-summary" style={{ margin: 0 }}>
              {disclosure.summary}
            </p>

            {/* `grace_days` вақте ки иҷрокунанда хомӯш аст `null` меояд —
                рақами мушаххас дар он ҳолат ваъдаи бе пушт мебуд. */}
            {disclosure.grace_days !== null ? (
              <p style={{ ...MUTED, fontSize: 12 }}>
                {t("compliance.deletion.graceLabel")}: {disclosure.grace_days}
              </p>
            ) : null}

            <div>
              <strong style={{ fontSize: 13 }}>
                {t("compliance.deletion.retainedTitle")}
              </strong>
              <ul style={{ margin: "4px 0 0", paddingLeft: 18, fontSize: 12 }}>
                {retainedEntries(disclosure).map(([key, note]) => (
                  <li key={key} data-testid={`compliance-retained-${key}`}>
                    {note}
                  </li>
                ))}
              </ul>
            </div>

            <label style={{ display: "flex", gap: 8, alignItems: "flex-start", fontSize: 14 }}>
              <input
                type="checkbox"
                data-testid="compliance-acknowledge"
                checked={acknowledged}
                onChange={(event) => setAcknowledged(event.target.checked)}
              />
              <span>{t("compliance.deletion.acknowledge")}</span>
            </label>

            <label style={{ display: "grid", gap: 6, fontSize: 13, fontWeight: 600, color: bhColors.textStrong }}>
              <span>{t("compliance.deletion.reasonLabel")}</span>
              <textarea
                data-testid="compliance-reason"
                value={reason}
                maxLength={500}
                rows={2}
                onChange={(event) => setReason(event.target.value)}
              />
              <span style={{ fontSize: 12, fontWeight: 400, color: bhColors.textMuted }}>
                {t("compliance.deletion.reasonOptional")}
              </span>
            </label>

            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <Button
                variant="danger"
                data-testid="compliance-submit-deletion"
                // Тасдиқи НАКАРДА тугмаро мебандад: serializer бе он 400
                // медиҳад ва дархости кафолатан ноком фиристодан бемаъност.
                disabled={!acknowledged || submitting}
                onClick={() => void submitDeletion()}
              >
                {submitting
                  ? t("compliance.deletion.requesting")
                  : t("compliance.deletion.submit")}
              </Button>
              <Button
                variant="secondary"
                data-testid="compliance-abort-deletion"
                onClick={() => {
                  setConfirmOpen(false);
                  setAcknowledged(false);
                }}
              >
                {t("compliance.deletion.abort")}
              </Button>
            </div>
          </div>
        ) : null}

        {deletions.length === 0 ? (
          <div data-testid="compliance-deletions-empty">
            <EmptyState
              compact
              icon={<IconInbox size={22} />}
              title={t("compliance.deletion.empty")}
              hint={t("compliance.deletion.emptyHint")}
            />
          </div>
        ) : (
          <div className="bhcp-table-wrap">
            <table className="bhcp-table" data-testid="compliance-deletions-table">
              <thead>
                <tr>
                  <th scope="col">{t("compliance.deletion.column.created")}</th>
                  <th scope="col">{t("compliance.deletion.column.scope")}</th>
                  <th scope="col">{t("compliance.deletion.column.status")}</th>
                  <th scope="col">{t("compliance.deletion.column.planned")}</th>
                  <th scope="col">{t("compliance.deletion.column.actions")}</th>
                </tr>
              </thead>
              <tbody>
                {deletions.map((row) => (
                  <tr key={row.id} data-testid={`compliance-deletion-${row.id}`}>
                    <td>
                      <CellLabel>{t("compliance.deletion.column.created")}</CellLabel>
                      <span>{complianceDateText(locale, row.created_at)}</span>
                    </td>
                    <td>
                      <CellLabel>{t("compliance.deletion.column.scope")}</CellLabel>
                      <span>{complianceScopeLabel(locale, row.scope)}</span>
                    </td>
                    <td>
                      <CellLabel>{t("compliance.deletion.column.status")}</CellLabel>
                      <span>
                        <Badge
                          tone={
                            deletionExecutionIsProven(row)
                              ? "success"
                              : row.status === "pending"
                                ? "warning"
                                : "neutral"
                          }
                          withDot
                        >
                          {deletionStatusLabel(locale, row.status)}
                        </Badge>
                        {/* ========================================================
                            ГЕЙТИ ҲАҚИҚАТ — ниг. сарлавҳаи файл, қоидаи 1.
                            ======================================================= */}
                        {deletionExecutionIsProven(row) ? (
                          <div data-testid={`compliance-proven-${row.id}`} className="bhcp-sub">
                            {t("compliance.deletion.executionProven")}
                          </div>
                        ) : (
                          <div data-testid={`compliance-unproven-${row.id}`} className="bhcp-sub">
                            {row.status === "pending"
                              ? t("compliance.deletion.notExecutedYet")
                              : t("compliance.deletion.executionUnproven")}
                          </div>
                        )}
                      </span>
                    </td>
                    <td>
                      <CellLabel>{t("compliance.deletion.column.planned")}</CellLabel>
                      <span>
                        {complianceDateText(locale, row.execute_after)}
                        <div className="bhcp-sub">{t("compliance.deletion.plannedHint")}</div>
                      </span>
                    </td>
                    <td>
                      <CellLabel>{t("compliance.deletion.column.actions")}</CellLabel>
                      {isDeletionCancellable(row.status) ? (
                        <Button
                          variant="secondary"
                          size="sm"
                          data-testid={`compliance-cancel-${row.id}`}
                          disabled={cancellingId === row.id}
                          onClick={() => void cancelDeletion(row)}
                        >
                          {cancellingId === row.id
                            ? t("compliance.deletion.cancelling")
                            : t("compliance.deletion.cancelRequest")}
                        </Button>
                      ) : (
                        <span style={{ color: bhColors.textMuted }}>
                          {row.status === "processing"
                            ? t("compliance.deletion.notCancellable")
                            : EMPTY_TEXT}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}
