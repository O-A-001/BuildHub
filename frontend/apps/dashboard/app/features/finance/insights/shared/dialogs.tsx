"use client";

// Диалоги модалии ягона + диалоги ихтилофи версия (409 `stale_version`).
// Нусхаи МУВАҚҚАТИИ маҳаллӣ (ниг. шарҳи `./styles.ts`).
//
// Ҳамон механизми Phase 5/6: `<dialog>` бо фолбэки бе `showModal()` (jsdom),
// доми фокус, Esc, баргардонидани фокус ва манъи пӯшидан ҳангоми `pending`.

import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { CSSProperties, KeyboardEvent, MouseEvent, ReactNode, SyntheticEvent } from "react";
import { bhFont, bhRadius, bhShadow } from "@buildhub/ui";
import { useLocale } from "../../../../locale";
import { financeColors, srOnly, useFinanceSharedStyles } from "./styles";
import { financeRequestId, isStaleVersionError } from "./errors";

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(",");

export interface FinanceDialogProps {
  open: boolean;
  title: string;
  message?: string;
  children?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Амали бебозгашт: тугма сурх мешавад ва огоҳии ошкоро пайдо мешавад. */
  danger?: boolean;
  /** Дархост дар ҳоли иҷро — ҳама тугмаҳо баста мешаванд. */
  pending?: boolean;
  /** Паёми хатои АЛЛАКАЙ маҳаллисозишуда. */
  error?: string | null;
  confirmDisabled?: boolean;
  dismissible?: boolean;
  onConfirm?: (() => void) | undefined;
  onCancel: () => void;
  style?: CSSProperties;
}

export function FinanceDialog({
  open,
  title,
  message,
  children,
  confirmLabel,
  cancelLabel,
  danger = false,
  pending = false,
  error = null,
  confirmDisabled = false,
  dismissible = true,
  onConfirm,
  onCancel,
  style,
}: FinanceDialogProps) {
  const { t } = useLocale();
  useFinanceSharedStyles();

  const generatedId = useId();
  const titleId = `finance-dialog-title-${generatedId}`;
  const messageId = `finance-dialog-message-${generatedId}`;

  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const cancelRef = useRef<HTMLButtonElement | null>(null);
  const [nativeModal, setNativeModal] = useState(true);

  const requestClose = useCallback(() => {
    if (pending || !dismissible) return;
    onCancel();
  }, [pending, dismissible, onCancel]);

  useEffect(() => {
    const element = dialogRef.current;
    if (!open || element === null) return;

    const previouslyFocused = document.activeElement;
    const canShowModal = typeof element.showModal === "function";
    setNativeModal(canShowModal);

    if (canShowModal) {
      if (!element.hasAttribute("open")) element.showModal();
    } else if (!element.hasAttribute("open")) {
      element.setAttribute("open", "");
    }

    const firstField = bodyRef.current?.querySelector<HTMLElement>(FOCUSABLE_SELECTOR) ?? null;
    (firstField ?? cancelRef.current)?.focus();

    return () => {
      if (typeof element.close === "function" && element.hasAttribute("open")) element.close();
      else element.removeAttribute("open");
      if (previouslyFocused instanceof HTMLElement) previouslyFocused.focus();
    };
  }, [open]);

  if (!open) return null;

  const onKeyDown = (event: KeyboardEvent<HTMLDialogElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      requestClose();
      return;
    }
    if (event.key !== "Tab") return;

    const root = dialogRef.current;
    if (root === null) return;
    const nodes = [...root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)];
    if (nodes.length === 0) return;

    const first = nodes[0];
    const last = nodes[nodes.length - 1];
    if (first === undefined || last === undefined) return;

    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const onBackdropClick = (event: MouseEvent<HTMLDialogElement>) => {
    if (event.target === dialogRef.current) requestClose();
  };

  const onNativeCancel = (event: SyntheticEvent<HTMLDialogElement>) => {
    event.preventDefault();
    requestClose();
  };

  const dialog = (
    <dialog
      ref={dialogRef}
      className="bhfi-dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={message ? messageId : undefined}
      onKeyDown={onKeyDown}
      onClick={onBackdropClick}
      onCancel={onNativeCancel}
      style={{
        position: "fixed",
        inset: 0,
        margin: "auto",
        zIndex: 50,
        width: "calc(100% - 32px)",
        maxWidth: 560,
        maxHeight: "85vh",
        overflowY: "auto",
        border: `1px solid ${financeColors.border}`,
        borderRadius: bhRadius.xl,
        boxShadow: bhShadow.lg,
        padding: 24,
        background: financeColors.surface,
        color: financeColors.text,
        ...style,
      }}
    >
      <div className="stack" style={{ gap: 14 }}>
        <h2
          id={titleId}
          style={{ margin: 0, fontSize: bhFont.size.sectionTitle, fontWeight: 600, lineHeight: 1.25 }}
        >
          {title}
        </h2>

        {message ? (
          <p id={messageId} style={{ margin: 0 }}>
            {message}
          </p>
        ) : null}

        {danger ? (
          <p className="error" style={{ margin: 0, fontWeight: 600 }}>
            {t("finance.common.confirmIrreversible")}
          </p>
        ) : null}

        {children ? (
          <div ref={bodyRef} className="stack" style={{ gap: 10 }}>
            {children}
          </div>
        ) : null}

        {error ? (
          <p role="alert" className="error" style={{ margin: 0 }}>
            {error}
          </p>
        ) : null}

        <div
          className="row"
          style={{
            justifyContent: "flex-end",
            gap: 8,
            paddingTop: 6,
            borderTop: `1px solid ${financeColors.border}`,
          }}
        >
          <button
            ref={cancelRef}
            type="button"
            className="bh-btn"
            data-variant="secondary"
            onClick={onCancel}
            disabled={pending}
          >
            {cancelLabel ?? t("common.cancel")}
          </button>
          {onConfirm ? (
            <button
              type="button"
              className="bh-btn"
              data-variant={danger ? "danger" : "primary"}
              onClick={onConfirm}
              disabled={pending || confirmDisabled}
              aria-busy={pending || undefined}
            >
              {pending ? t("finance.common.saving") : (confirmLabel ?? t("common.confirm"))}
            </button>
          ) : null}
        </div>

        {pending ? (
          <span role="status" aria-live="polite" style={srOnly}>
            {t("finance.insights.submitInProgress")}
          </span>
        ) : null}
      </div>
    </dialog>
  );

  // Фолбэк: муҳит `showModal()` надорад — рӯйпӯшро худамон месозем. Сохтори
  // Fragment ҳамеша ду ҷойгоҳ дорад, то `<dialog>` аз нав сохта нашавад.
  return (
    <>
      {nativeModal ? null : (
        <div
          aria-hidden="true"
          onClick={requestClose}
          style={{ position: "fixed", inset: 0, background: financeColors.overlay, zIndex: 49 }}
        />
      )}
      {dialog}
    </>
  );
}

