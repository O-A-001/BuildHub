"use client";

// Гейти ЯГОНАи экранҳои BUILDHUB FIELD.
//
// *** ЯК ДАРВОЗА, НА ДУ ***
// Ин ҷо гейти ПЛАН НЕСТ ва ин қасдан аст: `/field` сарҳади нави backend
// намесозад, балки ҳамон API-и модулҳои мавҷударо аз телефон даъват мекунад.
// Дарвозаи план дар ҳамон ҷо мемонад, ки маълумотро медиҳад (`construction`,
// `workforce`). Такрори он дар қабати мобилӣ ду ҷои қарор месохт ва рӯзе онҳо
// аз ҳам ҷудо мешуданд. Аз ин рӯ `useEntitlements` ин ҷо умуман ворид
// намешавад ва домен ба `features/saas` ҳеҷ вобастагӣ надорад.
//
// Гейти UI қарори ниҳоӣ НЕСТ — сервер ҳамонро аз нав месанҷад. Ин ҷо мо танҳо
// экранро аз дархости бемаъно ва корбарро аз тугмаи корнакарда нигоҳ медорем.
//
// *** ЧАРО ГЕЙТ ЭКРАНРО МЕПӮШАД, ВАЛЕ НАВОРРО НЕ ***
// Навори поёнӣ дар қабати берунӣ мемонад ва бандҳои дастрас намоён мемонанд.
// Экрани «дастрасӣ нест»-и бе роҳи баромад дар телефон дом аст: корбар танҳо
// тугмаи «бозгашт»-и системаро дорад ва аксаран барномаро мебандад.

import type { ReactNode } from "react";
import { useAuth } from "@buildhub/auth";

import { useLocale } from "../../../locale";
import { FieldErrorState } from "./primitives";

export interface FieldGuardProps {
  /**
   * Рамзи иҷозати ин экран.
   *
   * `undefined` = экрани ШАХСӢ («Имрӯз», «Бештар»), ки маълумоти ширкатро
   * намекушояд ва иҷозат талаб намекунад. Ин ҳолати воқеист, на фаромӯшӣ —
   * реестри `navigation.ts` ҳамон ду бандро низ бе иҷозат эълон мекунад.
   */
  code?: string;
  children: ReactNode;
}

export function FieldGuard({ code, children }: FieldGuardProps) {
  const { hasPermission } = useAuth();
  const { t } = useLocale();

  if (code !== undefined && !hasPermission(code)) {
    return (
      <FieldErrorState
        variant="forbidden"
        requiredPermission={code}
        message={t("field.errors.permission_denied")}
      />
    );
  }

  return <>{children}</>;
}
