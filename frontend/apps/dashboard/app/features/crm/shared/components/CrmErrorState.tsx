"use client";

// Ҳолати хато барои саҳифа ё блоки маълумот.
//
// Компонент ПРЕЗЕНТАТСИОНӢ аст: он `ApiClientError`-ро худаш таҳлил намекунад.
// Саҳифа паёми аллакай маҳаллисозишударо (`crmErrorMessage`) ва `request_id`-ро
// медиҳад.
//
// `request_id` ҳатман нишон дода мешавад: бе он дастгирӣ дар лог сатри мувофиқи
// хаторо ёфта наметавонад. Тугмаи «нусха» аввал `navigator.clipboard`-ро
// меозмояд ва агар он набошад (Safari-и кӯҳна, контексти ғайри-secure), матнро
// ИНТИХОБ мекунад, то корбар Ctrl+C зада тавонад — на «placeholder», балки роҳи
// дуюми воқеӣ.
//
// Намуд: панел бо тасмаи 3px дар чап (хатар/огоҳӣ/хира аз рӯи `variant`),
// икон + унвон, паём, изоҳ, `request_id` дар `<code>`. Ранг ягона ҳомили
// маъно нест — унвони ҳар вариант матни худро дорад.

import { useCallback, useRef, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { IconCopy, IconError, IconLock, IconSearch } from "@buildhub/ui";
import { useLocale } from "../../../../locale";
import { crmColors, useCrmSharedStyles } from "./styles";

export type CrmErrorVariant = "error" | "forbidden" | "notFound";

const VARIANT_KEYS: Readonly<Record<CrmErrorVariant, { title: string; hint: string }>> = {
  error: { title: "crm.common.errorTitle", hint: "crm.common.errorHint" },
  forbidden: { title: "crm.common.forbiddenTitle", hint: "crm.common.forbiddenHint" },
  notFound: { title: "crm.common.notFoundTitle", hint: "crm.common.notFoundHint" },
};

/** Ранги тасма ва икон — танҳо тақвияти визуалии унвон. */
const VARIANT_LOOK: Readonly<Record<CrmErrorVariant, { stripe: string; Icon: typeof IconError }>> = {
  error: { stripe: crmColors.danger, Icon: IconError },
  forbidden: { stripe: crmColors.warning, Icon: IconLock },
  notFound: { stripe: crmColors.textSubtle, Icon: IconSearch },
};

export interface CrmErrorStateProps {
  variant?: CrmErrorVariant;
  /** Сарлавҳаи ошкоро; пешфарз аз рӯи `variant`. */
  title?: string;
  /** Паёми маҳаллисозишудаи сервер (`crmErrorMessage(...)`). */
  message?: string | null;
  /** Тавзеҳ; пешфарз аз рӯи `variant`. */
  hint?: string;
  /** `request_id`-и `ApiClientError` — барои дастгирӣ. */
  requestId?: string | null;
  /** Хатоҳои майдонҳо ва ғ. — блоки иловагӣ. */
  details?: ReactNode;
  onRetry?: () => void;
  retryLabel?: string;
  /** Амали иловагӣ (масалан «Бозгашт ба рӯйхат»). */
  action?: ReactNode;
  compact?: boolean;
  style?: CSSProperties;
}

export function CrmErrorState({
  variant = "error",
  title,
  message,
  hint,
  requestId,
  details,
  onRetry,
  retryLabel,
  action,
  compact = false,
  style,
}: CrmErrorStateProps) {
  const { t } = useLocale();
  useCrmSharedStyles();
  const [copied, setCopied] = useState(false);
  const requestIdRef = useRef<HTMLElement | null>(null);

  const keys = VARIANT_KEYS[variant];
  const look = VARIANT_LOOK[variant];
  const resolvedTitle = title ?? t(keys.title);
  const resolvedHint = hint ?? t(keys.hint);

  const copyRequestId = useCallback(() => {
    const node = requestIdRef.current;
    if (!node) return;
    const value = node.textContent ?? "";
    const clipboard = typeof navigator === "undefined" ? undefined : navigator.clipboard;
    if (clipboard && typeof clipboard.writeText === "function") {
      void clipboard.writeText(value).then(
        () => setCopied(true),
        () => selectNode(node)
      );
      return;
    }
    selectNode(node);
  }, []);

  return (
    <div
      role="alert"
      className="stack"
      data-variant={variant}
      style={{
        gap: 8,
        padding: compact ? "12px 14px" : "20px 22px",
        border: `1px solid ${crmColors.border}`,
        borderLeft: `3px solid ${look.stripe}`,
        borderRadius: 8,
        background: crmColors.surface,
        ...style,
      }}
    >
      <p
        style={{
          margin: 0,
          display: "flex",
          alignItems: "center",
          gap: 8,
          fontSize: compact ? 14 : 15,
          fontWeight: 600,
          color: crmColors.text,
        }}
      >
        <look.Icon size={18} style={{ color: look.stripe, flex: "0 0 auto" }} />
        <span>{resolvedTitle}</span>
      </p>
      {message ? <p style={{ margin: 0, color: crmColors.textStrong }}>{message}</p> : null}
      <p style={{ margin: 0, fontSize: 13, color: crmColors.textMuted }}>{resolvedHint}</p>

      {details}

      {requestId ? (
        <p style={{ margin: 0, fontSize: 12, color: crmColors.textMuted, display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
          <span>{t("crm.errors.requestId")}:</span>
          <code ref={requestIdRef} style={{ userSelect: "all" }}>
            {requestId}
          </code>
          <button
            type="button"
            className="bh-btn crm-focusable"
            data-variant="ghost"
            data-size="sm"
            onClick={copyRequestId}
          >
            <IconCopy size={14} />
            {copied ? t("crm.errors.requestIdCopied") : t("crm.errors.copyRequestId")}
          </button>
        </p>
      ) : null}

      {onRetry || action ? (
        <div className="row" style={{ gap: 8, marginTop: 4 }}>
          {onRetry ? (
            <button
              type="button"
              className="bh-btn crm-focusable"
              data-variant="secondary"
              data-size={compact ? "sm" : "md"}
              onClick={onRetry}
            >
              {retryLabel ?? t("crm.common.retry")}
            </button>
          ) : null}
          {action}
        </div>
      ) : null}
    </div>
  );
}

/** Матнро интихоб мекунад — роҳи захиравии нусхабардорӣ бе clipboard API. */
function selectNode(node: HTMLElement): void {
  if (typeof window === "undefined") return;
  const selection = window.getSelection();
  if (!selection || typeof document.createRange !== "function") return;
  const range = document.createRange();
  range.selectNodeContents(node);
  selection.removeAllRanges();
  selection.addRange(range);
}

export default CrmErrorState;
