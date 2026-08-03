"use client";

// Муҳаррири вобастагиҳо — граф «кадом кор баъди кадом кор».
//
// *** ЧАРО `expected_version` ИН ҶО ВЕРСИЯИ ҶАДВАЛ АСТ, НА ВОБАСТАГӢ ***
// `TaskDependencyCreateSerializer.expected_version` версияи ГРАФ (сатри
// `ConstructionSchedule`) мебошад. Сабаб: ду нақшакаш метавонанд ҳамзамон ду
// камон илова кунанд, ки ҳар кадом ҷудогона дуруст аст, вале якҷоя ДАВРА
// месозанд. Қулфи сатри вобастагӣ инро намедид — қулф бояд ба тамоми граф
// бошад. Ҳамон қоида барои `DELETE`.
//
// *** ЧАРО ТУГМАИ «ИЛОВА» БЕ ФИЛТРИ МАҲАЛЛӢ ***
// Санҷиши давра ва тааллуқи лоиҳа дар `services_schedule` аст ва танҳо он ҷо
// дуруст аст (граф дар лаҳзаи навишт қулф мешавад). Ин ҷо танҳо ду ҳолати
// ОШКОРО бурида мешаванд: гиреҳи холӣ ва «худаш ба худаш».

import { useState } from "react";
import type { CSSProperties } from "react";
import type {
  TaskDependency,
  TaskDependencyType,
  WbsNode,
} from "@buildhub/types/src/construction";
import { TASK_DEPENDENCY_TYPES } from "@buildhub/types/src/construction";
import { useLocale } from "../../../../locale";
import {
  ConstructionEmptyState,
  ConstructionField,
  constructionColors,
  controlStyle,
  useConstructionSharedStyles,
  type ConstructionFieldErrors,
} from "../../shared";

export interface DependencyDraft {
  predecessor: string;
  successor: string;
  dependency_type: TaskDependencyType;
  lag_days: string;
  notes: string;
}

export interface DependencyPanelProps {
  dependencies: readonly TaskDependency[];
  nodes: readonly WbsNode[];
  canPlan: boolean;
  busy: boolean;
  fieldErrors: ConstructionFieldErrors;
  onCreate: (draft: DependencyDraft) => void;
  onDelete: (dependency: TaskDependency) => void;
  style?: CSSProperties;
}

const EMPTY_DRAFT: DependencyDraft = {
  predecessor: "",
  successor: "",
  dependency_type: "finish_to_start",
  lag_days: "0",
  notes: "",
};

const cellStyle: CSSProperties = {
  padding: "8px 10px",
  borderBottom: `1px solid ${constructionColors.border}`,
};
const headStyle: CSSProperties = {
  ...cellStyle,
  fontSize: 12,
  color: constructionColors.textMuted,
  borderBottom: `2px solid ${constructionColors.border}`,
};

