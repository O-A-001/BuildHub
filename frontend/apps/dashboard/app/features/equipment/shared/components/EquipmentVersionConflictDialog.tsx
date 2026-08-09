"use client";

// Диалоги ихтилофи версия (optimistic locking, 409 `stale_version`).
//
// Диалог ХУДАШ месанҷад, ки хато ихтилофи версия аст ё не — барои ҳар хатои
// дигар (ва барои `null`) ҳеҷ чиз render намешавад. «Нав кардан» кори волид
// аст; ҳангоми тағйироти нигоҳ надошта тугмаи тасдиқ ошкоро огоҳ мекунад.

import { useCallback, useState } from "react";
import { useLocale } from "../../../../locale";
import { equipmentColors } from "../styles";
import { equipmentRequestId, isStaleVersionError } from "../errors";
import { EquipmentDialog } from "./EquipmentDialog";

export interface EquipmentVersionConflictDialogProps {
  /** Хатои mutation — ҳар қимате; диалог худаш филтр мекунад. */
  error: unknown;
  /** Маълумоти тозаро мегирад; метавонад `Promise` бошад. */
  onReload: () => void | Promise<unknown>;
  onDismiss: () => void;
  hasUnsavedChanges?: boolean;
  hint?: string;
}

export function EquipmentVersionConflictDialog({
  error,
  onReload,
  onDismiss,
  hasUnsavedChanges = false,
  hint,
}: EquipmentVersionConflictDialogProps) {
  const { t } = useLocale();
  const [reloading, setReloading] = useState(false);
  const [reloadError, setReloadError] = useState<string | null>(null);

  const open = isStaleVersionError(error);

  const confirm = useCallback(() => {
    setReloadError(null);
    let outcome: void | Promise<unknown>;
    try {
      outcome = onReload();
    } catch {
      setReloadError(t("equipment.errors.unknown"));
      return;
    }
    if (!(outcome instanceof Promise)) return;
    setReloading(true);
    outcome.then(
      () => setReloading(false),
      () => {
        setReloading(false);
        setReloadError(t("equipment.errors.unknown"));
      }
    );
  }, [onReload, t]);

  if (!open) return null;

  const requestId = equipmentRequestId(error);

  return (
    <EquipmentDialog
      open
      title={t("equipment.errors.title")}
      message={t("equipment.errors.stale_version")}
      confirmLabel={
        hasUnsavedChanges
          ? t("equipment.common.leaveWithoutSaving")
          : t("equipment.common.reload")
      }
      cancelLabel={
        hasUnsavedChanges ? t("equipment.common.stayOnPage") : t("equipment.common.cancel")
      }
      danger={hasUnsavedChanges}
      pending={reloading}
      error={reloadError}
      dismissible={!hasUnsavedChanges}
      onConfirm={confirm}
      onCancel={onDismiss}
    >
      {hasUnsavedChanges ? (
        <p style={{ margin: 0, fontWeight: 600 }}>{t("equipment.common.unsavedChanges")}</p>
      ) : null}

      {hint ? (
        <p className="muted" style={{ margin: 0 }}>
          {hint}
        </p>
      ) : null}

      {requestId ? (
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("equipment.errors.requestId")}:{" "}
          <span style={{ fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace" }}>
            {requestId}
          </span>
        </p>
      ) : null}

      <p style={{ margin: 0, fontSize: 12, color: equipmentColors.textMuted }}>
        {t("equipment.errors.reportHint")}
      </p>
    </EquipmentDialog>
  );
}

export default EquipmentVersionConflictDialog;
