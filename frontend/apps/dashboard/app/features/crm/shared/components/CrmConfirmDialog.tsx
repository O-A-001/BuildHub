"use client";

// Диалоги тасдиқи амал — `<dialog>`-и модалӣ.
//
// ЧАРО `<dialog>`, на `<div role="dialog">`: браузер худаш top-layer, `inert`-и
// заминаро ва `::backdrop`-ро медиҳад. Вале ду чиз ба таври ДАСТӢ иҷро
// мешавад:
//
//   1. `showModal()` дар ҳама муҳитҳо нест (масалан дар муҳити санҷишии jsdom
//      он умуман татбиқ нашудааст). Барои ҳамин, агар метод набошад, атрибути
//      `open` мустақиман гузошта мешавад ва мо худамон рӯйпӯши (overlay)
//      худро render мекунем. Ин фолбэки ВОҚЕӢ аст, на «заглушка».
//   2. Доми фокус ва Esc низ дастӣ иҷро мешаванд — то рафтор дар ҳар ду роҳ
//      АЙНАН як хел бошад.
//
// Фокус баъди пӯшидан ба унсуре бармегардад, ки диалогро кушода буд — вагарна
// корбари клавиатура ба аввали саҳифа партофта мешуд.
//
// Ҳангоми `pending` диалог пӯшида НАМЕШАВАД (на бо Esc, на бо пахши замина):
// дархост аллакай рафтааст ва пӯшидан танҳо натиҷаро аз корбар пинҳон мекард.

import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { CSSProperties, KeyboardEvent, MouseEvent, ReactNode, SyntheticEvent } from "react";
import { IconWarning } from "@buildhub/ui";
import { useLocale } from "../../../../locale";
import { crmColors, srOnly, useCrmSharedStyles } from "./styles";

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(",");

export interface CrmConfirmDialogProps {
  open: boolean;
  title: string;
  /** Матни асосии савол. */
  message?: string;
  /** Майдонҳои иловагӣ (масалан сабаб барои `requires_reason`). */
  children?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Амали бебозгашт: тугма сурх мешавад ва огоҳии `crm.common.irreversible` пайдо мешавад. */
  danger?: boolean;
  /** Дархост дар ҳоли иҷро — ҳама тугмаҳо баста мешаванд. */
  pending?: boolean;
  /** Паёми хатои АЛЛАКАЙ маҳаллисозишуда. */
  error?: string | null;
  confirmDisabled?: boolean;
  /** Пахши замина ва Esc диалогро мебанданд. Пешфарз `true`. */
  dismissible?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  style?: CSSProperties;
}

export function CrmConfirmDialog({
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
}: CrmConfirmDialogProps) {
  const { t } = useLocale();
  useCrmSharedStyles();

  const generatedId = useId();
  const titleId = `crm-dialog-title-${generatedId}`;
  const messageId = `crm-dialog-message-${generatedId}`;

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

    // Фокуси ибтидоӣ: агар диалог майдон дошта бошад — ба майдони аввал,
    // вагарна ба «Бекор» (амали бехатартарин).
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
      // Ҳатто вақте `showModal()` кор мекунад, Esc-ро худамон коркард мекунем:
      // танҳо ҳамин тавр `pending` воқеан пӯшиданро манъ карда метавонад.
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
    // Ҳангоми `showModal()` пахши рӯйпӯш ба худи `<dialog>` мерасад.
    if (event.target === dialogRef.current) requestClose();
  };

  const onNativeCancel = (event: SyntheticEvent<HTMLDialogElement>) => {
    event.preventDefault();
    requestClose();
  };

  const dialog = (
    <dialog
      ref={dialogRef}
      className="crm-dialog"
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
        maxWidth: 520,
        maxHeight: "85vh",
        overflowY: "auto",
        border: `1px solid ${crmColors.border}`,
        borderRadius: 12,
        padding: 24,
        background: crmColors.surface,
        color: crmColors.text,
        ...style,
      }}
    >
      <div className="stack" style={{ gap: 14 }}>
        <h2 id={titleId} style={{ margin: 0, fontSize: 18, fontWeight: 600, lineHeight: 1.3 }}>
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
              background: crmColors.dangerSoft,
              borderLeft: `3px solid ${crmColors.danger}`,
            }}
          >
            <IconWarning size={16} style={{ flex: "0 0 auto" }} />
            <span>{t("crm.common.irreversible")}</span>
          </p>
        ) : null}

        {children ? (
          <div ref={bodyRef} className="stack" style={{ gap: 10 }}>
            {children}
          </div>
        ) : null}

        {error ? (
          <p role="alert" className="error" style={{ margin: 0, fontWeight: 600 }}>
            {error}
          </p>
        ) : null}

        <div className="row" style={{ justifyContent: "flex-end", gap: 8, marginTop: 6 }}>
          <button
            ref={cancelRef}
            type="button"
            className="bh-btn crm-focusable"
            data-variant="secondary"
            onClick={onCancel}
            disabled={pending}
          >
            {cancelLabel ?? t("crm.common.cancel")}
          </button>
          <button
            type="button"
            className="bh-btn crm-focusable"
            data-variant={danger ? "danger" : "primary"}
            onClick={onConfirm}
            disabled={pending || confirmDisabled}
            aria-busy={pending || undefined}
          >
            {pending ? t("crm.common.saving") : confirmLabel ?? t("crm.common.confirm")}
          </button>
        </div>

        {pending ? (
          <span role="status" aria-live="polite" style={srOnly}>
            {t("crm.common.submitInProgress")}
          </span>
        ) : null}
      </div>
    </dialog>
  );

  // Фолбэк: муҳит `showModal()` надорад — рӯйпӯшро худамон месозем, вагарна
  // диалог «шино» мемонд ва заминаи он пахшшаванда буд.
  //
  // ДИҚҚАТ: сохтори Fragment ҲАМЕША ду ҷойгоҳ дорад (рӯйпӯш + диалог), ҳатто
  // вақте рӯйпӯш `null` аст. Агар ба ҷои он `nativeModal ? dialog : <>…</>`
  // мебуд, ҳангоми иваз шудани `nativeModal` React худи `<dialog>`-ро аз нав
  // месохт — ва атрибути `open`, ки мо ба таври императивӣ гузоштаем, гум
  // мешуд.
  return (
    <>
      {nativeModal ? null : (
        <div
          aria-hidden="true"
          onClick={requestClose}
          style={{ position: "fixed", inset: 0, background: crmColors.overlay, zIndex: 49 }}
        />
      )}
      {dialog}
    </>
  );
}

export default CrmConfirmDialog;
