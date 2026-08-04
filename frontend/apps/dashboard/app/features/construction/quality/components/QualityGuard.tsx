"use client";

// Гейти ЯГОНАи ҳар саҳифаи бахш.
//
// *** ЧАРО ГЕЙТ ЯК ҶО ҶАМЪ ШУДААСТ ***
// Даҳ саҳифаи бахш ҳамон як саволро доранд: «оё корбар ҳуқуқи дидан дорад?».
// Такрори ин `if` дар даҳ ҷой маънои он дошт, ки дар яке аз онҳо санҷиш
// фаромӯш мешавад ва корбари бе иҷозат ба ҷои паёми фаҳмо экрани сафед ё
// матни хоми 403-и сервер мегирад.
//
// ГЕЙТИ UI ҚАРОРИ НИҲОӢ НЕСТ. Сервер ҳамеша иҷозатро аз нав месанҷад
// (`HasPermission` + `required_permissions`-и ҳар ViewSet). Ин ҷо мо танҳо
// саҳифаро аз дархости бемаъно ва корбарро аз тугмаи корнакарда нигоҳ медорем.
//
// Ҳамчунин ҳарду варақаи CSS ин ҷо ЯК маротиба ворид мешаванд — вагарна ҳар
// саҳифа онро такрор мекард.

import type { ReactNode } from "react";
import { useAuth } from "@buildhub/auth";
import { useLocale } from "../../../../locale";
import { ConstructionErrorState, useConstructionSharedStyles } from "../../shared";
import { QUALITY_PERMISSIONS } from "../constants";
import { useQualityStyles } from "../styles";

export interface QualityGuardProps {
  /** Рамзи иҷозат барои ХОНДАН; пешфарз `construction.view`. */
  code?: string;
  children: ReactNode;
}

export function QualityGuard({ code = QUALITY_PERMISSIONS.view, children }: QualityGuardProps) {
  const { hasPermission } = useAuth();
  const { t } = useLocale();

  // Даъвати hook-ҳо ПЕШ аз ҳар `return`-и барвақт: React тартиби устуворро
  // талаб мекунад.
  useConstructionSharedStyles();
  useQualityStyles();

  if (!hasPermission(code)) {
    return (
      <ConstructionErrorState
        variant="forbidden"
        requiredPermission={code}
        message={t("construction.errors.forbidden")}
      />
    );
  }

  return <>{children}</>;
}
