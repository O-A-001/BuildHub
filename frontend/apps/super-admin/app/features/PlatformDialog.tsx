"use client";

// Пӯсти ЯГОНАИ ҳамаи диалогҳои амали консол (Phase 17).
//
// *** ЧАРО БЛОКИ ҶАРАЁН, НА МОДАЛИ `position: fixed` ***
// Ҳамон қарори диалоги архиви план (ниг. `globals.css`): overlay-и модалӣ дар
// jsdom фокусро мебурд ва ҳар тести компонентӣ ба ҳилаи иловагӣ ниёз пайдо
// мекард, дар ҳоле ки `role="dialog"` + `aria-modal` ба скринридер ҳамон
// маъноро медиҳанд. Барои панели дохилӣ ин мубодилаи дуруст аст. Намуд —
// корти баландшудаи торик бо соя (`.dialog` дар `globals.css`); амалҳо дар
// рост: тасдиқ (аввалин дар DOM) дар канор, бекор дар паҳлӯи он.
//
// *** ЧАРО САРЛАВҲА `aria-labelledby` МЕГИРАД, НА `aria-label` ***
// Матн аллакай дар DOM аст ва такрори он дар атрибут маънои ду манбаи матн
// дошт — рӯзе яке аз онҳо тарҷума мешуд ва дигаре не.

import React from "react";

export interface PlatformDialogProps {
  /** ID-и ЯГОНАИ сарлавҳа — `aria-labelledby` маҳз ба он ишора мекунад. */
  titleId: string;
  title: string;
  children: React.ReactNode;
  /** Тугмаҳои амал (тасдиқ/бекор) — диалог онҳоро худаш намесозад. */
  footer: React.ReactNode;
}

export function PlatformDialog({
  titleId,
  title,
  children,
  footer,
}: PlatformDialogProps): React.ReactElement {
  return (
    <div className="dialog" role="dialog" aria-modal="true" aria-labelledby={titleId}>
      <h2 id={titleId}>{title}</h2>
      {children}
      <div className="reorder dialog-footer">{footer}</div>
    </div>
  );
}
