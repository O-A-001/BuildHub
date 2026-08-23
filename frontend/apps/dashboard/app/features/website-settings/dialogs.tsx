"use client";

// Диалогҳои хурди худӣ барои саҳифаи танзимоти сомона.
//
// Компонентҳои `features/crm/*` ҚАСДАН import намешаванд (қоидаи тақсими
// соҳаҳо): ин ду диалог нусхаи хурди ҳамон услубанд — overlay, `role="dialog"`,
// тугмаҳои тасдиқ/бекор — бе ягон вобастагии беруна. Ранг, радиус ва соя аз
// системаи дизайн; мантиқи кушодан/пӯшидан бетағйир.

import React from "react";
import { Button, bhColors, bhFont, bhRadius, bhShadow } from "@buildhub/ui";
import { useLocale } from "../../locale";

const overlayStyle: React.CSSProperties = {
  position: "fixed",
  inset: 0,
  background: bhColors.overlay,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  zIndex: 60,
};

const boxStyle: React.CSSProperties = {
  background: bhColors.surface,
  color: bhColors.text,
  border: `1px solid ${bhColors.border}`,
  borderRadius: bhRadius.xl,
  padding: 24,
  maxWidth: 440,
  width: "calc(100% - 2rem)",
  boxShadow: bhShadow.lg,
  display: "grid",
  gap: 12,
};

const titleStyle: React.CSSProperties = {
  margin: 0,
  fontSize: bhFont.size.sectionTitle,
  fontWeight: 600,
};

const textStyle: React.CSSProperties = { margin: 0, fontSize: 14, color: bhColors.textStrong };

const actionsStyle: React.CSSProperties = {
  display: "flex",
  gap: 8,
  justifyContent: "flex-end",
  marginTop: 8,
  paddingTop: 12,
  borderTop: `1px solid ${bhColors.border}`,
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
        <h3 style={titleStyle}>{title}</h3>
        <p style={textStyle}>{text}</p>
        <div style={actionsStyle}>
          <Button variant="secondary" onClick={onCancel}>
            {t("common.cancel")}
          </Button>
          <Button variant="primary" onClick={onConfirm}>
            {t("common.confirm")}
          </Button>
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
        <h3 style={titleStyle}>{t("websiteSettings.stale.title")}</h3>
        <p style={textStyle}>{t("websiteSettings.stale.text")}</p>
        <div style={actionsStyle}>
          <Button variant="secondary" onClick={onClose}>
            {t("common.close")}
          </Button>
          <Button variant="primary" onClick={onReload}>
            {t("websiteSettings.stale.reload")}
          </Button>
        </div>
      </div>
    </div>
  );
}
