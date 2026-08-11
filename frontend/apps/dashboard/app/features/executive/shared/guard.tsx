"use client";

// Гейти ЯГОНАи ҳар саҳифаи Маркази идораи роҳбарӣ.
//
// Гейти UI қарори ниҳоӣ нест — сервер иҷозатро аз нав месанҷад. Ин ҷо мо танҳо
// саҳифаро аз дархости бемаъно ва корбарро аз тугмаи корнакарда нигоҳ медорем.
// Варақаи CSS низ маҳз ҳамин ҷо ЯК маротиба ворид мешавад.
//
// *** ЧАРО РАМЗИ ИҶОЗАТ ДАР ЭКРАН НИШОН ДОДА МЕШАВАД ***
// Модул ҳафт бахши иҷозати ҶУДО дорад (`view_sales`, `view_financial` …).
// «Дастрасӣ манъ»-и бе ном роҳбарро водор мекард, ки ҳамаи ҳафтро аз маъмур
// пурсад. Рамз матни техникӣ аст, вале ҳамон чизест, ки маъмур ба нақш
// илова мекунад.

import type { ReactNode } from "react";
import { useAuth } from "@buildhub/auth";
import { useLocale } from "../../../locale";
import { EXECUTIVE_PERMISSIONS } from "./constants";
import { ExecutiveErrorState } from "./primitives";
import { useExecutiveSharedStyles } from "./styles";

export interface ExecutiveGuardProps {
  /** Рамзи иҷозат барои ХОНДАН; пешфарз `executive.view`. */
  code?: string;
  /**
   * Иҷозати ИЛОВАГИИ бахш (масалан `executive.view_financial`). Ҳарду лозим
   * аст: `view` дари модул аст, дуюмӣ дари бахш.
   */
  sectionCode?: string;
  children: ReactNode;
}

export function ExecutiveGuard({
  code = EXECUTIVE_PERMISSIONS.view,
  sectionCode,
  children,
}: ExecutiveGuardProps) {
  const { hasPermission } = useAuth();
  const { t } = useLocale();

  // Hook-ҳо пеш аз ҳар `return`-и барвақт — тартиби устувори React.
  useExecutiveSharedStyles();

  const missing = !hasPermission(code)
    ? code
    : sectionCode !== undefined && !hasPermission(sectionCode)
      ? sectionCode
      : null;

  if (missing !== null) {
    return (
      <ExecutiveErrorState
        variant="forbidden"
        requiredPermission={missing}
        message={t("executive.errors.permission_denied")}
      />
    );
  }

  return <>{children}</>;
}
