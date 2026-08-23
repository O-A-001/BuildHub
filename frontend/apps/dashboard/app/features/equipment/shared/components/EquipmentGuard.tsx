"use client";

// Гейти ЯГОНАи ҳар саҳифаи модули таҷҳизот.
//
// Гейти UI қарори НИҲОӢ нест — сервер иҷозатро аз нав месанҷад
// (`HasPermission` + `required_permissions`). Ин ҷо мо танҳо саҳифаро аз
// дархости бемаъно ва корбарро аз тугмаи корнакарда нигоҳ медорем.
// Варақаи CSS низ ин ҷо ЯК маротиба ворид мешавад.

import type { ReactNode } from "react";
import { useAuth } from "@buildhub/auth";
import { useLocale } from "../../../../locale";
import { EQUIPMENT_PERMISSIONS } from "../../constants";
import { useEquipmentSharedStyles } from "../styles";
import { EquipmentErrorState } from "./primitives";

export interface EquipmentGuardProps {
  /** Рамзи иҷозат барои ХОНДАН; пешфарз `EQUIPMENT_PERMISSIONS.view`. */
  code?: string;
  children: ReactNode;
}

export function EquipmentGuard({ code = EQUIPMENT_PERMISSIONS.view, children }: EquipmentGuardProps) {
  const { hasPermission } = useAuth();
  const { t } = useLocale();

  // Hook-ҳо ПЕШ аз ҳар `return`-и барвақт.
  useEquipmentSharedStyles();

  if (!hasPermission(code)) {
    return (
      <EquipmentErrorState
        variant="forbidden"
        requiredPermission={code}
        message={t("equipment.errors.forbidden")}
      />
    );
  }

  return <>{children}</>;
}

export default EquipmentGuard;
