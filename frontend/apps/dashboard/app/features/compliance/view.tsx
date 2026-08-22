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
// Услубҳо — inline, бе вобастагӣ ба варақаи домени дигар
// =============================================================================
//
// Саҳифа қасдан ба `useSaasSharedStyles` такя намекунад: он варақаи домени
// SaaS аст ва тағйири он набояд саҳифаи ҳуқуқии корбарро шиканад.

const CARD: React.CSSProperties = {
  border: "1px solid rgba(128,128,128,0.35)",
  borderRadius: 8,
  padding: 16,
  display: "flex",
  flexDirection: "column",
  gap: 12,
};

const NOTE: React.CSSProperties = {
  border: "1px solid rgba(200,140,0,0.5)",
  borderRadius: 6,
  padding: 10,
  fontSize: 13,
  margin: 0,
};

/*
 * Обёрткаи ҷадвал — пешгирии overflow-и УФУҚИИ САҲИФА дар экрани танг.
 *
 * `width: 100%`-и `TABLE` ҳадди БОЛОӢ нест: қуттии ҷадвал аз паҳнои
 * `min-content`-и худ (ин ҷо 396px) танг намешавад ва дар viewport-и 390px
 * тамоми ҳуҷҷатро то 425px мекашад. `overflow-x: auto` ҷадвалро ба scroll-и
 * МАҲАЛЛӢ мебандад — контент бурида намешавад, вале саҳифа дигар намелағжад.
 *
 * Ин ҳамон намунаест, ки дар `globals.css` бо номи `.table-wrap` эълон шуда;
 * ин ҷо ба сабки inline-и худи файл риоя мешавад (дар ин view `className`
 * умуман истифода намешавад).
 */
const TABLE_WRAP: React.CSSProperties = { overflowX: "auto" };

