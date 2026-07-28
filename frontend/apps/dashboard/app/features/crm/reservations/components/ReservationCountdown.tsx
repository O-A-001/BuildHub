"use client";

// Намоиши боқимондаи мӯҳлати банд.
//
// *** ИН РАҚАМ ҚАРОР НАМЕБАРОРАД ***
// Он аз соати ДАСТГОҲ ҳисоб мешавад ва танҳо барои ҳисси вақт аст. Ҳолати
// воқеии «мӯҳлат гузашт» аз `allowed-actions.is_expired` меояд, ки СЕРВЕР онро
// ҳисоб мекунад — маҳз он ба `serverExpired` дода мешавад. Барои ҳамин дар
// компонент ягон шарти намуди `remaining <= 0 -> мӯҳлат гузашт` НЕСТ.
//
// Вақте ки ҳисоби маҳаллӣ ба сифр мерасад, компонент `onLocalExpiry` садо
// медиҳад — саҳифа `allowed-actions`-ро аз нав мепурсад ва ҷавоби ҳақиқиро
// мегирад.
//
// SCREEN READER: рақами ҳар сония тағйирёбанда дар минтақаи `aria-live` НЕСТ —
// вагарна он ҳар сония хонда мешуд ва саҳифаро барои корбари ноӯин
// истифоданашаванда мекард. Танҳо ТАҒЙИРИ ҲОЛАТ (мӯҳлат гузашт / тафтиш)
// эълон мешавад.

import type { CSSProperties } from "react";
import { useLocale } from "../../../../locale";
import { CrmDateTime, crmColors } from "../../shared/components";
import { formatHoldDuration, useHoldCountdown } from "../useHoldCountdown";

export interface ReservationCountdownProps {
  /** `hold_expires_at`-и сервер. */
  expiresAt: string | null;
  /**
   * `is_expired`-и `allowed-actions` — ҲИСОБИ СЕРВЕР.
   *
   * `null` маънои «ҳанӯз намедонем» дорад (ҷавоб дар роҳ аст).
   */
  serverExpired: boolean | null;
  /** Ҳисоби маҳаллӣ ба сифр расид — вақти пурсидан аз сервер. */
  onLocalExpiry?: () => void;
  /** Манбаи вақт; дар тест детерминистӣ дода мешавад. */
  now?: () => number;
  style?: CSSProperties;
}

export function ReservationCountdown({
  expiresAt,
  serverExpired,
  onLocalExpiry,
  now,
  style,
}: ReservationCountdownProps) {
  const { t } = useLocale();

  const countdown = useHoldCountdown(expiresAt, {
    ...(now === undefined ? {} : { now }),
    ...(onLocalExpiry === undefined ? {} : { onReachedZero: onLocalExpiry }),
  });

  const unit = (key: "unitDay" | "unitHour" | "unitMinute" | "unitSecond"): string =>
    t(`crm.reservations.countdown.${key}`);

  if (expiresAt === null || expiresAt === "") {
    return (
      <p className="muted" style={{ margin: 0, ...style }}>
        {t("crm.reservations.countdown.none")}
      </p>
    );
  }

  const expired = serverExpired === true;
  // Ҳисоби маҳаллӣ ба сифр расид, вале сервер ҳанӯз тасдиқ накардааст.
  const awaitingServer = !expired && countdown.reachedZero;

  return (
    <div className="stack" data-testid="reservation-countdown" style={{ gap: 4, ...style }}>
      <div className="row" style={{ gap: 8, alignItems: "baseline", flexWrap: "wrap" }}>
        <span style={{ fontSize: 13, color: crmColors.textMuted }}>
          {t("crm.reservations.countdown.label")}
        </span>
        {expired ? (
          <strong style={{ color: crmColors.danger }}>
            {t("crm.reservations.countdown.expired")}
          </strong>
        ) : awaitingServer ? (
          <strong style={{ color: crmColors.textMuted }}>
            {t("crm.reservations.countdown.checking")}
          </strong>
        ) : (
          <strong
            data-testid="reservation-countdown-value"
            style={{ fontVariantNumeric: "tabular-nums" }}
            title={t("crm.reservations.countdown.approximate")}
          >
            {formatHoldDuration(countdown.remainingMs ?? 0, unit)}
          </strong>
        )}
      </div>

      <p className="muted" style={{ margin: 0, fontSize: 12 }}>
        <CrmDateTime value={expiresAt} mode="datetime" tone={expired ? "danger" : "muted"} />
      </p>

      <p className="muted" style={{ margin: 0, fontSize: 12 }}>
        {expired
          ? t("crm.reservations.countdown.expiredHint")
          : t("crm.reservations.countdown.approximate")}
      </p>

      {/* Танҳо тағйири ҲОЛАТ эълон мешавад, на рақами ҳар сония. */}
      <span role="status" aria-live="polite" className="muted" style={{ fontSize: 12 }}>
        {expired
          ? t("crm.reservations.countdown.expired")
          : awaitingServer
            ? t("crm.reservations.countdown.checking")
            : ""}
      </span>
    </div>
  );
}

export default ReservationCountdown;