// --- диалоги ихтилофи версия -------------------------------------------------

export interface FinanceVersionConflictDialogProps {
  /** Хатои mutation; барои ҳар хатои ғайри `stale_version` ҳеҷ чиз render намешавад. */
  error: unknown;
  /** Маълумоти тозаро мегирад; метавонад `Promise` бошад. */
  onReload: () => void | Promise<unknown>;
  onDismiss: () => void;
  hasUnsavedChanges?: boolean;
  hint?: string;
}

/**
 * 409 `stale_version`: сатр аз ҷониби корбари дигар тағйир ёфт.
 *
 * Дар молия ин аз ҳама хатарнок аст: «нав кардани хомӯшона» метавонист
 * рақами дигарро болои навишти рақиб гузорад. Бинобар ин роҳи хомӯшона
 * ВУҶУД НАДОРАД ва бо `hasUnsavedChanges` диалог ошкоро огоҳ мекунад.
 */
export function FinanceVersionConflictDialog({
  error,
  onReload,
  onDismiss,
  hasUnsavedChanges = false,
  hint,
}: FinanceVersionConflictDialogProps) {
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
      setReloadError(t("finance.errors.unknown"));
      return;
    }
    if (!(outcome instanceof Promise)) return;
    setReloading(true);
    outcome.then(
      () => setReloading(false),
      () => {
        setReloading(false);
        setReloadError(t("finance.errors.unknown"));
      }
    );
  }, [onReload, t]);

  if (!open) return null;

  const requestId = financeRequestId(error);

  return (
    <FinanceDialog
      open
      title={t("finance.common.error")}
      message={t("finance.errors.stale_version")}
      confirmLabel={
        hasUnsavedChanges
          ? t("finance.insights.leaveWithoutSaving")
          : t("finance.insights.reload")
      }
      cancelLabel={hasUnsavedChanges ? t("finance.insights.stayOnPage") : t("common.cancel")}
      danger={hasUnsavedChanges}
      pending={reloading}
      error={reloadError}
      dismissible={!hasUnsavedChanges}
      onConfirm={confirm}
      onCancel={onDismiss}
    >
      {hasUnsavedChanges ? (
        <p style={{ margin: 0, fontWeight: 600 }}>{t("finance.insights.unsavedChanges")}</p>
      ) : null}

      {hint ? (
        <p className="muted" style={{ margin: 0 }}>
          {hint}
        </p>
      ) : null}

      {requestId ? (
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("finance.insights.requestId")}: <code style={{ userSelect: "all" }}>{requestId}</code>
        </p>
      ) : null}

      <p style={{ margin: 0, fontSize: 12, color: financeColors.textMuted }}>
        {t("finance.insights.reportHint")}
      </p>
    </FinanceDialog>
  );
}
