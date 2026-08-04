"use client";

// Диалоги модалии ЯГОНАИ модули сохтмон.
//
// §28 талаб мекунад: «ҳар диалог focus trap ва `aria-modal`». Барои он ки ин
// талабот дар ҳар диалоги нав аз нав татбиқ нашавад (ва як маротиба фаромӯш
// нашавад), тамоми механизм ин ҷо ЯК ҷо ҷамъ шудааст.
//
// ЧАРО `<dialog>`, на `<div role="dialog">`: браузер худаш top-layer,
// `inert`-и заминаро ва `::backdrop`-ро медиҳад. Вале се чиз ДАСТӢ иҷро
// мешавад:
//
//   1. `showModal()` дар ҳама муҳитҳо нест (дар jsdom он умуман татбиқ
//      нашудааст). Агар метод набошад, атрибути `open` мустақиман гузошта
//      мешавад ва рӯйпӯши худамон render мешавад. Ин фолбэки ВОҚЕӢ аст, на
//      «заглушка» барои тест.
//   2. Доми фокус (Tab/Shift+Tab давр мезанад) — то рафтор дар ҳар ду роҳ
//      АЙНАН як хел бошад.
//   3. Esc — маҳз бо коркарди худамон `pending` метавонад пӯшиданро манъ кунад.
//
// Фокус баъди пӯшидан ба унсуре бармегардад, ки диалогро кушода буд — вагарна
// корбари клавиатура ба аввали саҳифа партофта мешуд.
//
// Ҳангоми `pending` диалог пӯшида НАМЕШАВАД: дархост аллакай рафтааст ва
// пӯшидан танҳо натиҷаро аз корбар пинҳон мекард.

import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { CSSProperties, KeyboardEvent, MouseEvent, ReactNode, SyntheticEvent } from "react";
import { useLocale } from "../../../../locale";
import { constructionColors, srOnly, useConstructionSharedStyles } from "../styles";

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(",");

export interface ConstructionDialogProps {
  open: boolean;
  title: string;
  /** Матни асосии савол/шарҳ. */
  message?: string;
  /** Майдонҳои иловагӣ (масалан сабаб барои гузариши `requires_reason`). */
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
  /** Пахши замина ва Esc диалогро мебанданд. Пешфарз `true`. */
  dismissible?: boolean;
  /** `undefined` = тугмаи тасдиқ умуман нест (диалоги танҳо-хондан). */
  onConfirm?: (() => void) | undefined;
  onCancel: () => void;
  style?: CSSProperties;
}

export function ConstructionDialog({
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
}: ConstructionDialogProps) {
  const { t } = useLocale();
  useConstructionSharedStyles();

  const generatedId = useId();
  const titleId = `construction-dialog-title-${generatedId}`;
  const messageId = `construction-dialog-message-${generatedId}`;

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
      className="bhc-dialog"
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
        border: `1px solid ${constructionColors.border}`,
        borderRadius: 12,
        padding: 20,
        background: constructionColors.surface,
        color: constructionColors.text,
        ...style,
      }}
    >
      <div className="stack" style={{ gap: 12 }}>
        <h2 id={titleId} style={{ margin: 0, fontSize: 18 }}>
          {title}
        </h2>

        {message ? (
          <p id={messageId} style={{ margin: 0 }}>
            {message}
          </p>
        ) : null}

        {danger ? (
          <p className="error" style={{ margin: 0, fontWeight: 600 }}>
            {t("construction.common.irreversible")}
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

        <div className="row" style={{ justifyContent: "flex-end", gap: 8 }}>
          <button
            ref={cancelRef}
            type="button"
            className="bhc-focusable"
            onClick={onCancel}
            disabled={pending}
          >
            {cancelLabel ?? t("construction.common.cancel")}
          </button>
          {onConfirm ? (
            <button
              type="button"
              className="bhc-focusable"
              onClick={onConfirm}
              disabled={pending || confirmDisabled}
              style={{
                background: danger ? constructionColors.danger : constructionColors.accent,
                borderColor: danger ? constructionColors.danger : constructionColors.accent,
                color: "#fff",
                fontWeight: 600,
              }}
            >
              {pending
                ? t("construction.common.saving")
                : (confirmLabel ?? t("construction.common.confirm"))}
            </button>
          ) : null}
        </div>

        {pending ? (
          <span role="status" aria-live="polite" style={srOnly}>
            {t("construction.common.submitInProgress")}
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
  // месохт — ва атрибути `open`, ки мо императивӣ гузоштаем, гум мешуд.
  return (
    <>
      {nativeModal ? null : (
        <div
          aria-hidden="true"
          onClick={requestClose}
          style={{ position: "fixed", inset: 0, background: constructionColors.overlay, zIndex: 49 }}
        />
      )}
      {dialog}
    </>
  );
}

export default ConstructionDialog;
