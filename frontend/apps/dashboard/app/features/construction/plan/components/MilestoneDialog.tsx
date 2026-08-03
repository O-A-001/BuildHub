"use client";

// Диалоги marra: сохтан, таҳрир, ивази ҳолат ва ҳазф.
//
// *** ЧАРО `status` ДАР ФОРМАИ ТАҲРИР НЕСТ ***
// `ConstructionMilestoneWriteSerializer` онро ҚАСДАН надорад: ҳолат ТАНҲО
// тавассути `change-status/` иваз мешавад, вагарна матритсаи гузариш давр зада
// мешуд ва «бекоршуда» боз «ба нақша гирифташуда» мегашт.
//
// *** ЧАРО РӮЙХАТИ ҲОЛАТҲО АЗ `allowed_transitions` МЕОЯД ***
// Матритсаи гузариш дар `services_schedule.allowed_milestone_targets` аст ва
// serializer онро ҳамчун майдон медиҳад. Frontend онро ҲЕҶ ГОҲ ҳисоб намекунад
// — вагарна тугмаи «ба даст омад» барои marra-и бекоршуда фаъол менамуд ва
// сервер онро бо 422 рад мекард.

import { useEffect, useState } from "react";
import type {
  ConstructionMilestone,
  ConstructionMilestoneStatus,
  WbsNode,
} from "@buildhub/types/src/construction";
import { useLocale } from "../../../../locale";
import {
  ConstructionDialog,
  ConstructionField,
  controlStyle,
  type ConstructionFieldErrors,
} from "../../shared";
import { DEFAULT_REASON_MAX_LENGTH } from "../constants";

export type MilestoneDialogMode = "create" | "edit" | "status" | "delete";

export interface MilestoneValues {
  code: string;
  name: string;
  description: string;
  planned_date: string;
  node: string;
  is_critical: boolean;
  to_status: string;
  actual_date: string;
  reason: string;
}

export interface MilestoneDialogProps {
  mode: MilestoneDialogMode | null;
  milestone: ConstructionMilestone | null;
  nodes: readonly WbsNode[];
  pending: boolean;
  error: string | null;
  fieldErrors: ConstructionFieldErrors;
  onSubmit: (mode: MilestoneDialogMode, values: MilestoneValues) => void;
  onCancel: () => void;
}

const EMPTY: MilestoneValues = {
  code: "",
  name: "",
  description: "",
  planned_date: "",
  node: "",
  is_critical: false,
  to_status: "",
  actual_date: "",
  reason: "",
};