const TABLE: React.CSSProperties = { width: "100%", borderCollapse: "collapse", fontSize: 13 };
const CELL: React.CSSProperties = {
  borderBottom: "1px solid rgba(128,128,128,0.25)",
  padding: "6px 8px",
  textAlign: "left",
};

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
    <p role="note" data-testid="compliance-forbidden" style={NOTE}>
      <strong>{t("compliance.common.forbidden")}</strong>
      {" · "}
      {t("compliance.common.requiredPermission")}: <code>{code}</code>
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
    <div role="alert" data-testid={testId} style={NOTE}>
      <div>{complianceErrorMessage(locale, errorCodeOf(error))}</div>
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
        <button type="button" onClick={onRetry} style={{ marginTop: 8 }}>
          {t("compliance.common.retry")}
        </button>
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
      <p role="status" data-testid="compliance-loading">
        {t("compliance.common.loading")}
      </p>
    );
  }

  // 403-и рӯйхат маънои ГЕЙТИ саҳифаро надорад, вале агар сервер маҳз ҳаминро
  // гуфта бошад, матн бояд ҳамон рамзро нишон диҳад, на «Хатогӣ».
  if (loadError !== null) {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <h1 style={{ margin: 0, fontSize: 18 }}>{t("compliance.common.title")}</h1>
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
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <header style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        <nav aria-label={t("compliance.nav.compliance")} style={{ fontSize: 12, opacity: 0.7 }}>
          {t("compliance.nav.settings")} / {t("compliance.nav.company")} /{" "}
          {t("compliance.nav.compliance")}
        </nav>
        <h1 style={{ margin: 0, fontSize: 18 }}>{t("compliance.common.title")}</h1>
        <p style={{ margin: 0, opacity: 0.8 }}>{t("compliance.common.subtitle")}</p>
      </header>

      {actionError !== null ? (
        <ErrorNote error={actionError} testId="compliance-action-error" />
      ) : null}

      {/* =====================================================================
          СОДИРОТИ МАЪЛУМОТ
          ================================================================== */}
      <section style={CARD} aria-labelledby="compliance-exports-heading">
        <div>
          <h2 id="compliance-exports-heading" style={{ margin: 0, fontSize: 15 }}>
            {t("compliance.exports.title")}
          </h2>
          <p style={{ margin: "4px 0 0", opacity: 0.8 }}>
            {t("compliance.exports.description")}
          </p>
          {/* Қарзи ОШКОР: `get_queryset` бе ҳеҷ шарт `created_by=request.user`
              мекунад — ҳатто соҳиби ширкат job-и ҳамкорашро намебинад. */}
          <p style={{ margin: "4px 0 0", opacity: 0.7, fontSize: 12 }}>
            {t("compliance.exports.onlyOwn")}
          </p>
        </div>

        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <label htmlFor="compliance-scope">{t("compliance.exports.column.scope")}</label>
          <select
            id="compliance-scope"
            data-testid="compliance-scope"
            value={scope}
            onChange={(event) => setScope(event.target.value as ExportScope)}
          >
            <option value="user">{t("compliance.scope.self")}</option>
            {/* Доираи ШИРКАТ танҳо бо иҷозати воқеӣ пешниҳод мешавад: варианти
                ҳамеша намоён корбарро ба 403-и кафолатнок мебурд. */}
            {canExportCompany ? (
              <option value="company">{t("compliance.scope.company")}</option>
            ) : null}
          </select>
          <button
            type="button"
            data-testid="compliance-create-export"
            disabled={creating}
            onClick={() => void createExport()}
          >
            {creating ? t("compliance.exports.creating") : t("compliance.exports.create")}
          </button>
          <button type="button" data-testid="compliance-refresh" onClick={reload}>
            {t("compliance.common.refresh")}
          </button>
        </div>

        {!canExportCompany ? (
          <ForbiddenNote code={COMPLIANCE_PERMISSION_CODES.exportCompany} />
        ) : null}

        {exports.length === 0 ? (
          <div data-testid="compliance-exports-empty">
            <p style={{ margin: 0 }}>{t("compliance.exports.empty")}</p>
            <p style={{ margin: "4px 0 0", opacity: 0.7, fontSize: 12 }}>
              {t("compliance.exports.emptyHint")}
            </p>
          </div>
        ) : (
          <div style={TABLE_WRAP}>
            <table style={TABLE} data-testid="compliance-exports-table">
              <thead>
                <tr>
                  <th style={CELL}>{t("compliance.exports.column.created")}</th>
                  <th style={CELL}>{t("compliance.exports.column.scope")}</th>
                  <th style={CELL}>{t("compliance.exports.column.status")}</th>
                  <th style={CELL}>{t("compliance.exports.column.rows")}</th>
                  <th style={CELL}>{t("compliance.exports.column.expires")}</th>
                  <th style={CELL}>{t("compliance.exports.column.actions")}</th>
                </tr>
              </thead>
              <tbody>
                {exports.map((job) => (
                  <tr key={job.id} data-testid={`compliance-export-${job.id}`}>
                    <td style={CELL}>{complianceDateText(locale, job.created_at)}</td>
                    <td style={CELL}>{complianceScopeLabel(locale, job.scope)}</td>
                    <td style={CELL}>
                      {exportStatusLabel(locale, job.status)}
                      {job.truncated ? (
                        <div style={{ fontSize: 11, opacity: 0.85 }}>
                          {t("compliance.exports.truncated")}
                        </div>
                      ) : null}
                      {job.error_note !== "" ? (
                        <div style={{ fontSize: 11, opacity: 0.85 }}>
                          {t("compliance.exports.errorNote")}: {job.error_note}
                        </div>
                      ) : null}
                    </td>
                    <td style={CELL}>{job.row_count}</td>
                    <td style={CELL}>{complianceDateText(locale, job.expires_at)}</td>
                    <td style={CELL}>
                      {isExportDownloadable(job.status) ? (
                        <button
                          type="button"
                          data-testid={`compliance-download-${job.id}`}
                          disabled={downloadingId === job.id}
                          onClick={() => void download(job)}
                        >
                          {downloadingId === job.id
                            ? t("compliance.exports.downloading")
                            : t("compliance.exports.download")}
                        </button>
                      ) : (
                        // Тугмаи ҒАЙРИФАЪОЛ намесозем: матни рост фаҳмотар аст
                        // аз тугмае, ки ба 409/410 мебарад.
                        <span style={{ opacity: 0.7 }}>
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
      </section>

      {/* =====================================================================
          БАСТАНИ ҲИСОБ
          ================================================================== */}
      <section style={CARD} aria-labelledby="compliance-deletion-heading">
        <div>
          <h2 id="compliance-deletion-heading" style={{ margin: 0, fontSize: 15 }}>
            {t("compliance.deletion.title")}
          </h2>
          <p style={{ margin: "4px 0 0", opacity: 0.8 }}>
            {t("compliance.deletion.description")}
          </p>
        </div>

        {disclosure === null ? (
          <p role="note" data-testid="compliance-disclosure-missing" style={NOTE}>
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
          <div role="note" data-testid="compliance-deletion-unavailable" style={NOTE}>
            <div>{t("compliance.deletion.unavailable")}</div>
            <div style={{ marginTop: 4, opacity: 0.85 }}>
              {t("compliance.deletion.unavailableHint")}
            </div>
          </div>
        ) : null}

        {!confirmOpen ? (
          <div>
            <button
              type="button"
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
            </button>
          </div>
        ) : null}

        {confirmOpen && disclosure !== null ? (
          <div
            role="dialog"
            aria-labelledby="compliance-confirm-heading"
            data-testid="compliance-confirm"
            style={{ ...CARD, borderColor: "rgba(200,60,60,0.6)" }}
          >
            <h3 id="compliance-confirm-heading" style={{ margin: 0, fontSize: 14 }}>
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
              <p style={{ margin: 0, fontSize: 12, opacity: 0.85 }}>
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

            <label style={{ display: "flex", gap: 8, alignItems: "flex-start", fontSize: 13 }}>
              <input
                type="checkbox"
                data-testid="compliance-acknowledge"
                checked={acknowledged}
                onChange={(event) => setAcknowledged(event.target.checked)}
              />
              <span>{t("compliance.deletion.acknowledge")}</span>
            </label>

            <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 13 }}>
              <span>{t("compliance.deletion.reasonLabel")}</span>
              <textarea
                data-testid="compliance-reason"
                value={reason}
                maxLength={500}
                rows={2}
                onChange={(event) => setReason(event.target.value)}
              />
              <span style={{ fontSize: 11, opacity: 0.7 }}>
                {t("compliance.deletion.reasonOptional")}
              </span>
            </label>

            <div style={{ display: "flex", gap: 8 }}>
              <button
                type="button"
                data-testid="compliance-submit-deletion"
                // Тасдиқи НАКАРДА тугмаро мебандад: serializer бе он 400
                // медиҳад ва дархости кафолатан ноком фиристодан бемаъност.
                disabled={!acknowledged || submitting}
                onClick={() => void submitDeletion()}
              >
                {submitting
                  ? t("compliance.deletion.requesting")
                  : t("compliance.deletion.submit")}
              </button>
              <button
                type="button"
                data-testid="compliance-abort-deletion"
                onClick={() => {
                  setConfirmOpen(false);
                  setAcknowledged(false);
                }}
              >
                {t("compliance.deletion.abort")}
              </button>
            </div>
          </div>
        ) : null}

        {deletions.length === 0 ? (
          <div data-testid="compliance-deletions-empty">
            <p style={{ margin: 0 }}>{t("compliance.deletion.empty")}</p>
            <p style={{ margin: "4px 0 0", opacity: 0.7, fontSize: 12 }}>
              {t("compliance.deletion.emptyHint")}
            </p>
          </div>
        ) : (
          <div style={TABLE_WRAP}>
            <table style={TABLE} data-testid="compliance-deletions-table">
              <thead>
                <tr>
                  <th style={CELL}>{t("compliance.deletion.column.created")}</th>
                  <th style={CELL}>{t("compliance.deletion.column.scope")}</th>
                  <th style={CELL}>{t("compliance.deletion.column.status")}</th>
                  <th style={CELL}>{t("compliance.deletion.column.planned")}</th>
                  <th style={CELL}>{t("compliance.deletion.column.actions")}</th>
                </tr>
              </thead>
              <tbody>
                {deletions.map((row) => (
                  <tr key={row.id} data-testid={`compliance-deletion-${row.id}`}>
                    <td style={CELL}>{complianceDateText(locale, row.created_at)}</td>
                    <td style={CELL}>{complianceScopeLabel(locale, row.scope)}</td>
                    <td style={CELL}>
                      {deletionStatusLabel(locale, row.status)}
                      {/* ==========================================================
                          ГЕЙТИ ҲАҚИҚАТ — ниг. сарлавҳаи файл, қоидаи 1.
                          ========================================================= */}
                      {deletionExecutionIsProven(row) ? (
                        <div
                          data-testid={`compliance-proven-${row.id}`}
                          style={{ fontSize: 11, opacity: 0.85 }}
                        >
                          {t("compliance.deletion.executionProven")}
                        </div>
                      ) : (
                        <div
                          data-testid={`compliance-unproven-${row.id}`}
                          style={{ fontSize: 11, opacity: 0.85 }}
                        >
                          {row.status === "pending"
                            ? t("compliance.deletion.notExecutedYet")
                            : t("compliance.deletion.executionUnproven")}
                        </div>
                      )}
                    </td>
                    <td style={CELL}>
                      {complianceDateText(locale, row.execute_after)}
                      <div style={{ fontSize: 11, opacity: 0.75 }}>
                        {t("compliance.deletion.plannedHint")}
                      </div>
                    </td>
                    <td style={CELL}>
                      {isDeletionCancellable(row.status) ? (
                        <button
                          type="button"
                          data-testid={`compliance-cancel-${row.id}`}
                          disabled={cancellingId === row.id}
                          onClick={() => void cancelDeletion(row)}
                        >
                          {cancellingId === row.id
                            ? t("compliance.deletion.cancelling")
                            : t("compliance.deletion.cancelRequest")}
                        </button>
                      ) : (
                        <span style={{ opacity: 0.7 }}>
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
      </section>
    </div>
  );
}
