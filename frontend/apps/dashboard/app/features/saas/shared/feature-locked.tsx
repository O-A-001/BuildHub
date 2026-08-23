"use client";

// Ҳолати ЯГОНАи «модул дар плани ҷорӣ нест» барои ҲАМАИ доменҳо.
//
// =============================================================================
// ЧАРО ИН ҶО ЯК НУСХА АСТ, НА ДАҲ
// =============================================================================
//
// `feature_not_available` як 403 аст, вале аз `permission_denied` ТАМОМАН фарқ
// мекунад ва ҷавоби корбар низ дигар аст:
//
//   * `permission_denied` -> «ба маъмури ширкат муроҷиат кунед»;
//   * `feature_not_available` -> «плани ширкатро такмил диҳед» — ва ин кореро
//     маҳз ҳамин корбар (аксаран соҳиби ширкат) карда метавонад.
//
// То ин ҷо ҳар модул хатои 403-ро ҳамчун хатои ОДДӢ нишон медод: матни
// «дастрасӣ манъ» + тугмаи «Такрор кӯшиш кунед». Такрор бошад ҲЕҶ ГОҲ кор
// намекунад — план бе рафтан ба `/settings/billing/plans` иваз намешавад.
//
// Ҳар домен қабати хатои ХУДРО дорад (қоидаи сарҳади Phase 5–10) ва ҳар яке
// `XErrorState`-и худро. Вале матн, калиди луғат ва РОҲИ ҲАЛ дар ҳамаи даҳ
// модул АЙНАН якхелаанд — такрори онҳо даҳ ҷумлаи бо вақт аз ҳам ҷудошаванда
// медод. Аз ин рӯ маҳз ҳамин ЯК ҳолати намоиш муштарак аст, на қабати хато.
//
// Луғати НАВ сохта НАШУД: `saas.errors.feature_not_available` ва
// `saas.subscription.noneHint` аллакай дар `@buildhub/i18n` ҳастанд ва
// `SaasErrorState`-и варианти `feature_locked` маҳз ҳамонҳоро мегирад.

import Link from "next/link";
import type { CSSProperties } from "react";
import { useBhUiStyles } from "@buildhub/ui";
import { useLocale } from "../../../locale";
import { saasRoutes } from "./constants";
import { isFeatureUnavailableError } from "./errors";
import { SaasErrorState } from "./primitives";
import { useSaasSharedStyles } from "./styles";

export interface SaasFeatureLockedStateProps {
  /** `request_id`-и ҳамон 403 — бе он дастгирӣ ҳодисаро ёфта наметавонад. */
  requestId?: string | null;
  compact?: boolean;
  style?: CSSProperties;
}

/**
 * «Ин модул дар плани ширкат нест» + истиноди ВОҚЕӢ ба каталоги планҳо.
 *
 * ТУГМАИ «ТАКРОР» ҚАСДАН НЕСТ: дархост то иваз шудани план ҳамон 403-ро
 * бармегардонад ва тугма корбарро дар доира мегардонд.
 */
export function SaasFeatureLockedState({
  requestId = null,
  compact = false,
  style,
}: SaasFeatureLockedStateProps) {
  const { t } = useLocale();
  useSaasSharedStyles();
  useBhUiStyles();

  return (
    <SaasErrorState
      variant="feature_locked"
      compact={compact}
      requestId={requestId}
      style={style}
      action={
        <Link className="bh-btn bhsa-focusable" data-variant="primary" href={saasRoutes.plans}>
          {t("saas.common.action.upgrade")}
        </Link>
      }
    />
  );
}

/**
 * Ҳамон предикат бо номи ошнои `features/finance/insights/shared/errors.ts`.
 *
 * Саҳифаи модул ҳамин ҷуфтро ЯКҶОЯ ворид мекунад ва дигар ба реестри кодҳои
 * SaaS даст намерасонад.
 */
export const isFeatureLockedError = isFeatureUnavailableError;
