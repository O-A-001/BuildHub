"use client";

// Диалоги модалии ягона ва диалоги ихтилофи версия.
//
// Ҳамон механизми Phase 5–12 (нусхабардорӣ, на import): `<dialog>` бо фолбэки
// бе `showModal()` (jsdom), доми фокус, Esc, баргардонидани фокус ва манъи
// пӯшидан ҳангоми `pending`.
//
// *** ЧАРО ТАСДИҚИ «БО НАВИШТАНИ НОМ» ИН ҶО НЕСТ ***
// Дар Phase 12 бекоркунии калиди API навиштани номро талаб мекард: он амали
// БЕБОЗГАШТ буд ва хатари асосӣ «нодуруст интихоб кардани сатр» буд. Дар ин
// домен ҳеҷ амали чунин хатарнок нест: бекоркунии делегатсия сатрро НЕСТ
// НАМЕКУНАД (он далели аудит мемонад) ва такрори он idempotent аст. Талаби
// навиштани ном ин ҷо танҳо садди беҳуда мешуд.

import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { CSSProperties, KeyboardEvent, MouseEvent, ReactNode, SyntheticEvent } from "react";
import { IconWarning, bhColors, bhFont, bhRadius, bhShadow } from "@buildhub/ui";
import { useLocale } from "../../../locale";
import { monoStyle, srOnly, useDocumentStyles } from "./styles";
import { documentRequestId, isStaleVersionError } from "./errors";

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(",");

export interface DocumentDialogProps {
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
  /** Барои формаҳои калон (интихобкунандаи навъҳо). */
  wide?: boolean;
  onConfirm?: (() => void) | undefined;
  onCancel: () => void;
  style?: CSSProperties;
}

export function DocumentDialog({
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
  wide = false,
  onConfirm,
  onCancel,
  style,
}: DocumentDialogProps) {
  const { t } = useLocale();
  useDocumentStyles();

  const generatedId = useId();
  const titleId = `bhd-dialog-title-${generatedId}`;
  const messageId = `bhd-dialog-message-${generatedId}`;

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
      className="bhd-dialog"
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
        maxWidth: wide ? 760 : 560,
        maxHeight: "85vh",
        overflowY: "auto",
        border: `1px solid ${bhColors.border}`,
        borderRadius: bhRadius.xl,
        boxShadow: bhShadow.lg,
        padding: 24,
        background: bhColors.surface,
        color: bhColors.text,
        ...style,
      }}
    >
      <div className="stack" style={{ gap: 14 }}>
        <h2 id={titleId} style={{ margin: 0, fontSize: bhFont.size.sectionTitle, fontWeight: 600 }}>
          {title}
        </h2>

        {message ? (
          <p id={messageId} style={{ margin: 0, fontSize: 14, color: bhColors.textStrong }}>
            {message}
          </p>
        ) : null}

        {danger ? (
          <p
            className="error"
            style={{ margin: 0, display: "flex", alignItems: "center", gap: 6, fontWeight: 600 }}
          >
            <IconWarning size={16} />
            {t("documents.common.confirmIrreversible")}
          </p>
        ) : null}

        {children ? (
          <div ref={bodyRef} className="stack" style={{ gap: 12 }}>
            {children}
          </div>
        ) : null}

        {error ? (
          <p role="alert" className="error" style={{ margin: 0, fontWeight: 600 }}>
            {error}
          </p>
        ) : null}

        <div
          className="row"
          style={{
            justifyContent: "flex-end",
            gap: 8,
            paddingTop: 12,
            borderTop: `1px solid ${bhColors.border}`,
          }}
        >
          {/* `ref` лозим аст — `Button`-и умумӣ ref намефиристад, бинобар ин `<button class="bh-btn">`. */}
          <button
            ref={cancelRef}
            type="button"
            className="bh-btn bhd-focusable"
            data-variant="secondary"
            onClick={onCancel}
            disabled={pending}
          >
            {cancelLabel ?? t("documents.common.action.cancel")}
          </button>
          {onConfirm ? (
            <button
              type="button"
              className="bh-btn bhd-focusable"
              data-variant={danger ? "danger" : "primary"}
              onClick={onConfirm}
              disabled={pending || confirmDisabled}
            >
              {pending ? t("documents.common.saving") : (confirmLabel ?? t("documents.common.action.confirm"))}
            </button>
          ) : null}
        </div>

        {pending ? (
          <span role="status" aria-live="polite" style={srOnly}>
            {t("documents.common.submitInProgress")}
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
          style={{ position: "fixed", inset: 0, background: bhColors.overlay, zIndex: 49 }}
        />
      )}
      {dialog}
    </>
  );
}

// --- диалоги ихтилофи версия -------------------------------------------------

export interface DocumentConflictDialogProps {
  /** Хатои mutation; барои ҳар хатои ғайри `stale_version` ҳеҷ чиз render намешавад. */
  error: unknown;
  /** Маълумоти тозаро мегирад; метавонад `Promise` бошад. */
  onReload: () => void | Promise<unknown>;
  onDismiss: () => void;
}

/**
 * 409 `stale_version`: делегатсияро корбари дигар тағйир дод.
 *
 * «Маҷбуран нигоҳ доштан» вуҷуд НАДОРАД — он тағйири шахси дигарро бесадо
 * мекушт: ду маъмур метавонанд ҳамзамон тирезаи як делегатсияро таҳрир кунанд
 * ва охирин навишт рӯйхати пурраи `document_types`-ро иваз мекунад.
 *
 * Намунаи `ConstructionVersionConflictDialog`, вале дар сарҳади худи домен ва
 * бо `isStaleVersionError`-и худи домен.
 */
export function DocumentConflictDialog({
  error,
  onReload,
  onDismiss,
}: DocumentConflictDialogProps) {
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
      setReloadError(t("documents.errors.unknown"));
      return;
    }
    if (!(outcome instanceof Promise)) return;
    setReloading(true);
    outcome.then(
      () => setReloading(false),
      () => {
        setReloading(false);
        setReloadError(t("documents.errors.unknown"));
      }
    );
  }, [onReload, t]);

  if (!open) return null;

  const requestId = documentRequestId(error);

  return (
    <DocumentDialog
      open
      title={t("documents.common.conflictTitle")}
      message={t("documents.errors.stale_version")}
      confirmLabel={t("documents.common.action.reload")}
      cancelLabel={t("documents.common.action.cancel")}
      pending={reloading}
      error={reloadError}
      onConfirm={confirm}
      onCancel={onDismiss}
    >
      {requestId ? (
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("documents.common.requestId")}:{" "}
          <span style={monoStyle}>
            {requestId}
          </span>
        </p>
      ) : null}
      <p style={{ margin: 0, fontSize: 12, color: bhColors.textMuted }}>
        {t("documents.common.conflictHint")}
      </p>
    </DocumentDialog>
  );
}
