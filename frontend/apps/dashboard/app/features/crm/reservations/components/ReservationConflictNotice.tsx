"use client";

// Огоҳии ихтилофи ДОМЕН (409-и банд).
//
// ЧАРО ҶУДО АЗ `CrmVersionConflictDialog`. Он диалог танҳо барои
// `stale_version` аст ва як маслиҳат медиҳад — «нав кунед ва такрор кунед».
// Барои `unit_already_reserved` ин маслиҳат НОДУРУСТ мебуд: такрор ҳамон
// натиҷаро медиҳад, зеро объектро каси дигар гирифтааст. Ин ҷо ба ҷои такрор
// қадами воқеӣ пешниҳод мешавад: банди рақибро кушоед ё объекти дигар интихоб
// кунед.
//
// Матни ҳар ҳолат ҶУДО аст, зеро қадами навбатии ҳар ҳолат ҷудост:
//   * `unitTaken`         -> банди рақибро кушоед (рақами он маълум аст);
//   * `concurrent`        -> ду дархост ҳамзамон омаданд, рӯйхатро нав кунед;
//   * `unitNotAvailable`  -> ҳолати объект мувофиқ нест (рӯйхати ҳолатҳои
//                            иҷозатдодашуда аз СЕРВЕР меояд);
//   * `maxHold`           -> ҳадди умумии мӯҳлат (рақам аз СЕРВЕР);
//   * `duration`          -> мӯҳлати дархостшуда берун аз ҳад;
//   * `expired`           -> мӯҳлат гузашт, аввал дароз кунед.

import Link from "next/link";
import type { CSSProperties } from "react";
import { useLocale } from "../../../../locale";
import { CrmErrorState, crmColors } from "../../shared/components";
import { useCrmError } from "../../shared/errors";
import { reservationConflictInfo, type ReservationConflictKind } from "../errors";
import { unitStatusLabel } from "../labels";
import { reservationHref } from "../constants";

/** Калиди матни асосии ҳар навъи ихтилоф. */
const MESSAGE_KEYS: Readonly<Record<ReservationConflictKind, string>> = {
  unitTaken: "crm.reservations.conflict.unitTaken",
  concurrent: "crm.reservations.conflict.concurrent",
  unitNotAvailable: "crm.reservations.conflict.unitNotAvailable",
  maxHold: "crm.reservations.conflict.maxHold",
  duration: "crm.reservations.conflict.maxHold",
  expired: "crm.reservations.countdown.expiredHint",
};

export interface ReservationConflictNoticeProps {
  /** Хатои mutation. Агар ин ихтилофи домен набошад, компонент `null` медиҳад. */
  error: unknown;
  /** Амали такрорӣ (масалан навсозии маълумоти объект). */
  onRetry?: () => void;
  retryLabel?: string;
  style?: CSSProperties;
}

export function ReservationConflictNotice({
  error,
  onRetry,
  retryLabel,
  style,
}: ReservationConflictNoticeProps) {
  const { locale, t } = useLocale();
  const { message, requestId } = useCrmError();

  const info = reservationConflictInfo(error);
  if (info === null) return null;

  const rivalHref = info.reservationId === null ? null : reservationHref(info.reservationId);

  return (
    <CrmErrorState
      title={t("crm.reservations.conflict.title")}
      // Паёми асосӣ — тавзеҳи ҲОЛАТ; паёми умумии код дар зер мемонад, то
      // коди сервер гум нашавад.
      message={t(MESSAGE_KEYS[info.kind])}
      hint={message(error)}
      requestId={requestId(error)}
      {...(onRetry === undefined ? {} : { onRetry })}
      {...(retryLabel === undefined ? {} : { retryLabel })}
      details={
        <div className="stack" style={{ gap: 6, fontSize: 13 }}>
          {info.reservationNumber !== null ? (
            <span>
              {t("crm.reservations.column.number")}:{" "}
              <strong data-testid="conflict-reservation-number">{info.reservationNumber}</strong>
            </span>
          ) : null}

          {info.unitStatus !== null ? (
            <span>
              {t("crm.reservations.form.unitStatus")}:{" "}
              <strong>{unitStatusLabel(locale, t, info.unitStatus)}</strong>
            </span>
          ) : null}

          {info.allowedStatuses.length > 0 ? (
            <span>
              {t("crm.reservations.conflict.allowedStatuses")}:{" "}
              <strong>
                {info.allowedStatuses.map((code) => unitStatusLabel(locale, t, code)).join(", ")}
              </strong>
            </span>
          ) : null}

          {info.maxHours !== null ? (
            <span>
              {t("crm.reservations.conflict.maxHours")}: <strong>{info.maxHours}</strong>
            </span>
          ) : null}

          {rivalHref !== null ? (
            <Link href={rivalHref} className="crm-focusable" style={{ color: crmColors.accent }}>
              {t("crm.reservations.conflict.openRival")}
            </Link>
          ) : null}
        </div>
      }
      style={style}
    />
  );
}

export default ReservationConflictNotice;
