"use client";

// Диалоги ихтилофи версия (optimistic locking, 409 `stale_version`).
//
// ЧӢ РӮЙ ДОД. Ҳар mutation-и модули сохтмон `expected_version` мефиристад
// (`apps/common/versioning.py:lock_and_check`). Агар корбари дигар дар ҳамин
// фосила сатрро тағйир дода бошад, сервер 409 бо коди `stale_version`
// бармегардонад ва ҳеҷ чиз нависта НАМЕШАВАД.
//
// *** ЧАРО ТАНҲО `stale_version` ***
// Дар модули сохтмон ду хатои дигари 409 ҳам ҳаст:
//   * `daily_report_already_exists` — барои ҳамин сана ва баст ҳисобот аст;
//   * `document_revision_conflict` — ревизияи ҳуҷҷат бархӯрд мекунад.
// Барои ҳарду «саҳифаро нав кунед ва такрор кунед» маслиҳати НОДУРУСТ аст:
// такрор ҳамон натиҷаро медиҳад. Ҷудокунӣ дар `isStaleVersionError` аст ва
// диалог ХУДАШ онро месанҷад — волид набояд ҳамон шартро такрор кунад.
//
// *** ГУМ НАКАРДАНИ КОРИ КОРБАР ***
// «Нав кардан» маълумоти серверро мегирад ва бо он майдонҳои формаро иваз
// мекунад — яъне навиштаи корбар гум мешавад. Бинобар ин:
//   * агар волид `hasUnsavedChanges` диҳад, диалог инро ОШКОРО огоҳ мекунад
//     ва тугмаи тасдиқ ба «бе нигоҳ доштан» табдил меёбад;
//   * тугмаи «бекор» диалогро мебандад ва маълумоти формаро ДАСТ НАМЕЗАНАД —
//     корбар метавонад матни худро нусхабардорӣ кунад ва баъд нав кунад.
// Ҳеҷ роҳи «хомӯшона нав кардан» вуҷуд надорад.

import { useCallback, useState } from "react";
import { useLocale } from "../../../../locale";
import { constructionColors } from "../styles";
import { constructionRequestId, isStaleVersionError } from "../errors";
import { ConstructionDialog } from "./ConstructionDialog";

export interface ConstructionVersionConflictDialogProps {
  /**
   * Хатои mutation.
   *
   * Диалог ХУДАШ мефаҳмад, ки ин ихтилофи версия аст ё не. Барои ҳар хатои
   * дигар (ва барои `null`) компонент ҳеҷ чиз render намекунад.
   */
  error: unknown;
  /**
   * Маълумоти тозаро мегирад.
   *
   * Метавонад `Promise` бошад — диалог то анҷоми он «дар ҳоли иҷро» мемонад ва
   * пӯшида намешавад, вагарна корбар намедонист, ки нав кардан тамом шуд ё не.
   * Пӯшидани диалог кори волид аст (одатан дар ҳамон `onReload`).
   */
  onReload: () => void | Promise<unknown>;
  /** Диалогро мебандад ва ҳеҷ чизро тағйир намедиҳад. */
  onDismiss: () => void;
  /** Дар форма тағйироти нигоҳ надошта ҳаст. */
  hasUnsavedChanges?: boolean;
  /** Матни иловагӣ (масалан номи майдоне, ки тағйир ёфт). */
  hint?: string;
}

export function ConstructionVersionConflictDialog({
  error,
  onReload,
  onDismiss,
  hasUnsavedChanges = false,
  hint,
}: ConstructionVersionConflictDialogProps) {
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
      setReloadError(t("construction.errors.unknown"));
      return;
    }
    if (!(outcome instanceof Promise)) return;
    setReloading(true);
    outcome.then(
      () => setReloading(false),
      () => {
        setReloading(false);
        setReloadError(t("construction.errors.unknown"));
      }
    );
  }, [onReload, t]);

  if (!open) return null;

  const requestId = constructionRequestId(error);

  return (
    <ConstructionDialog
      open
      title={t("construction.errors.title")}
      message={t("construction.errors.stale_version")}
      confirmLabel={
        hasUnsavedChanges
          ? t("construction.common.leaveWithoutSaving")
          : t("construction.common.reload")
      }
      cancelLabel={
        hasUnsavedChanges ? t("construction.common.stayOnPage") : t("construction.common.cancel")
      }
      danger={hasUnsavedChanges}
      pending={reloading}
      error={reloadError}
      // Ҳангоми тағйироти нигоҳ надошта пахши тасодуфии Esc ё замина набояд
      // диалогро бандад: он вақт корбар «чизе шуд, вале чӣ?» мемонад.
      dismissible={!hasUnsavedChanges}
      onConfirm={confirm}
      onCancel={onDismiss}
    >
      {hasUnsavedChanges ? (
        <p style={{ margin: 0, fontWeight: 600 }}>{t("construction.common.unsavedChanges")}</p>
      ) : null}

      {hint ? (
        <p className="muted" style={{ margin: 0 }}>
          {hint}
        </p>
      ) : null}

      {requestId ? (
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("construction.errors.requestId")}:{" "}
          <span style={{ fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace" }}>
            {requestId}
          </span>
        </p>
      ) : null}

      <p style={{ margin: 0, fontSize: 12, color: constructionColors.textMuted }}>
        {t("construction.errors.reportHint")}
      </p>
    </ConstructionDialog>
  );
}

export default ConstructionVersionConflictDialog;
