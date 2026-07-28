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

import { useCallback, useRef, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { useLocale } from "../../../../locale";
import { crmColors } from "./styles";

export type CrmErrorVariant = "error" | "forbidden" | "notFound";

const VARIANT_KEYS: Readonly<Record<CrmErrorVariant, { title: string; hint: string }>> = {
  error: { title: "crm.common.errorTitle", hint: "crm.common.errorHint" },
  forbidden: { title: "crm.common.forbiddenTitle", hint: "crm.common.forbiddenHint" },
  notFound: { title: "crm.common.notFoundTitle", hint: "crm.common.notFoundHint" },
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
  const [copied, setCopied] = useState(false);
  const requestIdRef = useRef<HTMLElement | null>(null);

  const keys = VARIANT_KEYS[variant];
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
        padding: compact ? "12px 0" : "24px 0",
        ...style,
      }}
    >
      <p style={{ margin: 0, fontWeight: 700, color: crmColors.danger }}>{resolvedTitle}</p>
      {message ? <p style={{ margin: 0 }}>{message}</p> : null}
      <p className="muted" style={{ margin: 0 }}>
        {resolvedHint}
      </p>

      {details}

      {requestId ? (
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("crm.errors.requestId")}:{" "}
          <code ref={requestIdRef} style={{ userSelect: "all" }}>
            {requestId}
          </code>{" "}
          <button type="button" className="crm-focusable" onClick={copyRequestId}>
            {copied ? t("crm.errors.requestIdCopied") : t("crm.errors.copyRequestId")}
          </button>
        </p>
      ) : null}

      {onRetry || action ? (
        <div className="row" style={{ gap: 8 }}>
          {onRetry ? (
            <button type="button" className="crm-focusable" onClick={onRetry}>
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
