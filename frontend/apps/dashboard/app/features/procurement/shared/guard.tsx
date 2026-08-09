"use client";

// Гейти ЯГОНАи ҳар саҳифаи таъминот.
//
// Гейти UI қарори ниҳоӣ нест — сервер иҷозатро аз нав месанҷад. Ин ҷо мо
// танҳо саҳифаро аз дархости бемаъно ва корбарро аз тугмаи корнакарда нигоҳ
// медорем. Варақаи CSS низ маҳз ҳамин ҷо ЯК маротиба ворид мешавад.

import type { ReactNode } from "react";
import { useAuth } from "@buildhub/auth";
import { useLocale } from "../../../locale";
import { ProcurementErrorState } from "./primitives";
import { useProcurementSharedStyles } from "./styles";

export interface ProcurementGuardProps {
  /** Рамзи иҷозат барои ХОНДАН; пешфарз `procurement.view`. */
  code?: string;
  children: ReactNode;
}

export function ProcurementGuard({ code = "procurement.view", children }: ProcurementGuardProps) {
  const { hasPermission } = useAuth();
  const { t } = useLocale();

  // Hook-ҳо пеш аз ҳар `return`-и барвақт — тартиби устувори React.
  useProcurementSharedStyles();

  if (!hasPermission(code)) {
    return (
      <ProcurementErrorState
        variant="forbidden"
        requiredPermission={code}
        message={t("procurement.errors.forbidden")}
      />
    );
  }

  return <>{children}</>;
}
