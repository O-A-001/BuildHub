"use client";

// Диалоги ихтилофи версия (optimistic locking, 409 `stale_version`).
//
// ЧӢ РӮЙ ДОД. Ҳар mutation-и объекти versioned `expected_version` мефиристад.
// Агар корбари дигар дар ҳамин фосила сатрро тағйир дода бошад, сервер 409
// бо коди `stale_version` бармегардонад ва ҳеҷ чиз нависта НАМЕШАВАД. Ин на
// камбудӣ, балки ҳимоя аз пӯшонидани кори каси дигар аст.
//
// ЧАРО ТАНҲО `stale_version`. Дигар хатоҳои 409 (`unit_already_reserved`,
// `reservation_conflict` ва ғ.) низои ДОМЕНанд: он ҷо «нав кунед ва такрор
// кунед» маслиҳати нодуруст мебуд, зеро такрор ҳамон натиҷаро медиҳад.
// Ҷудокунӣ дар `isStaleVersionError` аст.
//
// *** ГУМ НАКАРДАНИ КОРИ КОРБАР ***
// «Нав кардан» маълумоти серверро мегирад ва бо он майдонҳои формаро иваз
// мекунад — яъне он чизе, ки корбар навишта буд, гум мешавад. Бинобар ин:
//   * агар волид `hasUnsavedChanges` диҳад, диалог инро ОШКОРО огоҳ мекунад
//     ва тугмаи тасдиқ ба «бе нигоҳ доштан» табдил меёбад;
//   * тугмаи дуюм («бекор») диалогро мебандад ва маълумоти корбарро дар форма
//     ДАСТ НАМЕЗАНАД — ӯ метавонад матни худро нусхабардорӣ кунад ва баъд нав
//     кунад.
// Ҳеҷ роҳи «хомӯшона нав кардан» вуҷуд надорад.

import { useCallback, useState } from "react";
import { useLocale } from "../../../../locale";
import { CrmConfirmDialog } from "../components";
import { crmColors } from "../components/styles";
import { crmRequestId, isStaleVersionError } from "../errors";

export interface CrmVersionConflictDialogProps {
  /**
   * Хатои mutation.
   *
   * Диалог ХУДАШ мефаҳмад, ки ин ихтилофи версия аст ё не — волид набояд
   * ҳамон шартро такрор кунад. Барои ҳар хатои дигар (ва барои `null`)
   * компонент ҳеҷ чиз render намекунад.
   */
  error: unknown;
  /**
   * Маълумоти тозаро мегирад.
   *
   * Метавонад `Promise` бошад — диалог то анҷоми он «дар ҳоли иҷро» мемонад
   * ва пӯшида намешавад, вагарна корбар намедонист, ки нав кардан тамом шуд ё
   * не. Пӯшидани диалог кори волид аст (одатан дар ҳамон `onReload` баъди
   * гирифтани маълумот).
   */
  onReload: () => void | Promise<unknown>;
  /** Диалогро мебандад ва ҳеҷ чизро тағйир намедиҳад. */
  onDismiss: () => void;
  /**
   * Дар форма тағйироти нигоҳ надошта ҳаст.
   *
   * Вақте `true` бошад, диалог огоҳии ошкоро нишон медиҳад ва матни тугмаи
   * тасдиқро ба «бе нигоҳ доштан» иваз мекунад.
   */
  hasUnsavedChanges?: boolean;
  /** Матни иловагӣ (масалан номи майдоне, ки тағйир ёфт). */
  hint?: string;
}

export function CrmVersionConflictDialog({
  error,
  onReload,
  onDismiss,
  hasUnsavedChanges = false,
  hint,
}: CrmVersionConflictDialogProps) {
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
      setReloadError(t("crm.errors.unknown"));
      return;
    }
    if (!(outcome instanceof Promise)) return;
    setReloading(true);
    outcome.then(
      () => setReloading(false),
      () => {
        setReloading(false);
        setReloadError(t("crm.errors.unknown"));
      }
    );
  }, [onReload, t]);

  if (!open) return null;

  const requestId = crmRequestId(error);

  return (
    <CrmConfirmDialog
      open
      title={t("crm.errors.title")}
      message={t("crm.errors.stale_version")}
      confirmLabel={
        hasUnsavedChanges ? t("crm.common.leaveWithoutSaving") : t("crm.errors.reload")
      }
      cancelLabel={hasUnsavedChanges ? t("crm.common.stayOnPage") : t("crm.common.cancel")}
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
        <p style={{ margin: 0, fontWeight: 600 }}>{t("crm.common.unsavedChanges")}</p>
      ) : null}

      {hint ? (
        <p className="muted" style={{ margin: 0 }}>
          {hint}
        </p>
      ) : null}

      {requestId ? (
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("crm.errors.requestId")}:{" "}
          <span style={{ fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace" }}>
            {requestId}
          </span>
        </p>
      ) : null}

      <p style={{ margin: 0, fontSize: 12, color: crmColors.textMuted }}>
        {t("crm.errors.reportHint")}
      </p>
    </CrmConfirmDialog>
  );
}

export default CrmVersionConflictDialog;
