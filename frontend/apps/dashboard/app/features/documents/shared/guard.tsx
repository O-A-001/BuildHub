"use client";

// Гейти ЯГОНАи ҳар саҳифаи МАРКАЗИ ҲУҶҶАТ.
//
// *** ЯК ДАРВОЗА, НА ДУ — ФАРҚИ ОШКОР АЗ PHASE 12 ***
// Маркази интегратсия ду дарвоза дошт: ИҶОЗАТ ва ПЛАН (`api_access`). Ин ҷо
// дарвозаи ПЛАН НЕСТ ва ин қасдан аст:
//
//   * `apps/documents/views.py` ошкоро `RequiresFeature`-ро эълон намекунад ва
//     docstring-и он сабабро менависад — марказ рӯи ҲАМАИ модулҳо кор мекунад;
//   * бастани он ба як имконият маънои «бе плани сохтмон ҳуҷҷатҳои CRM-ро ҳам
//     намебинӣ»-ро медошт;
//   * навъе, ки модули он дар плани ширкат нест, умуман сатр надорад ва худ ба
//     худ дар ҷавоб намеояд — маҳдудияти план ба таври ТАБИӢ кор мекунад.
//
// Аз ин рӯ ин ҷо `useEntitlements` умуман ворид намешавад ва домен ба
// `features/saas` ҳеҷ вобастагӣ надорад.
//
// Гейти UI қарори ниҳоӣ НЕСТ — сервер ҳамонро аз нав месанҷад (`HasPermission`).
// Ин ҷо мо танҳо саҳифаро аз дархости бемаъно ва корбарро аз тугмаи корнакарда
// нигоҳ медорем. Варақаи CSS низ маҳз ҳамин ҷо ЯК маротиба ворид мешавад.

import type { ReactNode } from "react";
import { useAuth } from "@buildhub/auth";
import { useLocale } from "../../../locale";
import { DOCUMENT_PERMISSIONS } from "./constants";
import { DocumentErrorState } from "./primitives";
import { useDocumentStyles } from "./styles";

export interface DocumentGuardProps {
  /** Рамзи иҷозат барои ин саҳифа; пешфарз `document.register_view`. */
  code?: string;
  children: ReactNode;
}

export function DocumentGuard({
  code = DOCUMENT_PERMISSIONS.registerView,
  children,
}: DocumentGuardProps) {
  const { hasPermission } = useAuth();
  const { t } = useLocale();

  // Hook-ҳо пеш аз ҳар `return`-и барвақт — тартиби устувори React.
  useDocumentStyles();

  if (!hasPermission(code)) {
    return (
      <DocumentErrorState
        variant="forbidden"
        requiredPermission={code}
        message={t("documents.errors.permission_denied")}
      />
    );
  }

  return <>{children}</>;
}
