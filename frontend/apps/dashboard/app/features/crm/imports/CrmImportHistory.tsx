"use client";

// Таърихи воридот — ҷадвали `GET /crm/imports/`.
//
// Ин ҶАДВАЛИ САҲИФА аст (на панели дарунӣ), бинобар ин филтрҳо дар URL
// мемонанд: `useCrmList` онҳоро ба query string менависад ва тугмаи «бозгашт»-и
// браузер, навсозии саҳифа ва фиристодани истинод ба ҳамкор дуруст кор мекунанд.
//
// Рӯйхатро худи сервер ба target-ҳои иҷозатдодашуда маҳдуд мекунад
// (`_allowed_targets`), бинобар ин ин ҷо ҳеҷ филтри иҷозат нест.

import { useCallback, useMemo } from "react";
import { useAuth } from "@buildhub/auth";
import {
  CRM_IMPORT_STATUSES,
  CRM_IMPORT_TARGETS,
  type CrmImportJob,
  type CrmImportJobListItem,
  type CrmImportStatus,
  type CrmImportTarget,
  type UUID,
} from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  CrmDataTable,
  CrmDateTime,
  CrmFilters,
  CrmPagination,
  CrmStatusBadge,
  useCrmError,
  useCrmList,
  useCrmMutation,
  type CrmColumn,
} from "../shared";

/**
 * Пешфарзи филтрҳо.
 *
 * Объект дар сатҳи МОДУЛ эълон мешавад — `useCrmList` талаб мекунад, ки он
 * дар ҳар render як хел бошад, вагарна ҳар render суроғаро аз нав менавишт.
 */
const FILTER_DEFAULTS = { status: "", target: "" };

/** Оҳанги нишонаи ҳолат — танҳо ранг, ҳеҷ маънои доменӣ. */
const STATUS_TONE: Readonly<Record<string, "success" | "danger" | "warning" | "info" | "muted">> = {
  uploaded: "info",
  validating: "info",
  ready: "info",
  processing: "warning",
  completed: "success",
  completed_with_errors: "warning",
  failed: "danger",
  cancelled: "muted",
  expired: "muted",
};

/**
 * Муҳофизҳои тип барои қимати филтр.
 *
 * Филтрҳо аз URL меоянд, яъне онҳо матни ИХТИЁРИИ корбаранд. Ба ҷои `as`
 * муҳофизи воқеӣ гузошта мешавад: `?status=hack` ба API умуман намеравад ва
 * ба ҷои хатои 400 танҳо филтри нодида мемонад.
 */
function isImportStatus(value: string): value is CrmImportStatus {
  return (CRM_IMPORT_STATUSES as readonly string[]).includes(value);
}

function isImportTarget(value: string): value is CrmImportTarget {
  return (CRM_IMPORT_TARGETS as readonly string[]).includes(value);
}

export interface CrmImportHistoryProps {
  /** Job-и кушодашуда — барои нишон додани сатри фаъол. */
  activeJobId: UUID | null;
  /** Корбар сатрро кушод; волид job-и пурраро мегирад ва ба ҷодугар медиҳад. */
  onOpen: (job: CrmImportJob) => void;
}