export function MilestoneDialog({
  mode,
  milestone,
  nodes,
  pending,
  error,
  fieldErrors,
  onSubmit,
  onCancel,
}: MilestoneDialogProps) {
  const { t } = useLocale();
  const [values, setValues] = useState<MilestoneValues>(EMPTY);

  useEffect(() => {
    if (mode === null) return;
    setValues(
      milestone === null
        ? EMPTY
        : {
            code: milestone.code,
            name: milestone.name,
            description: milestone.description,
            planned_date: milestone.planned_date,
            node: milestone.node ?? "",
            is_critical: milestone.is_critical,
            // Пешфарзи гузариш — ЯКУМИН имконияти иҷозатдодашуда, на ҳолати
            // ҷорӣ: гузариш ба ҳамон ҳолат маъно надорад ва сервер онро рад
            // мекунад.
            to_status: milestone.allowed_transitions[0] ?? "",
            actual_date: milestone.actual_date ?? "",
            reason: "",
          }
    );
  }, [milestone, mode]);

  if (mode === null) return null;

  const set = <K extends keyof MilestoneValues>(key: K, value: MilestoneValues[K]): void => {
    setValues((previous) => ({ ...previous, [key]: value }));
  };

  const titleKey: Readonly<Record<MilestoneDialogMode, string>> = {
    create: "construction.schedule.milestone.createTitle",
    edit: "construction.schedule.milestone.editTitle",
    status: "construction.schedule.milestone.statusTitle",
    delete: "construction.schedule.milestone.deleteTitle",
  };

  const transitions: readonly ConstructionMilestoneStatus[] =
    milestone?.allowed_transitions ?? [];

  const canConfirm =
    mode === "delete" ||
    (mode === "status" && values.to_status !== "") ||
    ((mode === "create" || mode === "edit") &&
      values.code.trim() !== "" &&
      values.name.trim() !== "" &&
      values.planned_date !== "");

  return (
    <ConstructionDialog
      open
      title={t(titleKey[mode])}
      message={milestone === null ? undefined : `${milestone.code} — ${milestone.name}`}
      confirmLabel={
        mode === "delete" ? t("construction.common.delete") : t("construction.common.save")
      }
      danger={mode === "delete"}
      pending={pending}
      error={error}
      confirmDisabled={!canConfirm}
      onConfirm={() => onSubmit(mode, values)}
      onCancel={onCancel}
    >
      {mode === "delete" ? (
        <p style={{ margin: 0 }}>{t("construction.common.confirmDelete")}</p>
      ) : null}

      {mode === "create" || mode === "edit" ? (
        <div className="stack" style={{ gap: 12 }}>
          <ConstructionField
            label={t("construction.schedule.milestone.field.code")}
            htmlFor="milestone-code"
            error={fieldErrors.code}
            required
          >
            {({ describedBy, invalid }) => (
              <input
                id="milestone-code"
                value={values.code}
                maxLength={64}
                aria-describedby={describedBy}
                aria-invalid={invalid}
                disabled={pending}
                onChange={(event) => set("code", event.target.value)}
                style={controlStyle(invalid)}
              />
            )}
          </ConstructionField>

          <ConstructionField
            label={t("construction.schedule.milestone.field.name")}
            htmlFor="milestone-name"
            error={fieldErrors.name}
            required
          >
            {({ describedBy, invalid }) => (
              <input
                id="milestone-name"
                value={values.name}
                maxLength={255}
                aria-describedby={describedBy}
                aria-invalid={invalid}
                disabled={pending}
                onChange={(event) => set("name", event.target.value)}
                style={controlStyle(invalid)}
              />
            )}
          </ConstructionField>

          <ConstructionField
            label={t("construction.schedule.milestone.field.plannedDate")}
            htmlFor="milestone-planned-date"
            error={fieldErrors.planned_date}
            required
          >
            {({ describedBy, invalid }) => (
              <input
                id="milestone-planned-date"
                type="date"
                value={values.planned_date}
                aria-describedby={describedBy}
                aria-invalid={invalid}
                disabled={pending}
                onChange={(event) => set("planned_date", event.target.value)}
                style={controlStyle(invalid)}
              />
            )}
          </ConstructionField>

          <ConstructionField
            label={t("construction.schedule.milestone.field.node")}
            htmlFor="milestone-node"
            error={fieldErrors.node}
          >
            {({ describedBy, invalid }) => (
              <select
                id="milestone-node"
                value={values.node}
                aria-describedby={describedBy}
                aria-invalid={invalid}
                disabled={pending}
                onChange={(event) => set("node", event.target.value)}
                style={controlStyle(invalid)}
              >
                <option value="">{t("construction.common.none")}</option>
                {nodes.map((node) => (
                  <option key={node.id} value={node.id}>
                    {node.code} — {node.name}
                  </option>
                ))}
              </select>
            )}
          </ConstructionField>

          <ConstructionField
            label={t("construction.schedule.milestone.field.description")}
            htmlFor="milestone-description"
            error={fieldErrors.description}
          >
            {({ describedBy, invalid }) => (
              <textarea
                id="milestone-description"
                rows={3}
                value={values.description}
                aria-describedby={describedBy}
                aria-invalid={invalid}
                disabled={pending}
                onChange={(event) => set("description", event.target.value)}
                style={controlStyle(invalid)}
              />
            )}
          </ConstructionField>

          <label className="row" style={{ gap: 8, alignItems: "center" }}>
            <input
              type="checkbox"
              checked={values.is_critical}
              disabled={pending}
              onChange={(event) => set("is_critical", event.target.checked)}
              style={{ width: 16, height: 16, minWidth: 16, padding: 0, margin: 0 }}
            />
            <span>{t("construction.schedule.milestone.field.isCritical")}</span>
          </label>
        </div>
      ) : null}

      {mode === "status" ? (
        <div className="stack" style={{ gap: 12 }}>
          <ConstructionField
            label={t("construction.common.status")}
            htmlFor="milestone-to-status"
            error={fieldErrors.to_status}
            required
          >
            {({ describedBy, invalid }) => (
              <select
                id="milestone-to-status"
                value={values.to_status}
                aria-describedby={describedBy}
                aria-invalid={invalid}
                disabled={pending || transitions.length === 0}
                onChange={(event) => set("to_status", event.target.value)}
                style={controlStyle(invalid)}
              >
                {transitions.length === 0 ? (
                  <option value="">{t("construction.common.none")}</option>
                ) : null}
                {transitions.map((status) => (
                  <option key={status} value={status}>
                    {t(`construction.milestoneStatus.${status}`)}
                  </option>
                ))}
              </select>
            )}
          </ConstructionField>

          <ConstructionField
            label={t("construction.schedule.milestone.field.actualDate")}
            htmlFor="milestone-actual-date"
            error={fieldErrors.actual_date}
          >
            {({ describedBy, invalid }) => (
              <input
                id="milestone-actual-date"
                type="date"
                value={values.actual_date}
                aria-describedby={describedBy}
                aria-invalid={invalid}
                disabled={pending}
                onChange={(event) => set("actual_date", event.target.value)}
                style={controlStyle(invalid)}
              />
            )}
          </ConstructionField>

          <ConstructionField
            label={t("construction.common.reasonLabel")}
            htmlFor="milestone-reason"
            hint={t("construction.common.reasonPlaceholder")}
            error={fieldErrors.reason}
          >
            {({ describedBy, invalid }) => (
              <input
                id="milestone-reason"
                value={values.reason}
                maxLength={DEFAULT_REASON_MAX_LENGTH}
                aria-describedby={describedBy}
                aria-invalid={invalid}
                disabled={pending}
                onChange={(event) => set("reason", event.target.value)}
                style={controlStyle(invalid)}
              />
            )}
          </ConstructionField>
        </div>
      ) : null}
    </ConstructionDialog>
  );
}

export default MilestoneDialog;
