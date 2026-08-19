"use client";

// Рӯйхати job-ҳои содирот бо боргирии ХУСУСӢ.
//
// Сервер танҳо job-ҳои ХУДИ корбарро медиҳад (`created_by=request.user`),
// бинобар ин ин ҷо ҳеҷ филтри «соҳиб» нест ва набояд бошад.
//
// *** ЧАРО ТУГМАИ БОРГИРӢ, НА ИСТИНОДИ ОДДӢ ***
// Файл ХУСУСӢ аст ва истиноди доимӣ надорад: ҳар боргирӣ имзои НАВи кӯтоҳумр
// мехоҳад (`POST /crm/exports/{id}/download-url/`) ва дар audit сабт мешавад.
// `<a href>` ин корро карда наметавонад ва URL-и имзошуда набояд дар DOM монад.
//
// *** МӮҲЛАТ ***
// Баъди `expires_at` сервер 410 `export_expired` медиҳад ва файл нест мешавад.
// UI ҳамон ҳисобро мекунад ва тугмаро пеш аз дархост мебандад — вагарна корбар
// хатои норавшан мегирифт.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@buildhub/auth";
import {
  CRM_EXPORT_STATUSES,
  CRM_EXPORT_TARGETS,
  type CrmExportJob,
  type UUID,
} from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  CrmDataTable,
  CrmDateTime,
  CrmFilters,
  CrmPagination,
  CrmStatusBadge,
  formatFileSize,
  intlLocale,
  useCrmError,
  useCrmList,
  useCrmMutation,
  type CrmColumn,
} from "../shared";
import { openCrmDownloadUrl } from "../attachments";
import { isExportExpired, isExportStatus, isExportTarget } from "./gates";

/** Пешфарзи филтрҳо — объекти сатҳи МОДУЛ (талаботи `useCrmList`). */
const FILTER_DEFAULTS = { status: "", target: "" };

/** Оҳанги нишонаи ҳолат — танҳо ранг. */
const STATUS_TONE: Readonly<Record<string, "success" | "danger" | "warning" | "info" | "muted">> = {
  pending: "info",
  processing: "warning",
  completed: "success",
  failed: "danger",
  expired: "muted",
};

export interface CrmExportHistoryProps {
  /**
   * Ҳар тағйири ин рақам рӯйхатро аз нав мехонад.
   *
   * Волид онро баъди сохтани job зиёд мекунад. Рақам (на объект) қасдан аст:
   * вобастагии `useEffect` бояд ибтидоӣ бошад.
   */
  refreshToken?: number;
}

