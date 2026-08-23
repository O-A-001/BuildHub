"use client";

// Шаблонҳои WBS — рӯйхат, пешнамоиши дарахт ва ТАТБИҚ ба лоиҳа.
//
// *** ЧАРО «ПЕШНАМОИШ» ПЕШФАРЗ АСТ ***
// `WbsTemplateApplySerializer.dry_run` дар backend ПЕШФАРЗ `true` аст, зеро
// татбиқ амали БЕБОЗГАШТ мебошад — он даҳҳо гиреҳи нав месозад ва «бекор
// кардан» вуҷуд надорад. Ҳамон пешфарз ин ҷо низ нигоҳ дошта мешавад: корбар
// аввал натиҷаро мебинад (кадом кодҳо иваз мешаванд, чанд гиреҳ пайдо мешавад)
// ва танҳо баъд тасдиқ мекунад.
//
// *** ЧАРО `idempotency_key` ***
// Татбиқ `expected_version` НАДОРАД (сатри мавҷуд тағйир намеёбад, гиреҳи НАВ
// сохта мешавад), бинобар ин ҳимоя аз такрор бо калиди идемпотентӣ меравад:
// клики дуюм ҳамон натиҷаро бо `already_applied: true` бармегардонад, на
// дарахти дучандшуда.

import { useCallback, useMemo, useState } from "react";
import { useAuth } from "@buildhub/auth";
import { PermissionGate } from "@buildhub/permissions";
import type { WbsTemplate, WbsTemplateApplyResult } from "@buildhub/types/src/construction";
import { WBS_TEMPLATE_SCOPES } from "@buildhub/types/src/construction";
import { IconForward } from "@buildhub/ui";
import { useLocale } from "../../../locale";
import {
  ConstructionDialog,
  ConstructionEmptyState,
  ConstructionErrorState,
  ConstructionField,
  ConstructionFilters,
  ConstructionLoadingState,
  ConstructionPageHeader,
  ConstructionStatusBadge,
  checkboxStyle,
  constructionColors,
  controlStyle,
  useConstructionError,
  useConstructionMutation,
  useConstructionSharedStyles,
} from "../../../features/construction/shared";
import {
  PLAN_PERMISSIONS,
  constructionRoutes,
  usePlanApi,
  useProjectOptions,
  useTemplateDetail,
  useTemplateList,
} from "../../../features/construction/plan";

interface ApplyDraft {
  project: string;
  dryRun: boolean;
  idempotencyKey: string;
}

const EMPTY_DRAFT: ApplyDraft = { project: "", dryRun: true, idempotencyKey: "" };

