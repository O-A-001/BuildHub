"use client";

// Диалогҳои гиреҳи WBS: сохтан, таҳрир, кӯчонидан, ивази ҳолат ва бойгонӣ.
//
// *** ЧАРО ЯК КОМПОНЕНТ БАРОИ ПАНҶ АМАЛ ***
// Панҷ диалоги ҷудо панҷ нусхаи ҳамон коркарди хатоҳои майдон, ҳамон қулфи
// `pending` ва ҳамон доми фокус мешуд. Фарқи воқеии онҳо танҳо МАҶМӮИ МАЙДОНҲО
// аст, бинобар ин фарқ дар `mode` аст, на дар файл.
//
// *** ЧАРО `parent` ВА `status` ДАР ТАҲРИР НЕСТАНД ***
// Backend онҳоро аз `WbsNodeUpdateSerializer` ҚАСДАН берун гузоштааст:
// кӯчонидан (`move/`) ва ивази ҳолат (`status/`) ҳар кадом қоидаи худро доранд
// (давра, умқ, фарзанди фаъол). Агар форма онҳоро дар PATCH мефиристод, як
// дархости «номро иваз кун» метавонист дарахтро вайрон кунад.

import { useEffect, useState } from "react";
import type { WbsNode, WbsNodeStatus, WbsNodeType } from "@buildhub/types/src/construction";
import { WBS_NODE_STATUSES, WBS_NODE_TYPES } from "@buildhub/types/src/construction";
import { useLocale } from "../../../../locale";
import {
  ConstructionDialog,
  ConstructionField,
  controlStyle,
  type ConstructionFieldErrors,
} from "../../shared";
import { moveTargets } from "../tree";
import { DEFAULT_REASON_MAX_LENGTH } from "../constants";

export type WbsDialogMode = "create" | "edit" | "move" | "status" | "archive";

/** Он чизе, ки саҳифа ба сервер мефиристад. Ҳар калид АЙНАН майдони serializer. */
export interface WbsDialogSubmit {
  mode: WbsDialogMode;
  code: string;
  name: string;
  node_type: WbsNodeType;
  description: string;
  sort_order: string;
  weight: string;
  new_parent: string;
  to_status: WbsNodeStatus;
  reason: string;
}

export interface WbsNodeDialogProps {
  mode: WbsDialogMode | null;
  /** Гиреҳи ҳадаф; барои `create` — ВОЛИДИ нав (`null` = решаи лоиҳа). */
  node: WbsNode | null;
  /** Ҳамаи гиреҳҳои лоиҳа — барои интихоби волиди нав. */
  allNodes: readonly WbsNode[];
  pending: boolean;
  error: string | null;
  fieldErrors: ConstructionFieldErrors;
  onSubmit: (values: WbsDialogSubmit) => void;
  onCancel: () => void;
}

const EMPTY: WbsDialogSubmit = {
  mode: "create",
  code: "",
  name: "",
  node_type: "work_package",
  description: "",
  sort_order: "",
  weight: "",
  new_parent: "",
  to_status: "draft",
  reason: "",
};

