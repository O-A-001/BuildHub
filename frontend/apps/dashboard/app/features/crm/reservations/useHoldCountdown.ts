"use client";

// Ҳисоби боқимондаи мӯҳлат — ТАНҲО НАМОИШӢ.
//
// *** ҚОИДАИ АСОСИИ ИН ФАЙЛ ***
// Соати браузери корбар МАНБАИ ҲАҚИҚАТ НЕСТ. Дар компютери корӣ соат метавонад
// чанд дақиқа (баъзан чанд соат) хато бошад, минтақаи вақт нодуруст гузошта
// шавад, ё дастгоҳ пас аз хоб соатро дертар ҳамоҳанг кунад. Агар саҳифа аз рӯи
// `Date.now()` қарор медод, ки банд «мӯҳлаташ гузашт», ду камбудии воқеӣ пайдо
// мешуд: агент тугмаи тасдиқро намедид, дар ҳоле ки сервер онро иҷозат медод —
// ё баръакс, тугмаро мезад ва 409 мегирифт.
//
// БИНОБАР ИН:
//   * ин hook ТАНҲО рақами намоиширо медиҳад ва ҳеҷ гоҳ намегӯяд «мӯҳлат
//     гузашт» ба маънои бизнесӣ;
//   * ҷавоби ниҳоӣ дар `allowed-actions.is_expired` аст (ҳисоби сервер);
//   * вақте ки ҳисоби МАҲАЛЛӢ ба сифр мерасад, hook як бор `onReachedZero`
//     садо медиҳад — саҳифа `allowed-actions`-ро аз нав мепурсад ва СЕРВЕР
//     мегӯяд, ки воқеан чӣ шуд.
//
// Таймер ҳангоми набудани мӯҳлат ё пас аз расидан ба сифр МЕИСТАД: таймери
// беҳуда ҳар сония render-и нав мезод.

import { useEffect, useRef, useState } from "react";

/** Як сония бо миллисония. */
const SECOND_MS = 1000;

export interface HoldCountdownOptions {
  /**
   * Манбаи вақт. Дар тест функсияи детерминистӣ дода мешавад.
   *
   * Пешфарз `Date.now` — маҳз ҳамон соати «нобоварӣ»-и болозикр; барои ҳамин
   * натиҷа тахминӣ номида мешавад.
   */
  now?: () => number;
  /**
   * Ҳангоми ба сифр расидани ҳисоби МАҲАЛЛӢ як бор садо медиҳад.
   *
   * Ин сигнали «аз сервер бипурс» аст, на хулосаи «мӯҳлат гузашт».
   */
  onReachedZero?: () => void;
}

export interface HoldCountdownState {
  /** Миллисонияи боқимонда; `null` агар мӯҳлат умуман набошад. */
  remainingMs: number | null;
  /** Ҳисоби маҳаллӣ ба сифр расид (ба маънои бизнесӣ ҳанӯз чизе маълум нест). */
  reachedZero: boolean;
}

/**
 * Боқимондаи мӯҳлатро ҳар сония нав мекунад.
 *
 * `expiresAt` — `hold_expires_at`-и сервер; `null` ё сатри нодуруст маънои
 * «мӯҳлат нест» дорад ва ҳеҷ таймер оғоз намешавад.
 */
export function useHoldCountdown(
  expiresAt: string | null | undefined,
  options: HoldCountdownOptions = {}
): HoldCountdownState {
  const { now = Date.now, onReachedZero } = options;

  // Лаҳзаи анҷом ҳамчун рақам; `NaN` -> мӯҳлат нест.
  const deadline =
    expiresAt === null || expiresAt === undefined || expiresAt === ""
      ? Number.NaN
      : new Date(expiresAt).getTime();
  const hasDeadline = Number.isFinite(deadline);

  const nowRef = useRef(now);
  nowRef.current = now;

  const notifyRef = useRef(onReachedZero);
  notifyRef.current = onReachedZero;

  const [remainingMs, setRemainingMs] = useState<number | null>(() =>
    hasDeadline ? Math.max(0, deadline - now()) : null
  );

  // Огоҳинома барои ҲАР мӯҳлат танҳо ЯК бор. Бе ин парчам таймер пас аз сифр
  // ҳар сония дархости `allowed-actions` мефиристод.
  const notifiedFor = useRef<number | null>(null);

  useEffect(() => {
    if (!hasDeadline) {
      setRemainingMs(null);
      return;
    }

    let timer: ReturnType<typeof setTimeout> | null = null;

    const tick = (): void => {
      const left = Math.max(0, deadline - nowRef.current());
      setRemainingMs(left);
      if (left <= 0) {
        if (notifiedFor.current !== deadline) {
          notifiedFor.current = deadline;
          notifyRef.current?.();
        }
        return;
      }
      // Қадами таймер аз боқимонда хурдтар намешавад: агар 300 мс монда бошад,
      // интизори як сонияи пурра рақамро як сония дар «1» нигоҳ медошт.
      timer = setTimeout(tick, Math.min(SECOND_MS, left));
    };

    tick();

    return () => {
      if (timer !== null) clearTimeout(timer);
    };
  }, [deadline, hasDeadline]);

  return { remainingMs, reachedZero: remainingMs !== null && remainingMs <= 0 };
}

/** Ҷузъҳои давра — барои матни намоиш. */
export interface HoldDurationParts {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

/**
 * Миллисонияро ба рӯз/соат/дақиқа/сония тақсим мекунад.
 *
 * Функсия СОФ аст ва бе render санҷида мешавад. Қимати манфӣ ба сифр оварда
 * мешавад — «-3 дақиқа» матни бемаънист.
 */
export function holdDurationParts(ms: number): HoldDurationParts {
  const total = Math.max(0, Math.floor(ms / SECOND_MS));
  return {
    days: Math.floor(total / 86400),
    hours: Math.floor((total % 86400) / 3600),
    minutes: Math.floor((total % 3600) / 60),
    seconds: total % 60,
  };
}

/**
 * Матни кӯтоҳи давра аз ДУ воҳиди калонтарин.
 *
 * Чаро ду: «2 рӯз 4 соат» ба саволи «вақт кифоя аст?» ҷавоб медиҳад, дар ҳоле
 * ки «2 рӯз 4 соат 13 дақиқа 7 сония» танҳо ҷои сатрро мегирад ва ҳар сония
 * тағйир меёбад. Дар соати охирин бошад, сония муҳим мешавад — он гоҳ
 * «13 дақиқа 7 сония» нишон дода мешавад.
 *
 * `unit` калиди i18n-и воҳидро ба матн табдил медиҳад; ҳеҷ матн ин ҷо сахткод
 * намешавад.
 */
export function formatHoldDuration(
  ms: number,
  unit: (key: "unitDay" | "unitHour" | "unitMinute" | "unitSecond") => string
): string {
  const { days, hours, minutes, seconds } = holdDurationParts(ms);
  const chunks: string[] = [];

  if (days > 0) {
    chunks.push(`${days} ${unit("unitDay")}`, `${hours} ${unit("unitHour")}`);
  } else if (hours > 0) {
    chunks.push(`${hours} ${unit("unitHour")}`, `${minutes} ${unit("unitMinute")}`);
  } else {
    chunks.push(`${minutes} ${unit("unitMinute")}`, `${seconds} ${unit("unitSecond")}`);
  }

  return chunks.join(" ");
}