function TemplatesBody() {
  const { t } = useLocale();
  const { hasPermission } = useAuth();
  const errors = useConstructionError();
  const { api, available } = usePlanApi();
  useConstructionSharedStyles();

  const list = useTemplateList();
  const projects = useProjectOptions();

  const [selected, setSelected] = useState<WbsTemplate | null>(null);
  const [draft, setDraft] = useState<ApplyDraft>(EMPTY_DRAFT);
  const [result, setResult] = useState<WbsTemplateApplyResult | null>(null);

  const detail = useTemplateDetail(selected?.id ?? null);
  const canApply = hasPermission(PLAN_PERMISSIONS.templateManage);

  const mutation = useConstructionMutation<[() => Promise<WbsTemplateApplyResult>], WbsTemplateApplyResult>(
    (run) => run(),
    {
      onSuccess: (data) => {
        setResult(data);
        // Пас аз татбиқи ВОҚЕӢ диалог пӯшида мешавад, вале натиҷа дар экран
        // мемонад: корбар бояд кодҳои ивазшударо бубинад.
        if (!data.dry_run) setSelected(null);
      },
    }
  );

  const fieldErrors = errors.fieldErrors(mutation.error);
  const errorText = mutation.error === null ? null : errors.message(mutation.error);

  const apply = useCallback(() => {
    if (api === null || selected === null || draft.project === "") return;
    void mutation.mutate(() =>
      api.templates.apply(selected.id, {
        project: draft.project,
        dry_run: draft.dryRun,
        ...(draft.idempotencyKey.trim() === ""
          ? {}
          : { idempotency_key: draft.idempotencyKey.trim() }),
      })
    );
  }, [api, draft, mutation, selected]);

  const renamedEntries = useMemo(
    () => Object.entries(result?.renamed_codes ?? {}),
    [result]
  );

  if (!available) {
    return (
      <ConstructionErrorState
        variant="error"
        message={t("construction.errors.unknown")}
        hint={t("construction.common.errorHint")}
      />
    );
  }

  return (
    <div className="stack" style={{ gap: 16 }}>
      <ConstructionPageHeader
        title={t("construction.wbs.template.title")}
        subtitle={t("construction.wbs.template.subtitle")}
        backHref={constructionRoutes.root()}
        backLabel={t("construction.common.moduleTitle")}
        breadcrumbs={[
          { label: t("construction.common.moduleTitle"), href: constructionRoutes.root() },
          { label: t("construction.wbs.template.title") },
        ]}
      />

      <ConstructionFilters
        activeCount={list.activeFilterCount}
        onClear={list.clearFilters}
        summary={`${t("construction.common.total")}: ${list.count}`}
      >
        <ConstructionField label={t("construction.common.search")} htmlFor="template-search">
          {({ describedBy, invalid }) => (
            <input
              id="template-search"
              type="search"
              value={list.filters.search}
              placeholder={t("construction.common.searchPlaceholder")}
              aria-describedby={describedBy}
              onChange={(event) => list.setFilters({ search: event.target.value })}
              style={controlStyle(invalid)}
            />
          )}
        </ConstructionField>

        <ConstructionField
          label={t("construction.wbs.template.field.scope")}
          htmlFor="template-scope"
        >
          {({ describedBy, invalid }) => (
            <select
              id="template-scope"
              value={list.filters.scope}
              aria-describedby={describedBy}
              onChange={(event) => list.setFilters({ scope: event.target.value })}
              style={controlStyle(invalid)}
            >
              <option value="">{t("construction.common.all")}</option>
              {WBS_TEMPLATE_SCOPES.map((scope) => (
                <option key={scope} value={scope}>
                  {t(`construction.templateScope.${scope}`)}
                </option>
              ))}
            </select>
          )}
        </ConstructionField>

        <ConstructionField
          label={t("construction.wbs.template.field.isActive")}
          htmlFor="template-active"
        >
          {({ describedBy, invalid }) => (
            <select
              id="template-active"
              value={list.filters.is_active}
              aria-describedby={describedBy}
              onChange={(event) => list.setFilters({ is_active: event.target.value })}
              style={controlStyle(invalid)}
            >
              <option value="">{t("construction.common.all")}</option>
              <option value="true">{t("construction.common.yes")}</option>
              <option value="false">{t("construction.common.no")}</option>
            </select>
          )}
        </ConstructionField>
      </ConstructionFilters>

      {list.loading && list.items.length === 0 ? <ConstructionLoadingState rows={4} /> : null}

      {list.error !== null ? (
        <ConstructionErrorState
          variant={errors.isBusinessRule(list.error) ? "businessRule" : "error"}
          message={errors.message(list.error)}
          requestId={errors.requestId(list.error)}
          requiredPermission={errors.requiredPermission(list.error)}
          onRetry={list.reload}
        />
      ) : null}

      {errorText !== null ? (
        <ConstructionErrorState
          variant={errors.isBusinessRule(mutation.error) ? "businessRule" : "error"}
          message={errorText}
          requestId={errors.requestId(mutation.error)}
          requiredPermission={errors.requiredPermission(mutation.error)}
          compact
        />
      ) : null}

      {list.error === null && !list.loading && list.items.length === 0 ? (
        <ConstructionEmptyState
          variant={list.hasActiveFilters ? "noResults" : "empty"}
          title={list.hasActiveFilters ? undefined : t("construction.wbs.template.emptyTitle")}
          hint={list.hasActiveFilters ? undefined : t("construction.wbs.template.emptyHint")}
        />
      ) : null}

      {list.items.length > 0 ? (
        <div className="bhc-table-wrap">
          <table className="bhc-table" aria-label={t("construction.wbs.template.title")}>
            <thead>
              <tr>
                <th scope="col">
                  {t("construction.wbs.template.field.code")}
                </th>
                <th scope="col">
                  {t("construction.wbs.template.field.name")}
                </th>
                <th scope="col">
                  {t("construction.wbs.template.field.scope")}
                </th>
                <th scope="col">
                  {t("construction.wbs.template.field.nodeCount")}
                </th>
                <th scope="col">
                  {t("construction.wbs.template.field.version")}
                </th>
                <th scope="col">
                  {t("construction.common.actions")}
                </th>
              </tr>
            </thead>
            <tbody>
              {list.items.map((template) => (
                <tr key={template.id} data-template-id={template.id}>
                  <td>
                    <span className="bhc-cell-label">
                      {t("construction.wbs.template.field.code")}
                    </span>
                    <span className="row" style={{ gap: 6, alignItems: "center" }}>
                      <strong>{template.code}</strong>
                      {template.is_system ? (
                        <ConstructionStatusBadge
                          label={t("construction.wbs.template.field.isSystem")}
                          tone="neutral"
                          withDot={false}
                        />
                      ) : null}
                      {template.is_active ? null : (
                        <ConstructionStatusBadge
                          label={t("construction.common.archived")}
                          tone="muted"
                          withDot={false}
                        />
                      )}
                    </span>
                  </td>
                  <td>
                    <span className="bhc-cell-label">
                      {t("construction.wbs.template.field.name")}
                    </span>
                    <span>{template.name}</span>
                  </td>
                  <td>
                    <span className="bhc-cell-label">
                      {t("construction.wbs.template.field.scope")}
                    </span>
                    <span>{t(`construction.templateScope.${template.scope}`)}</span>
                  </td>
                  <td>
                    <span className="bhc-cell-label">
                      {t("construction.wbs.template.field.nodeCount")}
                    </span>
                    <span>{template.node_count}</span>
                  </td>
                  <td>
                    <span className="bhc-cell-label">
                      {t("construction.wbs.template.field.version")}
                    </span>
                    <span>{template.version}</span>
                  </td>
                  <td>
                    <span className="bhc-cell-label">{t("construction.common.actions")}</span>
                    {canApply ? (
                      <button
                        type="button"
                        className="bh-btn"
                        data-variant="secondary"
                        data-size="sm"
                        disabled={mutation.loading}
                        onClick={() => {
                          mutation.reset();
                          setResult(null);
                          setDraft(EMPTY_DRAFT);
                          setSelected(template);
                        }}
                      >
                        {t("construction.wbs.template.applyAction")}
                      </button>
                    ) : (
                      <span className="muted">{t("construction.common.none")}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {result !== null ? (
        <section
          className="stack"
          style={{
            gap: 8,
            padding: "16px 18px",
            border: `1px solid ${constructionColors.border}`,
            borderLeft: `3px solid ${constructionColors.positive}`,
            borderRadius: 8,
            background: constructionColors.surface,
          }}
          aria-live="polite"
        >
          <h2 style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>
            {t("construction.wbs.template.applyTitle")}
          </h2>
          <p className="muted" style={{ margin: 0 }}>
            {result.dry_run
              ? t("construction.wbs.template.dryRunNotice")
              : t("construction.common.successCreated")}
          </p>
          {result.already_applied ? (
            <p style={{ margin: 0, fontWeight: 600 }}>
              {t("construction.wbs.template.alreadyApplied")}
            </p>
          ) : null}
          <p style={{ margin: 0 }}>
            {t("construction.wbs.template.createdCount")}: {result.created_count}
          </p>
          {renamedEntries.length > 0 ? (
            <div className="stack" style={{ gap: 4 }}>
              <p style={{ margin: 0, fontWeight: 600 }}>
                {t("construction.wbs.template.renamedCodes")}
              </p>
              <p className="muted" style={{ margin: 0, fontSize: 12 }}>
                {t("construction.wbs.template.renamedHint")}
              </p>
              <ul style={{ margin: 0, paddingInlineStart: 20 }}>
                {renamedEntries.map(([from, to]) => (
                  <li key={from} style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <code>{from}</code>
                    <IconForward size={14} />
                    <code>{to}</code>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </section>
      ) : null}

      <ConstructionDialog
        open={selected !== null}
        title={t("construction.wbs.template.applyTitle")}
        message={selected === null ? undefined : `${selected.code} — ${selected.name}`}
        confirmLabel={
          draft.dryRun
            ? t("construction.wbs.template.field.dryRun")
            : t("construction.wbs.template.applyAction")
        }
        danger={!draft.dryRun}
        pending={mutation.loading}
        error={errorText}
        confirmDisabled={draft.project === ""}
        onConfirm={apply}
        onCancel={() => {
          mutation.reset();
          setSelected(null);
        }}
      >
        <div className="stack" style={{ gap: 12 }}>
          <ConstructionField
            label={t("construction.common.project")}
            htmlFor="template-apply-project"
            error={fieldErrors.project}
            required
          >
            {({ describedBy, invalid }) => (
              <select
                id="template-apply-project"
                value={draft.project}
                aria-describedby={describedBy}
                aria-invalid={invalid}
                disabled={mutation.loading || projects.loading}
                onChange={(event) =>
                  setDraft((previous) => ({ ...previous, project: event.target.value }))
                }
                style={controlStyle(invalid)}
              >
                <option value="">{t("construction.common.selectProject")}</option>
                {(projects.data ?? []).map((project) => (
                  <option key={project.id} value={project.id}>
                    {project.name === "" ? project.code : project.name}
                  </option>
                ))}
              </select>
            )}
          </ConstructionField>

          <label className="row" style={{ gap: 8, alignItems: "center" }}>
            <input
              type="checkbox"
              checked={draft.dryRun}
              disabled={mutation.loading}
              onChange={(event) =>
                setDraft((previous) => ({ ...previous, dryRun: event.target.checked }))
              }
              style={checkboxStyle}
            />
            <span>{t("construction.wbs.template.field.dryRun")}</span>
          </label>

          <ConstructionField
            label={t("construction.common.code")}
            htmlFor="template-idempotency"
            hint={t("construction.wbs.template.dryRunNotice")}
            error={fieldErrors.idempotency_key}
          >
            {({ describedBy, invalid }) => (
              <input
                id="template-idempotency"
                value={draft.idempotencyKey}
                maxLength={128}
                aria-describedby={describedBy}
                aria-invalid={invalid}
                disabled={mutation.loading}
                onChange={(event) =>
                  setDraft((previous) => ({ ...previous, idempotencyKey: event.target.value }))
                }
                style={controlStyle(invalid)}
              />
            )}
          </ConstructionField>

          {detail.loading ? <ConstructionLoadingState rows={2} variant="inline" /> : null}

          {detail.data !== null ? (
            <div className="stack" style={{ gap: 4 }}>
              <p style={{ margin: 0, fontWeight: 600 }}>{t("construction.wbs.treeTitle")}</p>
              <ul style={{ margin: 0, paddingInlineStart: 16, maxHeight: 200, overflowY: "auto" }}>
                {detail.data.nodes.map((node) => (
                  <li key={node.id} style={{ marginInlineStart: node.depth * 12 }}>
                    {node.code} — {node.name}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      </ConstructionDialog>
    </div>
  );
}

export default function ConstructionTemplatesPage() {
  return (
    <PermissionGate code={PLAN_PERMISSIONS.view} fallback={<ForbiddenState />}>
      <TemplatesBody />
    </PermissionGate>
  );
}

function ForbiddenState() {
  return <ConstructionErrorState variant="forbidden" requiredPermission={PLAN_PERMISSIONS.view} />;
}