export function WbsNodeDialog({
  mode,
  node,
  allNodes,
  pending,
  error,
  fieldErrors,
  onSubmit,
  onCancel,
}: WbsNodeDialogProps) {
  const { t } = useLocale();
  const [values, setValues] = useState<WbsDialogSubmit>(EMPTY);

  // Форма ҳангоми ҳар КУШОДАНИ нав аз нав пур мешавад. Бе ин корбар матни
  // диалоги пешинаро дар диалоги нав медид — маҳз ҳамон камбудӣ, ки коди
  // гиреҳи бегонаро ба гиреҳи нав мебурд.
  useEffect(() => {
    if (mode === null) return;
    setValues({
      ...EMPTY,
      mode,
      code: mode === "edit" && node !== null ? node.code : "",
      name: mode === "edit" && node !== null ? node.name : "",
      node_type: mode === "edit" && node !== null ? node.node_type : "work_package",
      description: mode === "edit" && node !== null ? node.description : "",
      sort_order: mode === "edit" && node !== null ? String(node.sort_order) : "",
      weight: mode === "edit" && node !== null ? node.weight : "",
      // Волиди ҷорӣ пешфарзи интихоб НЕСТ: сервер «ҳамон волид»-ро рад мекунад
      // ва корбар хатои беҳударо мегирифт.
      new_parent: "",
      to_status: mode === "status" && node !== null ? node.status : "draft",
      reason: "",
    });
  }, [mode, node]);

  if (mode === null) return null;

  const set = <K extends keyof WbsDialogSubmit>(key: K, value: WbsDialogSubmit[K]): void => {
    setValues((previous) => ({ ...previous, [key]: value }));
  };

  const titleKey: Readonly<Record<WbsDialogMode, string>> = {
    create: "construction.wbs.createTitle",
    edit: "construction.wbs.editTitle",
    move: "construction.wbs.moveTitle",
    status: "construction.wbs.statusTitle",
    archive: "construction.wbs.archiveTitle",
  };

  const targets = node === null ? [] : moveTargets(allNodes, node.id);

  const canConfirm =
    (mode === "create" && values.code.trim() !== "" && values.name.trim() !== "") ||
    (mode === "edit" && values.code.trim() !== "" && values.name.trim() !== "") ||
    mode === "move" ||
    mode === "status" ||
    mode === "archive";

  return (
    <ConstructionDialog
      open
      title={t(titleKey[mode])}
      message={
        mode === "create" && node !== null
          ? `${t("construction.wbs.field.parent")}: ${node.code} — ${node.name}`
          : node === null
            ? t("construction.wbs.rootLevel")
            : `${node.code} — ${node.name}`
      }
      confirmLabel={mode === "archive" ? t("construction.common.archive") : t("construction.common.save")}
      danger={mode === "archive"}
      pending={pending}
      error={error}
      confirmDisabled={!canConfirm}
      onConfirm={() => onSubmit(values)}
      onCancel={onCancel}
    >
      <div className="stack" style={{ gap: 12 }}>
        {mode === "create" || mode === "edit" ? (
          <>
            <ConstructionField
              label={t("construction.wbs.field.code")}
              htmlFor="wbs-code"
              hint={t("construction.wbs.hint.code")}
              error={fieldErrors.code}
              required
            >
              {({ describedBy, invalid }) => (
                <input
                  id="wbs-code"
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
              label={t("construction.wbs.field.name")}
              htmlFor="wbs-name"
              error={fieldErrors.name}
              required
            >
              {({ describedBy, invalid }) => (
                <input
                  id="wbs-name"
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
              label={t("construction.wbs.field.nodeType")}
              htmlFor="wbs-node-type"
              error={fieldErrors.node_type}
            >
              {({ describedBy, invalid }) => (
                <select
                  id="wbs-node-type"
                  value={values.node_type}
                  aria-describedby={describedBy}
                  aria-invalid={invalid}
                  disabled={pending}
                  onChange={(event) => set("node_type", event.target.value as WbsNodeType)}
                  style={controlStyle(invalid)}
                >
                  {WBS_NODE_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {t(`construction.nodeType.${type}`)}
                    </option>
                  ))}
                </select>
              )}
            </ConstructionField>

            <ConstructionField
              label={t("construction.wbs.field.description")}
              htmlFor="wbs-description"
              error={fieldErrors.description}
            >
              {({ describedBy, invalid }) => (
                <textarea
                  id="wbs-description"
                  value={values.description}
                  maxLength={4000}
                  rows={3}
                  aria-describedby={describedBy}
                  aria-invalid={invalid}
                  disabled={pending}
                  onChange={(event) => set("description", event.target.value)}
                  style={controlStyle(invalid)}
                />
              )}
            </ConstructionField>

            <ConstructionField
              label={t("construction.wbs.field.weight")}
              htmlFor="wbs-weight"
              hint={t("construction.wbs.hint.weight")}
              error={fieldErrors.weight}
            >
              {({ describedBy, invalid }) => (
                <input
                  id="wbs-weight"
                  // `type="text"`, на `number`: вазн `Decimal` аст ва
                  // `valueAsNumber` онро ба float табдил медод — ҳисоби
                  // пешрафт такрорнашаванда мешуд.
                  inputMode="decimal"
                  value={values.weight}
                  aria-describedby={describedBy}
                  aria-invalid={invalid}
                  disabled={pending}
                  onChange={(event) => set("weight", event.target.value)}
                  style={controlStyle(invalid)}
                />
              )}
            </ConstructionField>

            <ConstructionField
              label={t("construction.wbs.field.sortOrder")}
              htmlFor="wbs-sort-order"
              error={fieldErrors.sort_order}
            >
              {({ describedBy, invalid }) => (
                <input
                  id="wbs-sort-order"
                  inputMode="numeric"
                  value={values.sort_order}
                  aria-describedby={describedBy}
                  aria-invalid={invalid}
                  disabled={pending}
                  onChange={(event) => set("sort_order", event.target.value)}
                  style={controlStyle(invalid)}
                />
              )}
            </ConstructionField>
          </>
        ) : null}

        {mode === "move" ? (
          <ConstructionField
            label={t("construction.wbs.field.newParent")}
            htmlFor="wbs-new-parent"
            hint={t("construction.wbs.hint.rootParent")}
            error={fieldErrors.new_parent}
          >
            {({ describedBy, invalid }) => (
              <select
                id="wbs-new-parent"
                value={values.new_parent}
                aria-describedby={describedBy}
                aria-invalid={invalid}
                disabled={pending}
                onChange={(event) => set("new_parent", event.target.value)}
                style={controlStyle(invalid)}
              >
                <option value="">{t("construction.wbs.rootLevel")}</option>
                {targets.map((target) => (
                  <option key={target.id} value={target.id}>
                    {target.code} — {target.name}
                  </option>
                ))}
              </select>
            )}
          </ConstructionField>
        ) : null}

        {mode === "status" ? (
          <ConstructionField
            label={t("construction.wbs.field.status")}
            htmlFor="wbs-to-status"
            error={fieldErrors.to_status}
            required
          >
            {({ describedBy, invalid }) => (
              <select
                id="wbs-to-status"
                value={values.to_status}
                aria-describedby={describedBy}
                aria-invalid={invalid}
                disabled={pending}
                onChange={(event) => set("to_status", event.target.value as WbsNodeStatus)}
                style={controlStyle(invalid)}
              >
                {WBS_NODE_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {t(`construction.wbsStatus.${status}`)}
                  </option>
                ))}
              </select>
            )}
          </ConstructionField>
        ) : null}

        {mode === "move" || mode === "status" || mode === "archive" ? (
          <ConstructionField
            label={t("construction.common.reasonLabel")}
            htmlFor="wbs-reason"
            hint={t("construction.common.reasonPlaceholder")}
            error={fieldErrors.reason}
          >
            {({ describedBy, invalid }) => (
              <input
                id="wbs-reason"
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
        ) : null}

        {mode === "archive" ? (
          <p className="muted" style={{ margin: 0 }}>
            {t("construction.common.confirmArchive")}
          </p>
        ) : null}
      </div>
    </ConstructionDialog>
  );
}

export default WbsNodeDialog;