export function CrmExportHistory({ refreshToken = 0 }: CrmExportHistoryProps) {
  const { t, locale } = useLocale();
  const { client } = useAuth();
  const { message } = useCrmError();
  const [expiredNotice, setExpiredNotice] = useState<UUID | null>(null);

  const list = useCrmList<CrmExportJob, typeof FILTER_DEFAULTS>({
    defaults: FILTER_DEFAULTS,
    fetch: (params) =>
      client.crm.exports.list({
        page: params.page,
        page_size: params.page_size,
        // Сатри холӣ ва қимати ношинос маънои «филтр нест» доранд.
        status: isExportStatus(params.status) ? params.status : undefined,
        target: isExportTarget(params.target) ? params.target : undefined,
      }),
  });

  const { reload, setFilters, clearFilters } = list;

  // Рӯйхат баъди сохтани job-и нав бояд тоза шавад. Қимати ИБТИДОИИ токен
  // хониши иловагӣ намедиҳад — `useCrmList` аллакай худаш як бор мехонад.
  const seenToken = useRef(refreshToken);
  useEffect(() => {
    if (refreshToken === seenToken.current) return;
    seenToken.current = refreshToken;
    reload();
  }, [refreshToken, reload]);

  const download = useCrmMutation((id: UUID) => client.crm.exports.downloadUrl(id), {
    onSuccess: (result) => openCrmDownloadUrl(result.url),
  });
  const startDownload = download.mutate;
  const downloading = download.loading;

  const requestDownload = useCallback(
    (row: CrmExportJob) => {
      if (isExportExpired(row.expires_at)) {
        // Дархост бефоида аст — сервер 410 медиҳад ва файл аллакай нест.
        setExpiredNotice(row.id);
        return;
      }
      setExpiredNotice(null);
      void startDownload(row.id);
    },
    [startDownload]
  );

  const activeFilterCount = [list.filters.status, list.filters.target].filter(
    (value) => value !== ""
  ).length;

  const columns = useMemo<ReadonlyArray<CrmColumn<CrmExportJob>>>(
    () => [
      {
        key: "target",
        header: t("crm.imports.export.target"),
        render: (row) => (
          <span className="stack" style={{ gap: 2 }}>
            <span style={{ fontWeight: 600 }}>{t(`crm.imports.export.target.${row.target}`)}</span>
            <span className="muted" style={{ fontSize: 12 }}>
              {t(`crm.imports.export.format.${row.format}`)}
            </span>
          </span>
        ),
      },
      {
        key: "status",
        header: t("crm.imports.export.status"),
        render: (row) => (
          <CrmStatusBadge
            label={t(`crm.imports.export.status.${row.status}`)}
            tone={STATUS_TONE[row.status] ?? "neutral"}
            code={row.status}
            title={row.error_note === "" ? undefined : row.error_note}
          />
        ),
      },
      {
        key: "row_count",
        header: t("crm.imports.export.rows"),
        align: "end",
        hideOnMobile: true,
        render: (row) => row.row_count,
      },
      {
        key: "result",
        header: t("crm.imports.export.fileName"),
        hideOnMobile: true,
        render: (row) =>
          row.result_filename === null ? (
            <span className="muted">{t("crm.common.notSet")}</span>
          ) : (
            <span className="stack" style={{ gap: 2 }}>
              <span>{row.result_filename}</span>
              {row.result_size === null ? null : (
                <span className="muted" style={{ fontSize: 12 }}>
                  {formatFileSize(row.result_size, intlLocale(locale))}
                </span>
              )}
            </span>
          ),
      },
      {
        key: "expires_at",
        header: t("crm.imports.export.expiresAt"),
        hideOnMobile: true,
        render: (row) => <CrmDateTime value={row.expires_at} />,
      },
      {
        key: "actions",
        header: t("crm.common.actions"),
        align: "end",
        render: (row) => {
          const expired = row.status === "expired" || isExportExpired(row.expires_at);
          if (row.status === "failed") {
            return <span className="muted">{t("crm.imports.export.status.failed")}</span>;
          }
          if (expired) {
            return <span className="muted">{t("crm.imports.export.expiredHint")}</span>;
          }
          if (row.status !== "completed") {
            return <span className="muted">{t("crm.imports.export.notReadyHint")}</span>;
          }
          return (
            <button
              type="button"
              className="crm-focusable"
              data-testid="crm-action-download-export"
              disabled={downloading}
              onClick={() => requestDownload(row)}
            >
              {downloading ? t("crm.imports.export.downloading") : t("crm.imports.export.download")}
            </button>
          );
        },
      },
    ],
    [downloading, locale, requestDownload, t]
  );

  return (
    <section className="stack" style={{ gap: 12 }}>
      <h2 style={{ margin: 0, fontSize: 16 }}>{t("crm.imports.export.history")}</h2>
      <p className="muted" style={{ margin: 0, fontSize: 13 }}>
        {t("crm.imports.export.historyHint")} {t("crm.imports.export.privateFileHint")}
      </p>

      <CrmFilters
        activeCount={activeFilterCount}
        onClear={list.hasActiveFilters ? clearFilters : undefined}
      >
        <label className="stack" style={{ gap: 4, fontSize: 13 }}>
          <span>{t("crm.imports.export.status")}</span>
          <select
            value={list.filters.status}
            onChange={(event) => setFilters({ status: event.target.value })}
          >
            <option value="">{t("crm.common.all")}</option>
            {CRM_EXPORT_STATUSES.map((status) => (
              <option key={status} value={status}>
                {t(`crm.imports.export.status.${status}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="stack" style={{ gap: 4, fontSize: 13 }}>
          <span>{t("crm.imports.export.target")}</span>
          <select
            value={list.filters.target}
            onChange={(event) => setFilters({ target: event.target.value })}
          >
            <option value="">{t("crm.common.all")}</option>
            {CRM_EXPORT_TARGETS.map((target) => (
              <option key={target} value={target}>
                {t(`crm.imports.export.target.${target}`)}
              </option>
            ))}
          </select>
        </label>
      </CrmFilters>

      {expiredNotice === null ? null : (
        <p role="status" aria-live="polite" className="error" style={{ margin: 0 }}>
          {t("crm.imports.export.expiredHint")}
        </p>
      )}
      {download.error === null ? null : (
        <p role="alert" className="error" style={{ margin: 0 }}>
          {message(download.error)}
        </p>
      )}

      <CrmDataTable<CrmExportJob>
        columns={columns}
        rows={list.items}
        rowKey={(row) => row.id}
        caption={t("crm.imports.export.history")}
        loading={list.loading}
        error={list.error === null ? null : message(list.error)}
        onRetry={reload}
        filtered={list.hasActiveFilters}
        // *** ЧАРО МАТНИ ҲОЛАТИ ХОЛӢ БА ФИЛТР ВОБАСТА АСТ ***
        // `CrmEmptyState` сарлавҳаи ОШКОРОро аз `variant` боло мегузорад, пас
        // матни доимии «содиротро оғоз кунед» ҳангоми филтри фаъол таърихро
        // холӣ нишон медод, гарчанде танҳо ин филтр чизе намеёбад.
        emptyTitle={
          list.hasActiveFilters
            ? t("crm.imports.export.emptyFiltered")
            : t("crm.imports.export.empty")
        }
        emptyHint={
          list.hasActiveFilters
            ? t("crm.imports.export.emptyFilteredHint")
            : t("crm.imports.export.emptyHint")
        }
      />

      <CrmPagination
        page={list.page}
        pageSize={list.pageSize}
        count={list.count}
        onPageChange={list.setPage}
        onPageSizeChange={list.setPageSize}
        disabled={list.loading}
      />
    </section>
  );
}

export default CrmExportHistory;
