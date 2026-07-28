"use client";

// Намоиши сана/вақт дар минтақаи ШИРКАТ.
//
// *** ЧАРО НЕ `CrmDateTime`-и муштарак ***
// `CrmDateTime` минтақаи вақт қабул НАМЕКУНАД — он ҳамеша минтақаи браузерро
// мегирад. Барои аксари экранҳо ин дуруст аст, вале барои ҷадвал не: як вохӯрӣ
// набояд дар тақвим як сана ва дар рӯйхат санаи дигар дошта бошад. Ин компонент
// ҳамон `formatDate*`-и `shared/format`-ро истифода мебарад (ҳеҷ формати нав
// сохта намешавад), вале минтақаро ошкоро мегузаронад.
//
// `<time dateTime>` қасдан аст: он қимати мошинхонро дар DOM нигоҳ медорад,
// бинобар ин screen reader ва тест ба матни маҳаллисозишуда вобаста намемонанд.

import type { CSSProperties } from "react";
import { useLocale } from "../../../locale";
import { crmColors } from "../shared/components/styles";
import { formatDate, formatDateTime, formatDateTimeRange, formatTime } from "../shared/format";

export type ZonedMode = "date" | "datetime" | "time";

export interface ZonedDateTimeProps {
  value: string | null | undefined;
  /** Агар дода шавад, фосилаи «аз – то» чоп мешавад. */
  to?: string | null | undefined;
  timeZone: string;
  mode?: ZonedMode;
  /** Матн барои қимати холӣ; пешфарз — `crm.common.notSet`. */
  emptyLabel?: string;
  /** `danger` барои мӯҳлати гузашта. */
  tone?: "default" | "muted" | "danger";
  style?: CSSProperties;
}

export function ZonedDateTime({
  value,
  to,
  timeZone,
  mode = "datetime",
  emptyLabel,
  tone = "default",
  style,
}: ZonedDateTimeProps) {
  const { locale, t } = useLocale();

  if (value === null || value === undefined || value === "") {
    return (
      <span className="muted" style={style}>
        {emptyLabel ?? t("crm.common.notSet")}
      </span>
    );
  }

  const options = { timeZone };
  let text: string;
  if (to !== null && to !== undefined && to !== "") {
    text = formatDateTimeRange(value, to, locale, options);
  } else if (mode === "date") {
    text = formatDate(value, locale, options);
  } else if (mode === "time") {
    text = formatTime(value, locale, options);
  } else {
    text = formatDateTime(value, locale, options);
  }

  const color =
    tone === "danger" ? crmColors.danger : tone === "muted" ? crmColors.textMuted : undefined;

  return (
    <time dateTime={value} style={{ color, ...style }}>
      {text}
    </time>
  );
}

export default ZonedDateTime;
