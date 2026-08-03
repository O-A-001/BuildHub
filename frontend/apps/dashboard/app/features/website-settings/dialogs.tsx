"use client";

// Диалогҳои хурди худӣ барои саҳифаи танзимоти сомона.
//
// Компонентҳои `features/crm/*` ҚАСДАН import намешаванд (қоидаи тақсими
// соҳаҳо): ин ду диалог нусхаи хурди ҳамон услубанд — overlay, `role="dialog"`,
// тугмаҳои тасдиқ/бекор — бе ягон вобастагии беруна.

import React from "react";
import { useLocale } from "../../locale";

const overlayStyle: React.CSSProperties = {
  position: "fixed",
  inset: 0,
  background: "rgba(15, 23, 42, 0.45)",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  zIndex: 60,
};

const boxStyle: React.CSSProperties = {
  background: "#ffffff",
  borderRadius: 8,
  padding: "1.25rem",
  maxWidth: 420,
  width: "calc(100% - 2rem)",
  boxShadow: "0 10px 30px rgba(15, 23, 42, 0.25)",
};

const actionsStyle: React.CSSProperties = {
  display: "flex",
  gap: "0.5rem",
  justifyContent: "flex-end",
  marginTop: "1rem",
};

/** Диалоги тасдиқи амал (нашр / аз нашр гирифтан). */
export function ConfirmActionDialog({
  open,
  title,
  text,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  text: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const { t } = useLocale();
  if (!open) return null;
  return (
    <div style={overlayStyle}>
      <div role="dialog" aria-modal="true" aria-label={title} style={boxStyle}>
        <h3 style={{ marginTop: 0 }}>{title}</h3>
        <p>{text}</p>
        <div style={actionsStyle}>
          <button type="button" onClick={onCancel}>
            {t("common.cancel")}
          </button>
          <button type="button" onClick={onConfirm}>
            {t("common.confirm")}
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Диалоги 409 (`stale_version`): танзимотро корбари дигар тағйир дод.
 * Ягона роҳи дуруст — бор кардани маълумоти нав; ҳеҷ «маҷбуран навиштан» нест.
 */
export function StaleVersionDialog({
  open,
  onReload,
  onClose,
}: {
  open: boolean;
  onReload: () => void;
  onClose: () => void;
}) {
  const { t } = useLocale();
  if (!open) return null;
  return (
    <div style={overlayStyle}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t("websiteSettings.stale.title")}
        style={boxStyle}
      >
        <h3 style={{ marginTop: 0 }}>{t("websiteSettings.stale.title")}</h3>
        <p>{t("websiteSettings.stale.text")}</p>
        <div style={actionsStyle}>
          <button type="button" onClick={onClose}>
            {t("common.close")}
          </button>
          <button type="button" onClick={onReload}>
            {t("websiteSettings.stale.reload")}
          </button>
        </div>
      </div>
    </div>
  );
}
