"use client";

// Луғатҳои тахассус (Phase 8.2): касбҳо ва малакаҳо.
//
// CRUD-и содда: рӯйхат + диалоги сохтан. Дубликати код дар доираи ширкат
// аз сервер 409 мегирад ва бо паёми доменӣ нишон дода мешавад.

import { useState } from "react";
import { useAuth } from "@buildhub/auth";
import type { Skill, Trade } from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  WorkforceDialog,
  WorkforceEmptyState,
  WorkforceErrorState,
  WorkforceField,
  WorkforceFilters,
  WorkforcePageHeader,
  WorkforcePagination,
  WorkforceTable,
  controlStyle,
  isForbiddenError,
  useWorkforceError,
  useWorkforceMutation,
  type WorkforceColumn,
} from "../shared";
import { WORKFORCE_PERMISSIONS, workforcePeopleRoutes } from "./constants";
import { labelMap, useAllTrades, useSkillList, useTradeList } from "./hooks";

// =============================================================================
// Касбҳо
// =============================================================================

export function TradeListView() {
  const { t } = useLocale();
  const { client, hasPermission } = useAuth();
  const errors = useWorkforceError();
  const list = useTradeList();

  const canManage = hasPermission(WORKFORCE_PERMISSIONS.manageSkills);

  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({ code: "", name: "", description: "" });

  const create = useWorkforceMutation(
    () =>
      client.workforce.trades.create({
        code: form.code.trim(),
        name: form.name.trim(),
        description: form.description.trim(),
      }),
    {
      onSuccess: () => {
        setCreateOpen(false);
        setForm({ code: "", name: "", description: "" });
        list.reload();
      },
    }
  );

  const columns: ReadonlyArray<WorkforceColumn<Trade>> = [
    { key: "code", header: t("workforce.common.field.code"), render: (row) => row.code },
    { key: "name", header: t("workforce.common.field.name"), render: (row) => row.name },
    {
      key: "description",
      header: t("workforce.common.field.notes"),
      hideOnMobile: true,
      render: (row) => (row.description === "" ? "—" : row.description),
    },
  ];

  return (
    <div className="stack" style={{ gap: 16 }}>
      <WorkforcePageHeader
        title={t("workforce.trades.title")}
        breadcrumbs={[
          { label: t("workforce.common.moduleName"), href: workforcePeopleRoutes.home },
          { label: t("workforce.trades.title") },
        ]}
        actions={
          canManage ? (
            <button
              type="button"
              className="bh-btn"
              data-variant="primary"
              onClick={() => {
                create.reset();
                setCreateOpen(true);
              }}
            >
              {t("workforce.common.action.create")}
            </button>
          ) : null
        }
      />

      <WorkforceFilters
        activeCount={list.activeFilterCount}
        onClear={list.clearFilters}
        toolbar={
          <WorkforceField
            label={t("workforce.common.search")}
            htmlFor="trade-search"
            style={{ minWidth: 240 }}
          >
            {({ describedBy, invalid }) => (
              <input
                id="trade-search"
                type="search"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={list.filters.search}
                onChange={(event) => list.setFilters({ search: event.target.value })}
              />
            )}
          </WorkforceField>
        }
      >
        <span className="muted" style={{ fontSize: 12 }}>
          {t("workforce.common.noResultsHint")}
        </span>
      </WorkforceFilters>

      {list.error !== null && list.items.length === 0 ? (
        <WorkforceErrorState
          variant={isForbiddenError(list.error) ? "forbidden" : "error"}
          message={errors.message(list.error)}
          requestId={errors.requestId(list.error)}
          requiredPermission={errors.requiredPermission(list.error)}
          onRetry={isForbiddenError(list.error) ? undefined : list.reload}
        />
      ) : null}

      {list.error === null && !list.loading && list.items.length === 0 ? (
        <WorkforceEmptyState variant={list.hasActiveFilters ? "noResults" : "empty"} />
      ) : (
        <WorkforceTable
          caption={t("workforce.trades.title")}
          columns={columns}
          rows={list.items}
          rowKey={(row) => row.id}
          loading={list.loading}
        />
      )}

      <WorkforcePagination
        page={list.page}
        pageCount={list.pageCount}
        count={list.count}
        pageSize={list.pageSize}
        onPage={list.setPage}
        disabled={list.loading}
      />

      <WorkforceDialog
        open={createOpen}
        title={`${t("workforce.trades.singular")}: ${t("workforce.common.action.create")}`}
        pending={create.loading}
        error={create.error === null ? null : errors.message(create.error)}
        confirmDisabled={form.code.trim() === "" || form.name.trim() === ""}
        onConfirm={() => void create.mutate()}
        onCancel={() => {
          if (create.loading) return;
          setCreateOpen(false);
          create.reset();
        }}
      >
        <WorkforceField label={t("workforce.common.field.code")} htmlFor="trade-code" required>
          {({ describedBy, invalid }) => (
            <input
              id="trade-code"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={form.code}
              onChange={(event) => setForm((prev) => ({ ...prev, code: event.target.value }))}
            />
          )}
        </WorkforceField>
        <WorkforceField label={t("workforce.common.field.name")} htmlFor="trade-name" required>
          {({ describedBy, invalid }) => (
            <input
              id="trade-name"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={form.name}
              onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
            />
          )}
        </WorkforceField>
        <WorkforceField label={t("workforce.common.field.notes")} htmlFor="trade-description">
          {({ describedBy, invalid }) => (
            <textarea
              id="trade-description"
              rows={2}
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={form.description}
              onChange={(event) =>
                setForm((prev) => ({ ...prev, description: event.target.value }))
              }
            />
          )}
        </WorkforceField>
      </WorkforceDialog>
    </div>
  );
}

