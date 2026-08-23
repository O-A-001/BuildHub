"use client";

// Диалоги модалии ягона, диалоги ихтилофи версия ва диалоги тасдиқи амали
// бебозгашт БО САБАБИ ҲАТМӢ.
//
// Ҳамон механизми Phase 5–10 (нусхабардорӣ, на import): `<dialog>` бо фолбэки
// бе `showModal()` (jsdom), доми фокус, Esc, баргардонидани фокус ва манъи
// пӯшидан ҳангоми `pending`.

import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { CSSProperties, KeyboardEvent, MouseEvent, ReactNode, SyntheticEvent } from "react";
import { bhFont, bhRadius, monoStyle, useBhUiStyles } from "@buildhub/ui";
import { useLocale } from "../../../locale";
import { saasColors, srOnly, useSaasSharedStyles } from "./styles";
import { isStaleVersionError, saasRequestId } from "./errors";
import { SaasField, saasControlStyle } from "./primitives";

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(",");

export interface SaasDialogProps {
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

export function SaasDialog({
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
}: SaasDialogProps) {
  const { t } = useLocale();
  useSaasSharedStyles();
  useBhUiStyles();

  const generatedId = useId();
  const titleId = `saas-dialog-title-${generatedId}`;
  const messageId = `saas-dialog-message-${generatedId}`;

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
      className="bhsa-dialog"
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
        border: `1px solid ${saasColors.border}`,
        borderRadius: bhRadius.xl,
        padding: 24,
        background: saasColors.surface,
        color: saasColors.text,
        ...style,
      }}
    >
      <div className="stack" style={{ gap: 14 }}>
        <h2 id={titleId} style={{ margin: 0, fontSize: bhFont.size.sectionTitle, fontWeight: 600 }}>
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
              fontWeight: 600,
              padding: "8px 12px",
              borderRadius: bhRadius.md,
              background: saasColors.dangerSoft,
            }}
          >
            {t("saas.common.confirmIrreversible")}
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
            borderTop: `1px solid ${saasColors.border}`,
          }}
        >
          <button
            ref={cancelRef}
            type="button"
            className="bh-btn bhsa-focusable"
            data-variant="secondary"
            onClick={onCancel}
            disabled={pending}
          >
            {cancelLabel ?? t("saas.common.action.cancel")}
          </button>
          {onConfirm ? (
            <button
              type="button"
              className="bh-btn bhsa-focusable"
              data-variant={danger ? "danger" : "primary"}
              onClick={onConfirm}
              disabled={pending || confirmDisabled}
            >
              {pending ? t("saas.common.saving") : (confirmLabel ?? t("saas.common.action.confirm"))}
            </button>
          ) : null}
        </div>

        {pending ? (
          <span role="status" aria-live="polite" style={srOnly}>
            {t("saas.common.submitInProgress")}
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
          style={{ position: "fixed", inset: 0, background: saasColors.overlay, zIndex: 49 }}
        />
      )}
      {dialog}
    </>
  );
}

// --- диалоги ихтилофи версия -------------------------------------------------

export interface SaasVersionConflictDialogProps {
  /** Хатои mutation; барои ҳар хатои ғайри `stale_version` ҳеҷ чиз render намешавад. */
  error: unknown;
  /** Маълумоти тозаро мегирад; метавонад `Promise` бошад. */
  onReload: () => void | Promise<unknown>;
  onDismiss: () => void;
  hasUnsavedChanges?: boolean;
  hint?: string;
}

/**
 * 409 `stale_version` / `saas_stale_version`: сабт аз ҷониби корбари дигар
 * тағйир ёфт.
 *
 * «Маҷбуран нигоҳ доштан» вуҷуд надорад — он тағйири шахси дигарро бесадо
 * мекушт. Ягона роҳ — аз нав хондан.
 */
export function SaasVersionConflictDialog({
  error,
  onReload,
  onDismiss,
  hasUnsavedChanges = false,
  hint,
}: SaasVersionConflictDialogProps) {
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
      setReloadError(t("saas.errors.unknown"));
      return;
    }
    if (!(outcome instanceof Promise)) return;
    setReloading(true);
    outcome.then(
      () => setReloading(false),
      () => {
        setReloading(false);
        setReloadError(t("saas.errors.unknown"));
      }
    );
  }, [onReload, t]);

  if (!open) return null;

  const requestId = saasRequestId(error);

  return (
    <SaasDialog
      open
      title={t("saas.common.conflictTitle")}
      message={t("saas.errors.stale_version")}
      confirmLabel={
        hasUnsavedChanges
          ? t("saas.common.action.leaveWithoutSaving")
          : t("saas.common.action.reload")
      }
      cancelLabel={
        hasUnsavedChanges ? t("saas.common.action.stayOnPage") : t("saas.common.action.cancel")
      }
      danger={hasUnsavedChanges}
      pending={reloading}
      error={reloadError}
      dismissible={!hasUnsavedChanges}
      onConfirm={confirm}
      onCancel={onDismiss}
    >
      {hasUnsavedChanges ? (
        <p style={{ margin: 0, fontWeight: 600 }}>{t("saas.common.unsavedChanges")}</p>
      ) : null}

      {hint ? (
        <p className="muted" style={{ margin: 0 }}>
          {hint}
        </p>
      ) : null}

      {requestId ? (
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("saas.common.requestId")}: <code style={monoStyle}>{requestId}</code>
        </p>
      ) : null}

      <p style={{ margin: 0, fontSize: 12, color: saasColors.textMuted }}>
        {t("saas.common.conflictHint")}
      </p>
    </SaasDialog>
  );
}

