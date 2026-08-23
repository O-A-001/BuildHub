"use client";

// Зангӯлаи қабати УМУМӢ — `(protected)/layout.tsx`.
//
// *** ЧАРО РАҚАМ ҲАМЕША АЗ СЕРВЕР МЕОЯД ***
// Шумориши маҳаллии сатрҳо рақами дурӯғ медиҳад: рӯйхат саҳифабандӣ шудааст ва
// чунин рақам танҳо саҳифаи аввалро мешумурд (§42). Ягона манбаъ
// `client.notifications.unreadCount()` аст, ва он худаш ду ҳолатро ҷудо
// мекунад: рақами ВОҚЕӢ ё `null` («сервер ҷавоб дода наметавонад»).
//
// *** ЧАРО `null` НИШОНАРО ПИНҲОН МЕКУНАД, НА «0»-РО МЕНАВИСАД ***
// Сарҳади рӯйхат ҳоло филтри `status`-ро НАМЕХОНАД (`views.py` `filterset_fields`
// надорад), бинобар ин `count`-и он шумораи ҲАМАИ огоҳиномаҳост. «12» дар
// ҳолате, ки 2 хабар нохонда аст, дурӯғи хомӯш мебуд; «0» бошад ҳолати
// «намедонем»-ро ба «ҳама чиз хонда шуд» табдил медод — ва корбар дигар ба
// саҳифа намерафт. Аз ин рӯ дар `null` нишона умуман НЕСТ ва `title` сабабро
// ошкоро мегӯяд.
//
// *** ЧАРО POLLING НЕСТ ***
// Рақам ДУ бор нав мешавад — ҳангоми боркунии қабати ҳимояшуда ва ҳангоми
// расидани рӯйдоди зиндаи `notification.*`. Пурсиши даврӣ ба сервер бори
// доимии бемаъно медод: канали WebSocket аллакай ҳамон хабарро меорад, ва бе
// он саҳифа бо навсозии дастӣ низ дуруст кор мекунад.

import { useCallback, useEffect } from "react";
import Link from "next/link";
import { useAuth } from "@buildhub/auth";
import { IconNotifications } from "@buildhub/ui";
import { useLocale } from "../../../locale";
import { REALTIME_NOTIFICATION_PREFIX, useRealtimeEvent } from "../../realtime";
import { NOTIFICATIONS_HOME } from "../navigation";
import { setUnreadCount, useUnreadCount, useNotificationStyles } from "../shared";

/**
 * Зангӯла ва шумораи нохонда.
 *
 * Даъваткунанда (`layout.tsx`) намоишро бо `showNotificationsBell(hasPermission)`
 * мебандад — ин компонент худаш иҷозатро САНҶИДА НАМЕТАВОНАД, зеро он ҳангоми
 * render аллакай дархост мефиристад. Гейт бояд ПЕШ аз mount бошад, вагарна
 * корбари бе `notification.view` дар ҳар кушодани ҳар саҳифа як 403 мегирифт.
 */
export function NotificationBell() {
  const { client } = useAuth();
  const { t } = useLocale();
  const unread = useUnreadCount();

  useNotificationStyles();

  const refresh = useCallback(async (): Promise<void> => {
    try {
      setUnreadCount(await client.notifications.unreadCount());
    } catch {
      // Хатои шабака ҳеҷ гоҳ ба экран намебарояд: зангӯла унсури ЁРИРАСОН аст
      // ва хатои он набояд қабати умумиро бишиканад. `null` рақамро пинҳон
      // мекунад — маҳз ҳамон ҷумлаи ростқавлона.
      setUnreadCount(null);
    }
  }, [client]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // Рӯйдоди зинда — ба ҷои polling. Агар канал танзим нашуда бошад, hook ором
  // мемонад ва ҳеҷ обуна намесозад.
  useRealtimeEvent(REALTIME_NOTIFICATION_PREFIX, () => {
    void refresh();
  });

  const hasCount = unread !== null && unread > 0;
  const label = t("notifications.nav.bell");
  // §28: рақам ягона ҳомили маъно нест — ҳолат дар `aria-label` МАТН мешавад.
  const ariaLabel =
    unread === null
      ? `${label}. ${t("notifications.nav.bellUnknown")}`
      : hasCount
        ? `${label}. ${t("notifications.nav.bellUnread")}: ${unread}`
        : label;

  return (
    <Link
      href={NOTIFICATIONS_HOME}
      className="bhm-bell bhm-focusable"
      aria-label={ariaLabel}
      title={unread === null ? t("notifications.nav.bellUnknown") : undefined}
      data-unread={unread === null ? "unknown" : String(unread)}
    >
      <IconNotifications size={20} />
      <span className="bhm-bell-label">{label}</span>
      {hasCount ? (
        <span className="bhm-bell-count" aria-hidden="true">
          {unread}
        </span>
      ) : null}
    </Link>
  );
}