export function CrmImportHistory({ activeJobId, onOpen }: CrmImportHistoryProps) {
  const { t } = useLocale();
  const { client } = useAuth();
  const { message } = useCrmError();

  const list = useCrmList<CrmImportJobListItem, typeof FILTER_DEFAULTS>({
    defaults: FILTER_DEFAULTS,
    fetch: (params) =>
      client.crm.imports.list({
        page: params.page,
        page_size: params.page_size,
        // Сатри холӣ ва қимати ношинос маънои «филтр нест» доранд.
        status: isImportStatus(params.status) ? params.status : undefined,
        target: isImportTarget(params.target) ? params.target : undefined,
      }),
  });

  const activeFilterCount = [list.filters.status, list.filters.target].filter(
    (value) => value !== ""
  ).length;

  const open = useCrmMutation((id: UUID) => client.crm.imports.get(id), {
    onSuccess: (job) => onOpen(job),
  });
  const openJob = open.mutate;
  const opening = open.loading;

  const { setFilters, clearFilters } = list;

  const onStatusChange = useCallback(
    (value: string) => setFilters({ status: value }),
    [setFilters]
  );
  const onTargetChange = useCallback(
    (value: string) => setFilters({ target: value }),
    [setFilters]
  );

  const columns = useMemo<ReadonlyArray<CrmColumn<CrmImportJobListItem>>>(
    () => [
      {
        key: "original_filename",
        header: t("crm.imports.fileName"),
        render: (row) => (
          <span className="stack" style={{ gap: 2 }}>
            <span style={{ fontWeight: 600 }}>{row.original_filename}</span>
            <span className="muted" style={{ fontSize: 12 }}>
              {t(`crm.imports.target.${row.target}`)}
            </span>
          </span>
        ),
      },
      {
        key: "status",
        header: t("crm.imports.status"),
        render: (row) => (
          <CrmStatusBadge
            label={t(`crm.imports.status.${row.status}`)}
            tone={STATUS_TONE[row.status] ?? "neutral"}
            code={row.status}
          />
        ),
      },
      {
        key: "total_rows",
        header: t("crm.imports.totalRows"),
        align: "end",
        hideOnMobile: true,
        render: (row) => row.total_rows,
      },
      {
        key: "created_at",
        header: t("crm.common.createdAt"),
        sortable: true,
        hideOnMobile: true,
        render: (row) => <CrmDateTime value={row.created_at} />,
      },
      {
        key: "actions",
        header: t("crm.common.actions"),
        align: "end",
        render: (row) => (
          <button
            type="button"
            className="crm-focusable"
            disabled={opening}
            aria-current={row.id === activeJobId ? "true" : undefined}
            onClick={() => void openJob(row.id)}
          >
            {t("crm.imports.openJob")}
          </button>
        ),
      },
    ],
    [activeJobId, openJob, opening, t]
  );

  return (
    <section className="stack" style={{ gap: 12 }}>
      <h2 style={{ margin: 0, fontSize: 16 }}>{t("crm.imports.history")}</h2>

      <CrmFilters
        activeCount={activeFilterCount}
        onClear={list.hasActiveFilters ? clearFilters : undefined}
      >
        <label className="stack" style={{ gap: 4, fontSize: 13 }}>
          <span>{t("crm.imports.status")}</span>
          <select value={list.filters.status} onChange={(event) => onStatusChange(event.target.value)}>
            <option value="">{t("crm.common.all")}</option>
            {CRM_IMPORT_STATUSES.map((status) => (
              <option key={status} value={status}>
                {t(`crm.imports.status.${status}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="stack" style={{ gap: 4, fontSize: 13 }}>
          <span>{t("crm.imports.target")}</span>
          <select value={list.filters.target} onChange={(event) => onTargetChange(event.target.value)}>
            <option value="">{t("crm.common.all")}</option>
            {CRM_IMPORT_TARGETS.map((target) => (
              <option key={target} value={target}>
                {t(`crm.imports.target.${target}`)}
              </option>
            ))}
          </select>
        </label>
      </CrmFilters>

      {open.error === null ? null : (
        <p role="alert" className="error" style={{ margin: 0 }}>
          {message(open.error)}
        </p>
      )}

      <CrmDataTable<CrmImportJobListItem>
        columns={columns}
        rows={list.items}
        rowKey={(row) => row.id}
        caption={t("crm.imports.history")}
        loading={list.loading}
        error={list.error === null ? null : message(list.error)}
        onRetry={list.reload}
        filtered={list.hasActiveFilters}
        // *** ЧАРО МАТНИ ҲОЛАТИ ХОЛӢ БА ФИЛТР ВОБАСТА АСТ ***
        // `CrmEmptyState` сарлавҳаи ОШКОРОро аз `variant` боло мегузорад, пас
        // матни доимии «файлро бор кунед» ҳангоми филтри фаъол таърихро холӣ
        // нишон медод, дар ҳоле ки танҳо ин филтр чизе намеёбад.
        emptyTitle={
          list.hasActiveFilters ? t("crm.imports.emptyFiltered") : t("crm.imports.empty")
        }
        emptyHint={
          list.hasActiveFilters ? t("crm.imports.emptyFilteredHint") : t("crm.imports.emptyHint")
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

export default CrmImportHistory;