export function DependencyPanel({
  dependencies,
  nodes,
  canPlan,
  busy,
  fieldErrors,
  onCreate,
  onDelete,
  style,
}: DependencyPanelProps) {
  const { t } = useLocale();
  const [draft, setDraft] = useState<DependencyDraft>(EMPTY_DRAFT);
  useConstructionSharedStyles();

  const set = <K extends keyof DependencyDraft>(key: K, value: DependencyDraft[K]): void => {
    setDraft((previous) => ({ ...previous, [key]: value }));
  };

  const canSubmit =
    draft.predecessor !== "" &&
    draft.successor !== "" &&
    draft.predecessor !== draft.successor &&
    !busy;

  return (
    <section className="stack" style={{ gap: 12, ...style }}>
      <h2 style={{ margin: 0, fontSize: 16 }}>{t("construction.schedule.dependency.title")}</h2>
      <p className="muted" style={{ margin: 0, fontSize: 13 }}>
        {t("construction.schedule.dependency.subtitle")}
      </p>

      {dependencies.length === 0 ? (
        <ConstructionEmptyState
          variant="empty"
          compact
          title={t("construction.schedule.dependency.emptyTitle")}
          hint={t("construction.schedule.dependency.emptyHint")}
        />
      ) : (
        <div className="bhc-table-wrap">
          <table className="bhc-table" aria-label={t("construction.schedule.dependency.title")}>
            <thead>
              <tr>
                <th scope="col" style={headStyle}>
                  {t("construction.schedule.dependency.field.predecessor")}
                </th>
                <th scope="col" style={headStyle}>
                  {t("construction.schedule.dependency.field.successor")}
                </th>
                <th scope="col" style={headStyle}>
                  {t("construction.schedule.dependency.field.dependencyType")}
                </th>
                <th scope="col" style={headStyle}>
                  {t("construction.schedule.dependency.field.lagDays")}
                </th>
                <th scope="col" style={headStyle}>
                  {t("construction.common.actions")}
                </th>
              </tr>
            </thead>
            <tbody>
              {dependencies.map((dependency) => (
                <tr key={dependency.id} data-dependency-id={dependency.id}>
                  <td style={cellStyle}>
                    <span className="bhc-cell-label">
                      {t("construction.schedule.dependency.field.predecessor")}
                    </span>
                    <span>{dependency.predecessor_code}</span>
                  </td>
                  <td style={cellStyle}>
                    <span className="bhc-cell-label">
                      {t("construction.schedule.dependency.field.successor")}
                    </span>
                    <span>{dependency.successor_code}</span>
                  </td>
                  <td style={cellStyle}>
                    <span className="bhc-cell-label">
                      {t("construction.schedule.dependency.field.dependencyType")}
                    </span>
                    <span>{t(`construction.dependencyType.${dependency.dependency_type}`)}</span>
                  </td>
                  <td style={cellStyle}>
                    <span className="bhc-cell-label">
                      {t("construction.schedule.dependency.field.lagDays")}
                    </span>
                    <span>{dependency.lag_days}</span>
                  </td>
                  <td style={cellStyle}>
                    <span className="bhc-cell-label">{t("construction.common.actions")}</span>
                    {canPlan ? (
                      <button
                        type="button"
                        className="bhc-focusable"
                        disabled={busy}
                        onClick={() => onDelete(dependency)}
                      >
                        {t("construction.common.delete")}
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
      )}

      {canPlan ? (
        <form
          className="stack"
          style={{ gap: 10 }}
          onSubmit={(event) => {
            event.preventDefault();
            if (!canSubmit) return;
            onCreate(draft);
            setDraft(EMPTY_DRAFT);
          }}
        >
          <h3 style={{ margin: 0, fontSize: 14 }}>
            {t("construction.schedule.dependency.createTitle")}
          </h3>

          <ConstructionField
            label={t("construction.schedule.dependency.field.predecessor")}
            htmlFor="dependency-predecessor"
            error={fieldErrors.predecessor}
            required
          >
            {({ describedBy, invalid }) => (
              <select
                id="dependency-predecessor"
                value={draft.predecessor}
                aria-describedby={describedBy}
                aria-invalid={invalid}
                disabled={busy}
                onChange={(event) => set("predecessor", event.target.value)}
                style={controlStyle(invalid)}
              >
                <option value="">{t("construction.common.select")}</option>
                {nodes.map((node) => (
                  <option key={node.id} value={node.id}>
                    {node.code} — {node.name}
                  </option>
                ))}
              </select>
            )}
          </ConstructionField>

          <ConstructionField
            label={t("construction.schedule.dependency.field.successor")}
            htmlFor="dependency-successor"
            error={fieldErrors.successor}
            required
          >
            {({ describedBy, invalid }) => (
              <select
                id="dependency-successor"
                value={draft.successor}
                aria-describedby={describedBy}
                aria-invalid={invalid}
                disabled={busy}
                onChange={(event) => set("successor", event.target.value)}
                style={controlStyle(invalid)}
              >
                <option value="">{t("construction.common.select")}</option>
                {nodes.map((node) => (
                  <option key={node.id} value={node.id}>
                    {node.code} — {node.name}
                  </option>
                ))}
              </select>
            )}
          </ConstructionField>

          <ConstructionField
            label={t("construction.schedule.dependency.field.dependencyType")}
            htmlFor="dependency-type"
            error={fieldErrors.dependency_type}
          >
            {({ describedBy, invalid }) => (
              <select
                id="dependency-type"
                value={draft.dependency_type}
                aria-describedby={describedBy}
                aria-invalid={invalid}
                disabled={busy}
                onChange={(event) =>
                  set("dependency_type", event.target.value as TaskDependencyType)
                }
                style={controlStyle(invalid)}
              >
                {TASK_DEPENDENCY_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {t(`construction.dependencyType.${type}`)}
                  </option>
                ))}
              </select>
            )}
          </ConstructionField>

          <ConstructionField
            label={t("construction.schedule.dependency.field.lagDays")}
            htmlFor="dependency-lag"
            hint={t("construction.schedule.dependency.hint.lag")}
            error={fieldErrors.lag_days}
          >
            {({ describedBy, invalid }) => (
              <input
                id="dependency-lag"
                type="number"
                // Ҳудуд аз худи serializer гирифта шудааст (`-365 … 365`) — бе
                // он корбар 400-и серверро танҳо баъди фиристодан медид.
                min={-365}
                max={365}
                value={draft.lag_days}
                aria-describedby={describedBy}
                aria-invalid={invalid}
                disabled={busy}
                onChange={(event) => set("lag_days", event.target.value)}
                style={controlStyle(invalid)}
              />
            )}
          </ConstructionField>

          <ConstructionField
            label={t("construction.schedule.dependency.field.notes")}
            htmlFor="dependency-notes"
            error={fieldErrors.notes}
          >
            {({ describedBy, invalid }) => (
              <input
                id="dependency-notes"
                value={draft.notes}
                aria-describedby={describedBy}
                aria-invalid={invalid}
                disabled={busy}
                onChange={(event) => set("notes", event.target.value)}
                style={controlStyle(invalid)}
              />
            )}
          </ConstructionField>

          <span className="row" style={{ gap: 8 }}>
            <button type="submit" className="bhc-focusable" disabled={!canSubmit}>
              {t("construction.common.add")}
            </button>
          </span>
        </form>
      ) : null}
    </section>
  );
}

export default DependencyPanel;
