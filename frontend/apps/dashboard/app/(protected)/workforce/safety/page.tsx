"use client";

// `/workforce/safety` — омодагии бехатарӣ (8.8): инструктажҳо ва талаботи СИЗ.
//
// Ин саҳифаи ХОНИШ аст: CRUD-и инструктаж/СИЗ аз они гурӯҳи соҳиби 8.8 аст.
// Статуси инструктаж ДЕРИВАТИВӢ меояд (`valid`/`expired`) ва айнан нишон
// дода мешавад — ҳеҷ ҳисоби мӯҳлат дар клиент.

import { SAFETY_INDUCTION_TYPES } from "@buildhub/types";
import type { PPERequirement, SafetyInduction } from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  WORKFORCE_NAMESPACES,
  WorkforceEmptyState,
  WorkforceErrorState,
  WorkforceFilterField,
  WorkforceFilters,
  WorkforceGuard,
  WorkforcePageHeader,
  WorkforcePagination,
  WorkforceStatusBadge,
  WorkforceTable,
  dateText,
  countText,
  useInductionList,
  usePpeRequirementList,
  useWorkforceError,
  workforceRoutes,
  type WorkforceColumn,
  type WorkforceListState,
} from "../../../features/workforce/insights";

/** Печонаи ягонаи «хато/холӣ/ҷадвал» барои ҳарду рӯйхати саҳифа. */
function ListState<TItem, TFilters extends Record<string, string | number | boolean>>({
  list,
  caption,
  columns,
  rowKey,
}: {
  list: WorkforceListState<TItem, TFilters>;
  caption: string;
  columns: ReadonlyArray<WorkforceColumn<TItem>>;
  rowKey: (row: TItem) => string;
}) {
  const errors = useWorkforceError();

  if (list.error !== null && list.error !== undefined) {
    return (
      <WorkforceErrorState
        compact
        message={errors.message(list.error)}
        requestId={errors.requestId(list.error)}
        requiredPermission={errors.requiredPermission(list.error)}
        onRetry={list.reload}
      />
    );
  }
  if (!list.loading && list.items.length === 0) return <WorkforceEmptyState compact />;

  return (
    <>
      <WorkforceTable
        caption={caption}
        columns={columns}
        rows={list.items}
        rowKey={rowKey}
        loading={list.loading}
      />
      <WorkforcePagination
        page={list.page}
        pageCount={list.pageCount}
        count={list.count}
        pageSize={list.pageSize}
        onPage={list.setPage}
        disabled={list.loading}
      />
    </>
  );
}

function SafetyContent() {
  const { t } = useLocale();
  const inductions = useInductionList();
  const ppe = usePpeRequirementList();

  const inductionColumns: ReadonlyArray<WorkforceColumn<SafetyInduction>> = [
    {
      key: "worker",
      header: t("workforce.common.field.worker"),
      render: (row) => row.worker,
    },
    {
      key: "project",
      header: t("workforce.common.field.project"),
      hideOnMobile: true,
      render: (row) => row.project,
    },
    {
      key: "type",
      header: t("workforce.common.field.type"),
      render: (row) => (
        <WorkforceStatusBadge
          withDot={false}
          tone="info"
          code={row.induction_type}
          namespace={WORKFORCE_NAMESPACES.inductionType}
        />
      ),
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
      key: "trainer",
      header: t("workforce.inductions.trainer"),
      hideOnMobile: true,
      render: (row) => (row.trainer === "" ? "—" : row.trainer),
    },
    {
      key: "status",
      header: t("workforce.common.field.status"),
      // Статуси деривативӣ: valid/expired — нишонаҳо аз луғати статуси ҳуҷҷат.
      render: (row) => (
        <WorkforceStatusBadge code={row.status} namespace={WORKFORCE_NAMESPACES.documentStatus} />
      ),
    },
  ];

  const ppeColumns: ReadonlyArray<WorkforceColumn<PPERequirement>> = [
    {
      key: "project",
      header: t("workforce.common.field.project"),
      render: (row) => row.project,
    },
    {
      key: "item",
      header: t("workforce.ppe.item"),
      render: (row) => (
        <WorkforceStatusBadge
          withDot={false}
          tone="neutral"
          code={row.item}
          namespace={WORKFORCE_NAMESPACES.ppeItem}
        />
      ),
    },
    {
      key: "mandatory",
      header: t("workforce.ppe.isMandatory"),
      render: (row) => (row.is_mandatory ? t("common.yes") : t("common.no")),
    },
  ];

  return (
    <div className="stack" style={{ gap: 20 }}>
      <WorkforcePageHeader
        title={t("workforce.common.nav.safety")}
        subtitle={t("workforce.inductions.title")}
        backHref={workforceRoutes.home}
        backLabel={t("workforce.common.moduleName")}
      />

      <section className="stack" style={{ gap: 12 }}>
        <h2 style={{ margin: 0, fontSize: 18 }}>{t("workforce.inductions.title")}</h2>

        <WorkforceFilters activeCount={inductions.activeFilterCount} onClear={inductions.clearFilters}>
          <WorkforceFilterField label={t("workforce.common.field.project")}>
            <input
              type="text"
              value={inductions.filters.project}
              onChange={(event) => inductions.setFilters({ project: event.target.value })}
            />
          </WorkforceFilterField>
          <WorkforceFilterField label={t("workforce.common.field.type")}>
            <select
              value={inductions.filters.induction_type}
              onChange={(event) => inductions.setFilters({ induction_type: event.target.value })}
            >
              <option value="">{t("common.all")}</option>
              {SAFETY_INDUCTION_TYPES.map((code) => (
                <option key={code} value={code}>
                  {t(`${WORKFORCE_NAMESPACES.inductionType}.${code}`)}
                </option>
              ))}
            </select>
          </WorkforceFilterField>
        </WorkforceFilters>

        <ListState
          list={inductions}
          caption={t("workforce.inductions.title")}
          columns={inductionColumns}
          rowKey={(row) => row.id}
        />
      </section>

      <section className="stack" style={{ gap: 12 }}>
        <h2 style={{ margin: 0, fontSize: 18 }}>{t("workforce.ppe.title")}</h2>

        <WorkforceFilters activeCount={ppe.activeFilterCount} onClear={ppe.clearFilters}>
          <WorkforceFilterField label={t("workforce.common.field.project")}>
            <input
              type="text"
              value={ppe.filters.ppe_project}
              onChange={(event) => ppe.setFilters({ ppe_project: event.target.value })}
            />
          </WorkforceFilterField>
        </WorkforceFilters>

        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("common.total")}: {countText(ppe.count)}
        </p>

        <ListState
          list={ppe}
          caption={t("workforce.ppe.title")}
          columns={ppeColumns}
          rowKey={(row) => row.id}
        />
      </section>
    </div>
  );
}

export default function WorkforceSafetyPage() {
  return (
    <WorkforceGuard>
      <SafetyContent />
    </WorkforceGuard>
  );
}
