"use client";

// Гейти ЯГОНАи ҳар саҳифаи МАРКАЗИ ИНТЕГРАТСИЯ.
//
// Ду дарвозаи ҶУДО, ки ҳеҷ гоҳ омехта намешаванд:
//
//   * ИҶОЗАТ (`hasPermission`) — «оё ин ОДАМ ҳуқуқ дорад?»;
//   * ПЛАН (`hasFeature("api_access")`) — «оё ин ШИРКАТ ин модулро харидааст?».
//
// Ҷавоби корбар ба ҳар яке ТАМОМАН фарқ мекунад: дар аввал ба маъмури ширкат
// муроҷиат мекунад, дар дуюм худаш планро такмил медиҳад. Аз ин рӯ ду ҳолати
// намоиши ҷудо ҳаст ва тартиб муҳим аст — план АВВАЛ санҷида мешавад: корбари
// бе иҷозат дар ширкати бе план ҳарду хабарро гирифта наметавонад, ва хабари
// амалӣтар маҳз «план» аст (соҳиби ширкат аксаран ҳамаи иҷозатҳоро дорад).
//
// Гейти UI қарори ниҳоӣ НЕСТ — сервер ҳамонро аз нав месанҷад
// (`HasPermission` + `RequiresFeature`). Ин ҷо мо танҳо саҳифаро аз дархости
// бемаъно ва корбарро аз тугмаи корнакарда нигоҳ медорем. Варақаи CSS низ
// маҳз ҳамин ҷо ЯК маротиба ворид мешавад.
//
// `useEntitlements` аз `features/saas/shared/entitlements` меояд ва ин ЯГОНА
// импорти байнидоменӣ мебошад — ниг. эзоҳи `./constants`: провайдер қабати
// БАРНОМА аст ва нусхаи дуюм дархости дуюми `entitlements/` медод.

import Link from "next/link";
import type { ReactNode } from "react";
import { useAuth } from "@buildhub/auth";
import { useLocale } from "../../../locale";
import { useEntitlements } from "../../saas/shared/entitlements";
import { INTEGRATION_FEATURE_CODE, INTEGRATION_PERMISSIONS, integrationRoutes } from "./constants";
import { IntegrationErrorState } from "./primitives";
import { useIntegrationStyles } from "./styles";

export interface IntegrationGuardProps {
  /** Рамзи иҷозат барои ин саҳифа; пешфарз `integration.view`. */
  code?: string;
  children: ReactNode;
}

export function IntegrationGuard({
  code = INTEGRATION_PERMISSIONS.view,
  children,
}: IntegrationGuardProps) {
  const { hasPermission } = useAuth();
  const { hasFeature } = useEntitlements();
  const { t } = useLocale();

  // Hook-ҳо пеш аз ҳар `return`-и барвақт — тартиби устувори React.
  useIntegrationStyles();

  if (!hasFeature(INTEGRATION_FEATURE_CODE)) {
    return <IntegrationFeatureLocked />;
  }

  if (!hasPermission(code)) {
    return (
      <IntegrationErrorState
        variant="forbidden"
        requiredPermission={code}
        message={t("integrations.errors.permission_denied")}
      />
    );
  }

  return <>{children}</>;
}

/**
 * «Ин модул дар плани ширкат нест» + истиноди ВОҚЕӢ ба каталоги планҳо.
 *
 * ТУГМАИ «ТАКРОР» ҚАСДАН НЕСТ: дархост то иваз шудани план ҳамон 403-ро
 * бармегардонад ва тугма корбарро дар доира мегардонд. Ҳамон қарори
 * `SaasFeatureLockedState`-и Phase 11, вале дар сарҳади худи домен.
 */
export function IntegrationFeatureLocked({ requestId = null }: { requestId?: string | null }) {
  const { t } = useLocale();
  useIntegrationStyles();

  return (
    <IntegrationErrorState
      variant="feature_locked"
      requestId={requestId}
      action={
        <Link className="bh-btn bhin-focusable" data-variant="primary" href={integrationRoutes.plans}>
          {t("integrations.common.action.upgrade")}
        </Link>
      }
    />
  );
}
