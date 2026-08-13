"use client";

// Гейти ЯГОНАи ҳар саҳифаи платформаи SaaS.
//
// Гейти UI қарори ниҳоӣ нест — сервер иҷозатро аз нав месанҷад. Ин ҷо мо
// танҳо саҳифаро аз дархости бемаъно ва корбарро аз тугмаи корнакарда нигоҳ
// медорем. Варақаи CSS низ маҳз ҳамин ҷо ЯК маротиба ворид мешавад.
//
// *** ЧАРО РАМЗИ ИҶОЗАТ НИШОН ДОДА МЕШАВАД ***
// Модул ҳафт иҷозати ҷудо дорад (`subscription.*`, `billing.*`, `usage.view`,
// `company.manage`). «Дастрасӣ манъ»-и бе ном корбарро водор мекард, ки
// ҳамаашро аз маъмур пурсад — ҳоло вай маҳз ҳамон як рамзро мебинад.

import type { ReactNode } from "react";
import { useAuth } from "@buildhub/auth";
import { useLocale } from "../../../locale";
import { SAAS_PERMISSIONS } from "./constants";
import { SaasErrorState } from "./primitives";
import { useSaasSharedStyles } from "./styles";

export interface SaasGuardProps {
  /** Рамзи иҷозат барои ХОНДАН; пешфарз `subscription.view`. */
  code?: string;
  children: ReactNode;
}

export function SaasGuard({ code = SAAS_PERMISSIONS.view, children }: SaasGuardProps) {
  const { hasPermission } = useAuth();
  const { t } = useLocale();

  // Hook-ҳо пеш аз ҳар `return`-и барвақт — тартиби устувори React.
  useSaasSharedStyles();

  if (!hasPermission(code)) {
    return (
      <SaasErrorState
        variant="forbidden"
        requiredPermission={code}
        message={t("saas.errors.permission_denied")}
      />
    );
  }

  return <>{children}</>;
}
