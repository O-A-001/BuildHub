"use client";

// Гейти ЯГОНАи ҳар саҳифаи operations-и қувваи корӣ.
//
// Гейти UI қарори ниҳоӣ нест — сервер иҷозатро аз нав месанҷад. Ин ҷо мо танҳо
// саҳифаро аз дархости бемаъно ва корбарро аз тугмаи корнакарда нигоҳ медорем.
// Варақаи CSS низ маҳз ҳамин ҷо ЯК маротиба ворид мешавад.

import type { ReactNode } from "react";
import { useAuth } from "@buildhub/auth";
import { useLocale } from "../../../locale";
import { WorkforceErrorState } from "./primitives";
import { useWorkforceOpsStyles } from "./styles";

export interface WorkforceGuardProps {
  /**
   * Рамзи иҷозат барои ХОНДАН; пешфарз `workforce.view`.
   *
   * Саҳифаҳои ҳозирӣ/бастҳо `workforce.view_attendance`, корвақт/изофакорӣ
   * `workforce.view_timesheets` мегузоранд — айнан ҳамон калидҳое, ки
   * `required_permissions`-и backend талаб мекунад.
   */
  code?: string;
  children: ReactNode;
}

export function WorkforceGuard({ code = "workforce.view", children }: WorkforceGuardProps) {
  const { hasPermission } = useAuth();
  const { t } = useLocale();

  // Hook-ҳо пеш аз ҳар `return`-и барвақт — тартиби устувори React.
  useWorkforceOpsStyles();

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
