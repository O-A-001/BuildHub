"use client";

// Диалоги модалии ягона, диалоги ихтилофи версия ва диалоги тасдиқи амали
// бебозгашт БО НАВИШТАНИ НОМ.
//
// Ҳамон механизми Phase 5–11 (нусхабардорӣ, на import): `<dialog>` бо фолбэки
// бе `showModal()` (jsdom), доми фокус, Esc, баргардонидани фокус ва манъи
// пӯшидан ҳангоми `pending`.
//
// *** ЧАРО ТАСДИҚ БО НАВИШТАНИ НОМ, НА БО САБАБ ***
// Дар Phase 11 тасдиқи бекоркунии обуна САБАБ мехост — он ба ҳисоботи churn
// мерафт. Ин ҷо вазифа дигар аст: бекоркунии калид амали ФАВРӢ ва бебозгашт
// мебошад ва хатари асосӣ «нодуруст интихоб кардани сатр» аст (даҳ калид дар
// як ҷадвал, номҳои монанд). Навиштани ном маҳз ҳаминро мебандад ва он аз
// «Оё мутмаинед?» ба маротиб муассиртар аст.

import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { CSSProperties, KeyboardEvent, MouseEvent, ReactNode, SyntheticEvent } from "react";
import { IconWarning, bhColors, bhFont, bhRadius, bhShadow } from "@buildhub/ui";
import { useLocale } from "../../../locale";
import { monoStyle, srOnly, useIntegrationStyles } from "./styles";
import { integrationRequestId, isStaleVersionError } from "./errors";
import { IntegrationField, integrationControlStyle } from "./primitives";

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(",");

export interface IntegrationDialogProps {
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
  /** Барои формаҳои калон (интихобкунандаи 136 рӯйдод). */
  wide?: boolean;
  onConfirm?: (() => void) | undefined;
  onCancel: () => void;
  style?: CSSProperties;
}

export function IntegrationDialog({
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
}: IntegrationDialogProps) {
  const { t } = useLocale();
  useIntegrationStyles();

  const generatedId = useId();
  const titleId = `bhin-dialog-title-${generatedId}`;
  const messageId = `bhin-dialog-message-${generatedId}`;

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
      className="bhin-dialog"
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
            {t("integrations.common.confirmIrreversible")}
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
            className="bh-btn bhin-focusable"
            data-variant="secondary"
            onClick={onCancel}
            disabled={pending}
          >
            {cancelLabel ?? t("integrations.common.action.cancel")}
          </button>
          {onConfirm ? (
            <button
              type="button"
              className="bh-btn bhin-focusable"
              data-variant={danger ? "danger" : "primary"}
              onClick={onConfirm}
              disabled={pending || confirmDisabled}
            >
              {pending
                ? t("integrations.common.saving")
                : (confirmLabel ?? t("integrations.common.action.confirm"))}
            </button>
          ) : null}
        </div>

        {pending ? (
          <span role="status" aria-live="polite" style={srOnly}>
            {t("integrations.common.submitInProgress")}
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
          style={{
            position: "fixed",
            inset: 0,
            background: bhColors.overlay,
            zIndex: 49,
          }}
        />
      )}
      {dialog}
    </>
  );
}

// --- диалоги ихтилофи версия -------------------------------------------------

export interface IntegrationConflictDialogProps {
  /** Хатои mutation; барои ҳар хатои ғайри `stale_version` ҳеҷ чиз render намешавад. */
  error: unknown;
  /** Маълумоти тозаро мегирад; метавонад `Promise` бошад. */
  onReload: () => void | Promise<unknown>;
  onDismiss: () => void;
}

/**
 * 409 `stale_version` / `integration_stale_version`: endpoint-ро корбари дигар
 * тағйир дод.
 *
 * «Маҷбуран нигоҳ доштан» вуҷуд надорад — он обунаи шахси дигарро бесадо
 * мекушт: ду маъмур метавонанд ҳамзамон `events`-ро таҳрир кунанд ва охирин
 * навишт рӯйхати пурраро иваз мекунад.
 */
