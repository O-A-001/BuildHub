"use client";

// Нишонаи ҳолат — компоненти ПУРРА презентатсионӣ.
//
// ҚОИДАИ АСОСӢ: ин ҷо ҳеҷ enum нест. Матн аз берун меояд:
//   1. `label` — матни ТАЙЁР (масалан аз `/meta/`-и backend);
//   2. `labelKey` — калиди i18n, агар домен калиди худро дошта бошад;
//   3. агар ҳеҷ яке набошад — калиди пешфарзи `construction.status.<code>`;
//   4. агар код ҳам набошад — `construction.common.unknown`, то коди хоми
//      backend (`ready_for_review`) ҳеҷ гоҳ ба корбар нарасад.
//
// *** §28: ҲОЛАТ ҲЕҶ ГОҲ ТАНҲО БО РАНГ ***
// Матн ҲАМЕША render мешавад — ҳеҷ реҷаи «танҳо нуқта» вуҷуд надорад. Нуқтаи
// ранга `aria-hidden` аст ва танҳо такрори визуалии оҳанг мебошад. Барои
// корбари даркнокунандаи ранг ва барои screen reader маълумот ЯКХЕЛА мемонад.

import type { CSSProperties, ReactNode } from "react";
import { useLocale } from "../../../../locale";
import {
  CONSTRUCTION_STATUS_TONES,
  CONSTRUCTION_TONES,
  badgeStyle,
  toneFromMap,
  type ConstructionTone,
} from "../styles";

export interface ConstructionStatusBadgeProps {
  /** Матни тайёри намоиш. Афзалияти аввал. */
  label?: string;
  /** Калиди i18n — вақте истифода мешавад, ки `label` набошад. */
  labelKey?: string;
  /** Коди мошинии ҳолат (`in_progress`, `passed`, …). */
  code?: string | null;
  /**
   * Namespace-и i18n барои калиди пешфарз.
   *
   * Домен метавонад онро иваз кунад: `construction.taskStatus`,
   * `construction.defectStatus` ва ғ. — зеро як код (`open`) дар ду домен
   * маънои гуногун дорад.
   */
  namespace?: string;
  /** Оҳанги ошкоро; харитаи пешфарзро бекор мекунад. */
  tone?: ConstructionTone;
  /** Нуқтаи ранга дар аввали нишона (ҳамеша `aria-hidden`). */
  withDot?: boolean;
  /** Тавзеҳи иловагӣ (`title`), масалан сабаби ҳолат. */
  title?: string;
  /** Унсури иловагӣ дар охири нишона (масалан рақам). */
  suffix?: ReactNode;
  style?: CSSProperties;
}

export function ConstructionStatusBadge({
  label,
  labelKey,
  code,
  namespace = "construction.status",
  tone,
  withDot = true,
  title,
  suffix,
  style,
}: ConstructionStatusBadgeProps) {
  const { t } = useLocale();

  const resolvedTone = tone ?? toneFromMap(CONSTRUCTION_STATUS_TONES, code);
  const palette = CONSTRUCTION_TONES[resolvedTone];

  const key = labelKey ?? (code ? `${namespace}.${code}` : null);
  const text = label ?? (key ? t(key) : t("construction.common.unknown"));

  return (
    <span
      style={{
        ...badgeStyle,
        background: palette.background,
        color: palette.color,
        borderColor: palette.border,
        ...style,
      }}
      title={title}
      data-tone={resolvedTone}
      data-code={code ?? undefined}
    >
      {withDot ? (
        <span
          aria-hidden="true"
          style={{
            width: 8,
            height: 8,
            borderRadius: 999,
            background: palette.dot,
            flex: "0 0 auto",
          }}
        />
      ) : null}
      <span>{text}</span>
      {suffix}
    </span>
  );
}

export default ConstructionStatusBadge;
