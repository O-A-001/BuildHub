"use client";

// Диалоги модалии ЯГОНАИ модули таҷҳизот — ҳамон механизми
// `ConstructionDialog`: `<dialog>` бо фолбэки бе `showModal()` (jsdom),
// доми фокус, Esc бо назардошти `pending`, бозгашти фокус.

import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { CSSProperties, KeyboardEvent, MouseEvent, ReactNode, SyntheticEvent } from "react";
import { IconWarning, bhFont } from "@buildhub/ui";
import { useLocale } from "../../../../locale";
import { equipmentColors, srOnly, useEquipmentSharedStyles } from "../styles";

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(",");

export interface EquipmentDialogProps {
  open: boolean;
  title: string;
  message?: string;
  children?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Амали бебозгашт: тугма сурх мешавад ва огоҳии ошкоро пайдо мешавад. */
  danger?: boolean;
  /** Дархост дар ҳоли иҷро — диалог пӯшида намешавад. */
  pending?: boolean;
  /** Паёми хатои АЛЛАКАЙ маҳаллисозишуда. */
  error?: string | null;
  confirmDisabled?: boolean;
  dismissible?: boolean;
  onConfirm?: (() => void) | undefined;
  onCancel: () => void;
  style?: CSSProperties;
}

export function EquipmentDialog({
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
}: EquipmentDialogProps) {
  const { t } = useLocale();
  useEquipmentSharedStyles();

  const generatedId = useId();
  const titleId = `equipment-dialog-title-${generatedId}`;
  const messageId = `equipment-dialog-message-${generatedId}`;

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
      className="bhe-dialog"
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
        padding: 24,
        background: equipmentColors.surface,
        color: equipmentColors.text,
        ...style,
      }}
    >
      <div className="stack" style={{ gap: 14 }}>
        <h2
          id={titleId}
          style={{ margin: 0, fontSize: bhFont.size.sectionTitle, fontWeight: 600, lineHeight: 1.3 }}
        >
          {title}
        </h2>

        {message ? (
          <p id={messageId} style={{ margin: 0 }}>
            {message}
          </p>
        ) : null}

        {danger ? (
          <p
            className="error"
            style={{
              margin: 0,
              display: "flex",
              alignItems: "center",
              gap: 8,
              fontWeight: 600,
              padding: "8px 12px",
              borderRadius: 6,
              background: equipmentColors.dangerSoft,
            }}
          >
            <IconWarning size={16} />
            <span>{t("equipment.common.irreversible")}</span>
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
            borderTop: `1px solid ${equipmentColors.border}`,
          }}
        >
          <button
            ref={cancelRef}
            type="button"
            className="bh-btn bhe-focusable"
            data-variant="secondary"
            onClick={onCancel}
            disabled={pending}
          >
            {cancelLabel ?? t("equipment.common.cancel")}
          </button>
          {onConfirm ? (
            <button
              type="button"
              className="bh-btn bhe-focusable"
              data-variant={danger ? "danger" : "primary"}
              onClick={onConfirm}
              disabled={pending || confirmDisabled}
              aria-busy={pending || undefined}
            >
              {pending
                ? t("equipment.common.saving")
                : (confirmLabel ?? t("equipment.common.confirm"))}
            </button>
          ) : null}
        </div>

        {pending ? (
          <span role="status" aria-live="polite" style={srOnly}>
            {t("equipment.common.submitInProgress")}
          </span>
        ) : null}
      </div>
    </dialog>
  );

  // Фолбэк: муҳит `showModal()` надорад — рӯйпӯшро худамон месозем. Fragment
  // ҲАМЕША ду ҷойгоҳ дорад, то React `<dialog>`-ро аз нав насозад.
  return (
    <>
      {nativeModal ? null : (
        <div
          aria-hidden="true"
          onClick={requestClose}
          style={{ position: "fixed", inset: 0, background: equipmentColors.overlay, zIndex: 49 }}
        />
      )}
      {dialog}
    </>
  );
}

export default EquipmentDialog;