export function IntegrationConflictDialog({
  error,
  onReload,
  onDismiss,
}: IntegrationConflictDialogProps) {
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
      setReloadError(t("integrations.errors.unknown"));
      return;
    }
    if (!(outcome instanceof Promise)) return;
    setReloading(true);
    outcome.then(
      () => setReloading(false),
      () => {
        setReloading(false);
        setReloadError(t("integrations.errors.unknown"));
      }
    );
  }, [onReload, t]);

  if (!open) return null;

  const requestId = integrationRequestId(error);

  return (
    <IntegrationDialog
      open
      title={t("integrations.common.conflictTitle")}
      message={t("integrations.webhooks.conflictMessage")}
      confirmLabel={t("integrations.common.action.reload")}
      cancelLabel={t("integrations.common.action.cancel")}
      pending={reloading}
      error={reloadError}
      onConfirm={confirm}
      onCancel={onDismiss}
    >
      {requestId ? (
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("integrations.common.requestId")}:{" "}
          <span style={monoStyle}>
            {requestId}
          </span>
        </p>
      ) : null}
      <p style={{ margin: 0, fontSize: 12, color: bhColors.textMuted }}>
        {t("integrations.common.conflictHint")}
      </p>
    </IntegrationDialog>
  );
}

// --- тасдиқ бо НАВИШТАНИ НОМ ---------------------------------------------------

export interface IntegrationConfirmByNameDialogProps {
  open: boolean;
  title: string;
  message?: string;
  /** Матни ДАҚИҚ, ки корбар бояд нависад — одатан номи сатр. */
  expected: string;
  label?: string;
  confirmLabel?: string;
  pending?: boolean;
  error?: string | null;
  /** Сабаби ихтиёрӣ; агар `true` бошад, майдони дуюм пайдо мешавад. */
  withReason?: boolean;
  reasonLabel?: string;
  onConfirm: (reason: string) => void;
  onCancel: () => void;
}

export function IntegrationConfirmByNameDialog({
  open,
  title,
  message,
  expected,
  label,
  confirmLabel,
  pending = false,
  error = null,
  withReason = false,
  reasonLabel,
  onConfirm,
  onCancel,
}: IntegrationConfirmByNameDialogProps) {
  const { t } = useLocale();
  const generatedId = useId();
  const nameFieldId = `bhin-confirm-name-${generatedId}`;
  const reasonFieldId = `bhin-confirm-reason-${generatedId}`;
  const [typed, setTyped] = useState("");
  const [reason, setReason] = useState("");
  const [touched, setTouched] = useState(false);

  // Ҳар кушоиши нав аз майдони ТОЗА сар мешавад: номи амали гузашта ба амали
  // навбатӣ намечаспад ва «тасдиқи мерос» ғайриимкон мешавад.
  useEffect(() => {
    if (open) {
      setTyped("");
      setReason("");
      setTouched(false);
    }
  }, [open]);

  const matches = typed.trim() === expected.trim() && expected.trim() !== "";

  return (
    <IntegrationDialog
      open={open}
      title={title}
      message={message}
      danger
      pending={pending}
      error={error}
      confirmDisabled={!matches}
      confirmLabel={confirmLabel ?? t("integrations.common.action.confirm")}
      onConfirm={() => {
        setTouched(true);
        if (!matches) return;
        onConfirm(reason.trim());
      }}
      onCancel={onCancel}
    >
      <IntegrationField
        label={label ?? t("integrations.apiKeys.revokeConfirmLabel")}
        htmlFor={nameFieldId}
        hint={expected}
        required
        error={touched && !matches ? t("integrations.apiKeys.revokeConfirmMismatch") : undefined}
      >
        {({ describedBy, invalid }) => (
          <input
            id={nameFieldId}
            type="text"
            value={typed}
            disabled={pending}
            autoComplete="off"
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
            onChange={(event) => setTyped(event.target.value)}
            onBlur={() => setTouched(true)}
            style={integrationControlStyle(invalid)}
          />
        )}
      </IntegrationField>

      {withReason ? (
        <IntegrationField
          label={reasonLabel ?? t("integrations.common.reason")}
          htmlFor={reasonFieldId}
        >
          {({ describedBy }) => (
            <textarea
              id={reasonFieldId}
              rows={2}
              value={reason}
              disabled={pending}
              aria-describedby={describedBy}
              onChange={(event) => setReason(event.target.value)}
              style={integrationControlStyle(false)}
            />
          )}
        </IntegrationField>
      ) : null}
    </IntegrationDialog>
  );
}
