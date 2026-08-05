"use client";

// Амалҳои таҷҳизот: assign / return / start-maintenance.
//
// Тугмаҳо аз рӯи ҲОЛАТ + ИҶОЗАТ намоён мешаванд (гейти UI), вале қарори
// ниҳоӣ дар сервер аст: хатоҳои 422-и домен
// (`equipment_not_available`, `equipment_maintenance_due`,
// `equipment_already_assigned`) дар ХУДИ диалог graceful нишон дода мешаванд,
// ва 409 `stale_version` диалоги ихтилофи версияро мекушояд.
//
// Ҳар се amal `expected_version`-и таҷҳизотро мефиристад — таъини дукарата
// аз ду танзимгар маҳз бо ҳамин ошкор мешавад.

import { useMemo, useState } from "react";
import { useAuth } from "@buildhub/auth";
import { MAINTENANCE_KINDS, type Equipment, type Membership } from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  EquipmentDialog,
  EquipmentField,
  EquipmentVersionConflictDialog,
  controlStyle,
  equipmentColors,
  useEquipmentError,
  useEquipmentMutation,
} from "../shared";
import { EQUIPMENT_ACTION_STATUSES, EQUIPMENT_NAMESPACES, EQUIPMENT_PERMISSIONS } from "../constants";
import { useMemberOptions, useProjectOptions } from "../hooks";

