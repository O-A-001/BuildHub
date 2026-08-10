"use client";

// Гейти ЯГОНАи ҳар саҳифаи insights-и workforce.
//
// Гейти UI қарори ниҳоӣ нест — сервер иҷозатро аз нав месанҷад. Ин ҷо мо
// танҳо саҳифаро аз дархости бемаъно нигоҳ медорем ва сабабро ошкоро мегӯем.
// Варақаи CSS низ маҳз ҳамин ҷо ЯК маротиба ворид мешавад.

import type { ReactNode } from "react";
import { useAuth } from "@buildhub/auth";
import { useLocale } from "../../../../locale";
import { WorkforceErrorState } from "./primitives";
import { useWorkforceSharedStyles } from "./styles";

export interface WorkforceGuardProps {
  /** Рамзи иҷозат барои ХОНДАН; пешфарз `workforce.view`. */
  code?: string;
  children: ReactNode;
}

export function WorkforceGuard({ code = "workforce.view", children }: WorkforceGuardProps) {
  const { hasPermission } = useAuth();
  const { t } = useLocale();

  // Hook-ҳо пеш аз ҳар `return`-и барвақт — тартиби устувори React.
  useWorkforceSharedStyles();

  if (!hasPermission(code)) {
    return (
      <WorkforceErrorState
        variant="forbidden"
        requiredPermission={code}
        message={t("workforce.errors.permission_denied")}
      />
    );
  }

  return <>{children}</>;
}