// =============================================================================
// Малакаҳо
// =============================================================================

export function SkillListView() {
  const { t } = useLocale();
  const { client, hasPermission } = useAuth();
  const errors = useWorkforceError();
  const list = useSkillList();
  const trades = useAllTrades();

  const canManage = hasPermission(WORKFORCE_PERMISSIONS.manageSkills);
  const tradeNames = labelMap(trades.data, (trade) => trade.name);

  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({ code: "", name: "", trade: "" });

  const create = useWorkforceMutation(
    () =>
      client.workforce.skills.create({
        code: form.code.trim(),
        name: form.name.trim(),
        trade: form.trade === "" ? null : form.trade,
      }),
    {
      onSuccess: () => {
        setCreateOpen(false);
        setForm({ code: "", name: "", trade: "" });
        list.reload();
      },
    }
  );

  const columns: ReadonlyArray<WorkforceColumn<Skill>> = [
    { key: "code", header: t("workforce.common.field.code"), render: (row) => row.code },
    { key: "name", header: t("workforce.common.field.name"), render: (row) => row.name },
    {
      key: "trade",
      header: t("workforce.trades.singular"),
      render: (row) =>
        row.trade === null ? "—" : (tradeNames.get(row.trade) ?? row.trade.slice(0, 8)),
    },
  ];

  return (
    <div className="stack" style={{ gap: 16 }}>
      <WorkforcePageHeader
        title={t("workforce.skills.title")}
        breadcrumbs={[
          { label: t("workforce.common.moduleName"), href: workforcePeopleRoutes.home },
          { label: t("workforce.skills.title") },
        ]}
        actions={
          canManage ? (
            <button
              type="button"
              className="bh-btn"
              data-variant="primary"
              onClick={() => {
                create.reset();
                setCreateOpen(true);
              }}
            >
              {t("workforce.common.action.create")}
            </button>
          ) : null
        }
      />

      <WorkforceFilters
        activeCount={list.activeFilterCount}
        onClear={list.clearFilters}
        toolbar={
          <WorkforceField
            label={t("workforce.common.search")}
            htmlFor="skill-search"
            style={{ minWidth: 240 }}
          >
            {({ describedBy, invalid }) => (
              <input
                id="skill-search"
                type="search"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={list.filters.search}
                onChange={(event) => list.setFilters({ search: event.target.value })}
              />
            )}
          </WorkforceField>
        }
      >
        <WorkforceField label={t("workforce.trades.singular")} htmlFor="skill-trade">
          {({ describedBy, invalid }) => (
            <select
              id="skill-trade"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.trade}
              onChange={(event) => list.setFilters({ trade: event.target.value })}
            >
              <option value="">{t("workforce.common.all")}</option>
              {(trades.data?.results ?? []).map((trade) => (
                <option key={trade.id} value={trade.id}>
                  {trade.name}
                </option>
              ))}
            </select>
          )}
        </WorkforceField>
      </WorkforceFilters>

      {list.error !== null && list.items.length === 0 ? (
        <WorkforceErrorState
          variant={isForbiddenError(list.error) ? "forbidden" : "error"}
          message={errors.message(list.error)}
          requestId={errors.requestId(list.error)}
          requiredPermission={errors.requiredPermission(list.error)}
          onRetry={isForbiddenError(list.error) ? undefined : list.reload}
        />
      ) : null}

      {list.error === null && !list.loading && list.items.length === 0 ? (
        <WorkforceEmptyState variant={list.hasActiveFilters ? "noResults" : "empty"} />
      ) : (
        <WorkforceTable
          caption={t("workforce.skills.title")}
          columns={columns}
          rows={list.items}
          rowKey={(row) => row.id}
          loading={list.loading}
        />
      )}

      <WorkforcePagination
        page={list.page}
        pageCount={list.pageCount}
        count={list.count}
        pageSize={list.pageSize}
        onPage={list.setPage}
        disabled={list.loading}
      />

      <WorkforceDialog
        open={createOpen}
        title={`${t("workforce.skills.singular")}: ${t("workforce.common.action.create")}`}
        pending={create.loading}
        error={create.error === null ? null : errors.message(create.error)}
        confirmDisabled={form.code.trim() === "" || form.name.trim() === ""}
        onConfirm={() => void create.mutate()}
        onCancel={() => {
          if (create.loading) return;
          setCreateOpen(false);
          create.reset();
        }}
      >
        <WorkforceField label={t("workforce.common.field.code")} htmlFor="skill-form-code" required>
          {({ describedBy, invalid }) => (
            <input
              id="skill-form-code"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={form.code}
              onChange={(event) => setForm((prev) => ({ ...prev, code: event.target.value }))}
            />
          )}
        </WorkforceField>
        <WorkforceField label={t("workforce.common.field.name")} htmlFor="skill-form-name" required>
          {({ describedBy, invalid }) => (
            <input
              id="skill-form-name"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={form.name}
              onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
            />
          )}
        </WorkforceField>
        <WorkforceField label={t("workforce.trades.singular")} htmlFor="skill-form-trade">
          {({ describedBy, invalid }) => (
            <select
              id="skill-form-trade"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={form.trade}
              onChange={(event) => setForm((prev) => ({ ...prev, trade: event.target.value }))}
            >
              <option value="">{t("workforce.common.notSet")}</option>
              {(trades.data?.results ?? []).map((trade) => (
                <option key={trade.id} value={trade.id}>
                  {trade.name}
                </option>
              ))}
            </select>
          )}
        </WorkforceField>
      </WorkforceDialog>
    </div>
  );
}