/** `datetime-local` -> ISO; сатри холӣ -> `null`. */
export function toIsoOrNull(value: string): string | null {
  if (value === "") return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

export interface ItemActionDialogsProps {
  item: Equipment;
  /** Пас аз ҳар амали муваффақ — маълумоти саҳифаро нав мекунад. */
  onChanged: () => void | Promise<unknown>;
}

type OpenDialog = "assign" | "return" | "maintenance" | null;

const actionButtonStyle = {
  padding: "8px 16px",
  borderRadius: 8,
  border: `1px solid ${equipmentColors.borderStrong}`,
  background: equipmentColors.surface,
  cursor: "pointer",
  fontWeight: 600,
} as const;

export function ItemActionDialogs({ item, onChanged }: ItemActionDialogsProps) {
  const { t } = useLocale();
  const { client, hasPermission } = useAuth();
  const errors = useEquipmentError();

  const [open, setOpen] = useState<OpenDialog>(null);

  // --- ҳолати формаи assign ---
  const [project, setProject] = useState("");
  const [responsible, setResponsible] = useState("");
  const [expectedReturnAt, setExpectedReturnAt] = useState("");
  const [conditionOut, setConditionOut] = useState("");

  // --- return / maintenance ---
  const [conditionIn, setConditionIn] = useState("");
  const [kind, setKind] = useState<(typeof MAINTENANCE_KINDS)[number]>("preventive");
  const [notes, setNotes] = useState("");

  const projects = useProjectOptions();
  const members = useMemberOptions();

  const canAssign =
    hasPermission(EQUIPMENT_PERMISSIONS.issue) &&
    (EQUIPMENT_ACTION_STATUSES.assign as readonly string[]).includes(item.status);
  const canReturn =
    hasPermission(EQUIPMENT_PERMISSIONS.issue) &&
    (EQUIPMENT_ACTION_STATUSES.return as readonly string[]).includes(item.status);
  const canStartMaintenance =
    hasPermission(EQUIPMENT_PERMISSIONS.manage) &&
    (EQUIPMENT_ACTION_STATUSES.startMaintenance as readonly string[]).includes(item.status);

  const close = () => setOpen(null);

  const assign = useEquipmentMutation(
    () =>
      client.equipment.items.assign(
        item.id,
        {
          project,
          responsible,
          expected_return_at: toIsoOrNull(expectedReturnAt),
          condition_out: conditionOut,
        },
        item.row_version
      ),
    {
      onSuccess: () => {
        close();
        void onChanged();
      },
    }
  );

  const returnEquipment = useEquipmentMutation(
    () =>
      client.equipment.items.returnEquipment(
        item.id,
        { condition_in: conditionIn },
        item.row_version
      ),
    {
      onSuccess: () => {
        close();
        void onChanged();
      },
    }
  );

  const startMaintenance = useEquipmentMutation(
    () =>
      client.equipment.items.startMaintenance(item.id, { kind, notes }, item.row_version),
    {
      onSuccess: () => {
        close();
        void onChanged();
      },
    }
  );

  const memberOptions = useMemo(
    () => (members.data?.results ?? []) as readonly Membership[],
    [members.data]
  );

  // Хатои фаъоли диалоги кушода — барои диалоги ихтилофи версия.
  const activeError =
    open === "assign"
      ? assign.error
      : open === "return"
        ? returnEquipment.error
        : open === "maintenance"
          ? startMaintenance.error
          : null;

  /** Паёми хато барои диалог; 409 stale дар диалоги ҷудо коркард мешавад. */
  const dialogError = (error: unknown): string | null =>
    error === null || errors.isStale(error) ? null : errors.message(error);

  return (
    <>
      <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
        {canAssign ? (
          <button
            type="button"
            className="bhe-focusable"
            style={{
              ...actionButtonStyle,
              background: equipmentColors.accent,
              borderColor: equipmentColors.accent,
              color: "#fff",
            }}
            onClick={() => setOpen("assign")}
          >
            {t("equipment.items.action.assign")}
          </button>
        ) : null}
        {canReturn ? (
          <button
            type="button"
            className="bhe-focusable"
            style={actionButtonStyle}
            onClick={() => setOpen("return")}
          >
            {t("equipment.items.action.return")}
          </button>
        ) : null}
        {canStartMaintenance ? (
          <button
            type="button"
            className="bhe-focusable"
            style={actionButtonStyle}
            onClick={() => setOpen("maintenance")}
          >
            {t("equipment.items.action.startMaintenance")}
          </button>
        ) : null}
      </div>

      {/* --- Таъин ба лоиҳа --- */}
      <EquipmentDialog
        open={open === "assign"}
        title={t("equipment.items.action.assign")}
        message={t("equipment.items.statusHint")}
        pending={assign.loading}
        error={dialogError(assign.error)}
        confirmDisabled={project === "" || responsible === ""}
        onConfirm={() => void assign.mutate()}
        onCancel={() => {
          assign.reset();
          close();
        }}
      >
        <EquipmentField
          label={t("equipment.assignments.field.project")}
          htmlFor="assign-project"
          required
        >
          {({ describedBy, invalid }) => (
            <select
              id="assign-project"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={project}
              onChange={(event) => setProject(event.target.value)}
            >
              <option value="">{t("equipment.common.none")}</option>
              {(projects.data?.results ?? []).map((option) => (
                <option key={option.id} value={option.id}>
                  {option.name}
                </option>
              ))}
            </select>
          )}
        </EquipmentField>

        <EquipmentField
          label={t("equipment.assignments.field.responsible")}
          htmlFor="assign-responsible"
          required
        >
          {({ describedBy, invalid }) => (
            <select
              id="assign-responsible"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={responsible}
              onChange={(event) => setResponsible(event.target.value)}
            >
              <option value="">{t("equipment.common.none")}</option>
              {/* ID-и КОРБАР (`user.id`), на ID-и узвият. */}
              {memberOptions.map((member) => (
                <option key={member.id} value={member.user.id}>
                  {member.user.full_name === "" ? member.user.email : member.user.full_name}
                </option>
              ))}
            </select>
          )}
        </EquipmentField>

        <EquipmentField
          label={t("equipment.assignments.field.expectedReturnAt")}
          htmlFor="assign-expected-return"
        >
          {({ describedBy, invalid }) => (
            <input
              id="assign-expected-return"
              type="datetime-local"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={expectedReturnAt}
              onChange={(event) => setExpectedReturnAt(event.target.value)}
            />
          )}
        </EquipmentField>

        <EquipmentField
          label={t("equipment.assignments.field.conditionOut")}
          htmlFor="assign-condition-out"
        >
          {({ describedBy, invalid }) => (
            <input
              id="assign-condition-out"
              type="text"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={conditionOut}
              onChange={(event) => setConditionOut(event.target.value)}
            />
          )}
        </EquipmentField>
      </EquipmentDialog>

      {/* --- Баргардонидан --- */}
      <EquipmentDialog
        open={open === "return"}
        title={t("equipment.items.action.return")}
        pending={returnEquipment.loading}
        error={dialogError(returnEquipment.error)}
        onConfirm={() => void returnEquipment.mutate()}
        onCancel={() => {
          returnEquipment.reset();
          close();
        }}
      >
        <EquipmentField
          label={t("equipment.assignments.field.conditionIn")}
          htmlFor="return-condition-in"
        >
          {({ describedBy, invalid }) => (
            <input
              id="return-condition-in"
              type="text"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={conditionIn}
              onChange={(event) => setConditionIn(event.target.value)}
            />
          )}
        </EquipmentField>
      </EquipmentDialog>

      {/* --- Оғози хизматрасонӣ --- */}
      <EquipmentDialog
        open={open === "maintenance"}
        title={t("equipment.items.action.startMaintenance")}
        pending={startMaintenance.loading}
        error={dialogError(startMaintenance.error)}
        onConfirm={() => void startMaintenance.mutate()}
        onCancel={() => {
          startMaintenance.reset();
          close();
        }}
      >
        <EquipmentField
          label={t("equipment.maintenance.record.kind")}
          htmlFor="maintenance-kind"
          required
        >
          {({ describedBy, invalid }) => (
            <select
              id="maintenance-kind"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={kind}
              onChange={(event) =>
                setKind(event.target.value as (typeof MAINTENANCE_KINDS)[number])
              }
            >
              {MAINTENANCE_KINDS.map((code) => (
                <option key={code} value={code}>
                  {t(`${EQUIPMENT_NAMESPACES.maintenanceKind}.${code}`)}
                </option>
              ))}
            </select>
          )}
        </EquipmentField>

        <EquipmentField label={t("equipment.common.notes")} htmlFor="maintenance-notes">
          {({ describedBy, invalid }) => (
            <textarea
              id="maintenance-notes"
              rows={3}
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
            />
          )}
        </EquipmentField>
      </EquipmentDialog>

      {/* 409 stale_version — барои ҳар се амал як диалоги ягона. */}
      <EquipmentVersionConflictDialog
        error={activeError}
        onReload={() => {
          assign.reset();
          returnEquipment.reset();
          startMaintenance.reset();
          close();
          return onChanged();
        }}
        onDismiss={() => {
          assign.reset();
          returnEquipment.reset();
          startMaintenance.reset();
        }}
      />
    </>
  );
}

export default ItemActionDialogs;