// --- тасдиқи амали бебозгашт бо САБАБИ ҲАТМӢ ---------------------------------

export interface SaasConfirmDialogProps {
  open: boolean;
  title: string;
  message?: string;
  /** Матни тавзеҳии майдони сабаб. */
  reasonLabel?: string;
  reasonHint?: string;
  /**
   * Оё сабаб ҲАТМИСТ?
   *
   * Барои бекор кардани обуна — ҲА. Backend сабабро дар
   * `SubscriptionEvent.reason` нигоҳ медорад ва ҳисоботи churn маҳз аз он
   * сохта мешавад; тугмаи бе сабаб журнали холии бефоида месохт.
   */
  reasonRequired?: boolean;
  confirmLabel?: string;
  cancelLabel?: string;
  pending?: boolean;
  error?: string | null;
  /**
   * Дарвозаи ИЛОВАГИИ амал — зери майдони сабаб гузошта мешавад.
   *
   * *** ЧАРО ИН ҶО ҶОЙ ДОРАД ***
   * Баъзе амалҳо ду роҳи КОМИЛАН гуногун доранд, ки як тугма онҳоро фарқ
   * карда наметавонад: бекоркунии обуна дар ОХИРИ давра ва қатъи ФАВРӢ
   * (`services_subscription.cancel`). Роҳи дуюм рӯзҳои пардохтшударо
   * месӯзонад, бинобар ин он бояд интихоби ОШКОРИ корбар бошад — ҳамон
   * нақшаи `downgrade-force`-и саҳифаи планҳо. Бе ин ҷойгоҳ ҳар даъваткунанда
   * нусхаи ХУДРО аз диалоги тасдиқ месохт.
   */
  children?: ReactNode;
  onConfirm: (reason: string) => void;
  onCancel: () => void;
}

export function SaasConfirmDialog({
  open,
  title,
  message,
  reasonLabel,
  reasonHint,
  reasonRequired = true,
  confirmLabel,
  cancelLabel,
  pending = false,
  error = null,
  children,
  onConfirm,
  onCancel,
}: SaasConfirmDialogProps) {
  const { t } = useLocale();
  const generatedId = useId();
  const fieldId = `saas-confirm-reason-${generatedId}`;
  const [reason, setReason] = useState("");
  const [touched, setTouched] = useState(false);

  // Ҳар кушоиши нав аз майдони ТОЗА сар мешавад: сабаби амали гузашта ба
  // амали навбатӣ намечаспад.
  useEffect(() => {
    if (open) {
      setReason("");
      setTouched(false);
    }
  }, [open]);

  const empty = reason.trim() === "";
  const invalid = reasonRequired && empty;

  return (
    <SaasDialog
      open={open}
      title={title}
      message={message}
      danger
      pending={pending}
      error={error}
      confirmDisabled={invalid}
      confirmLabel={confirmLabel ?? t("saas.common.action.confirm")}
      cancelLabel={cancelLabel ?? t("saas.common.action.cancel")}
      onConfirm={() => {
        setTouched(true);
        if (invalid) return;
        onConfirm(reason.trim());
      }}
      onCancel={onCancel}
    >
      <SaasField
        label={reasonLabel ?? t("saas.common.reason")}
        htmlFor={fieldId}
        hint={reasonHint}
        required={reasonRequired}
        error={touched && invalid ? t("saas.common.reasonRequired") : undefined}
      >
        {({ describedBy, invalid: fieldInvalid }) => (
          <textarea
            id={fieldId}
            rows={3}
            value={reason}
            disabled={pending}
            aria-describedby={describedBy}
            aria-invalid={fieldInvalid || undefined}
            aria-required={reasonRequired || undefined}
            onChange={(event) => setReason(event.target.value)}
            onBlur={() => setTouched(true)}
            style={saasControlStyle(fieldInvalid)}
          />
        )}
      </SaasField>

      {children}
    </SaasDialog>
  );
}
