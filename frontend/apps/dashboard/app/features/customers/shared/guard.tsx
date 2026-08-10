"use client";

// Гейти ЯГОНАи ҳар саҳифаи мизи кории муштариён.
//
// Гейти UI қарори ниҳоӣ нест — сервер иҷозатро аз нав месанҷад (§46). Ин ҷо мо
// танҳо саҳифаро аз дархости бемаъно ва корбарро аз тугмаи корнакарда нигоҳ
// медорем. Варақаи CSS низ маҳз ҳамин ҷо ЯК маротиба ворид мешавад.

import type { ReactNode } from "react";
import { useAuth } from "@buildhub/auth";
import { CUSTOMERS_PERMISSIONS } from "./constants";
import { useCustomersText } from "./labels";
import { CustomersErrorState } from "./primitives";
import { useCustomersSharedStyles } from "./styles";

export interface CustomersGuardProps {
  /** Рамзи иҷозат барои ХОНДАН; пешфарз `customers.view`. */
  code?: string;
  children: ReactNode;
}

export function CustomersGuard({ code = CUSTOMERS_PERMISSIONS.view, children }: CustomersGuardProps) {
  const { hasPermission } = useAuth();
  const { ct } = useCustomersText();

  // Hook-ҳо пеш аз ҳар `return`-и барвақт — тартиби устувори React.
  useCustomersSharedStyles();

  if (!hasPermission(code)) {
    return (
      <CustomersErrorState
        variant="forbidden"
        requiredPermission={code}
        message={ct("customerPortal.errors.permission_denied")}
      />
    );
  }

  return <>{children}</>;
}
