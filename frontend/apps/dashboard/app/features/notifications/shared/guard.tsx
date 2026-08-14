"use client";

// Гейти ЯГОНАи ҳар саҳифаи МАРКАЗИ ОГОҲИНОМА.
//
// *** ЯК ДАРВОЗА, НА ДУ ***
// Дарвозаи ПЛАН ин ҷо НЕСТ ва ин қасдан аст:
//
//   * `apps/notifications/views.py` ошкоро `RequiresFeature`-ро эълон
//     намекунад — огоҳинома ҳастаи маҳсул аст;
//   * бастани он ба як имконият маънои «бе плани молия хабари даъватномаро ҳам
//     намебинӣ»-ро медошт;
//   * ҳар модуле, ки дар плани ширкат нест, умуман ҳодиса намесозад ва
//     огоҳиномаи он худ ба худ пайдо намешавад — маҳдудияти план ба таври
//     ТАБИӢ кор мекунад.
//
// Гейти UI қарори ниҳоӣ НЕСТ — сервер ҳамонро аз нав месанҷад (`HasPermission`).
// Ин ҷо мо танҳо саҳифаро аз дархости бемаъно ва корбарро аз тугмаи корнакарда
// нигоҳ медорем. Варақаи CSS низ маҳз ҳамин ҷо ЯК маротиба ворид мешавад.

import type { ReactNode } from "react";
import { useAuth } from "@buildhub/auth";
import { useLocale } from "../../../locale";
import { NOTIFICATION_PERMISSIONS } from "./constants";
import { NotificationErrorState } from "./ui";
import { useNotificationStyles } from "./styles";

export interface NotificationGuardProps {
  /** Рамзи иҷозат барои ин саҳифа; пешфарз `notification.view`. */
  code?: string;
  children: ReactNode;
}

export function NotificationGuard({
  code = NOTIFICATION_PERMISSIONS.view,
  children,
}: NotificationGuardProps) {
  const { hasPermission } = useAuth();
  const { t } = useLocale();

  // Hook-ҳо пеш аз ҳар `return`-и барвақт — тартиби устувори React.
  useNotificationStyles();

  if (!hasPermission(code)) {
    return (
      <NotificationErrorState
        variant="forbidden"
        requiredPermission={code}
        message={t("notifications.errors.permission_denied")}
      />
    );
  }

  return <>{children}</>;
}
