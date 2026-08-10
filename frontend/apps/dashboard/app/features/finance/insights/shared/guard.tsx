"use client";

// Гейти ЯГОНАи ҳар саҳифаи молия. Нусхаи МУВАҚҚАТИИ маҳаллӣ (ниг. `./styles.ts`).
//
// Гейти UI қарори ниҳоӣ нест — сервер иҷозатро аз нав месанҷад. Ин ҷо мо танҳо
// саҳифаро аз дархости бемаъно ва корбарро аз тугмаи корнакарда нигоҳ медорем.
// Варақаи CSS низ маҳз ҳамин ҷо ЯК маротиба ворид мешавад.

import type { ReactNode } from "react";
import { useAuth } from "@buildhub/auth";
import { useLocale } from "../../../../locale";
import { FinanceErrorState } from "./primitives";
import { useFinanceSharedStyles } from "./styles";

export interface FinanceGuardProps {
  /** Рамзи иҷозат барои ХОНДАН; пешфарз `finance.view`. */
  code?: string;
  children: ReactNode;
}

export function FinanceGuard({ code = "finance.view", children }: FinanceGuardProps) {
  const { hasPermission } = useAuth();
  const { t } = useLocale();

  // Hook-ҳо пеш аз ҳар `return`-и барвақт — тартиби устувори React.
  useFinanceSharedStyles();

  if (!hasPermission(code)) {
    return (
      <FinanceErrorState
        variant="forbidden"
        requiredPermission={code}
        message={t("finance.errors.permission_denied")}
      />
    );
  }

  return <>{children}</>;
}
