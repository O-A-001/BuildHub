"use client";

// Маршрути `/crm/leads/[leadId]/matching`.
//
// Саҳифа ҚАСДАН тунук аст: тамоми мантиқ дар `features/crm/matching` зиндагӣ
// мекунад. Вазифаи ин файл ҳамагӣ се чиз аст — гирифтани `leadId` аз масир,
// ҳимояи иҷозат ва коркарди ҳолати «ID вуҷуд надорад».
//
// ДУ ИҶОЗАТ ҲАТМИСТ. Backend барои `match-units` ҳам `crm_lead.view` ва ҳам
// `unit.view`-ро талаб мекунад (`views_leads.match_units` ошкоро `unit.view`-ро
// ПЕШ аз хондани lead месанҷад, зеро натиҷа маълумоти инвентарро ошкор
// мекунад). `allOf` маҳз ҳамин қоидаро такрор мекунад — на барои иваз кардани
// санҷиши сервер, балки барои он ки корбар ба ҷои хатои 403-и ногаҳонӣ ҳолати
// фаҳмои «дастрасӣ нест»-ро бинад.

import { useParams } from "next/navigation";
import { useLocale } from "../../../../../locale";
import { CrmErrorState } from "../../../../../features/crm/shared/components";
import { CrmPermissionGuard } from "../../../../../features/crm/shared/stateful";
import { MatchingWorkspace } from "../../../../../features/crm/matching";

/** `useParams` метавонад массив диҳад (масири catch-all) — аввалинро мегирем. */
function firstParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

export default function LeadMatchingPage() {
  const params = useParams();
  const { t } = useLocale();
  const leadId = firstParam(params.leadId);

  if (leadId === "") {
    return (
      <CrmErrorState
        variant="notFound"
        title={t("crm.matching.title")}
        message={t("crm.matching.leadNotFound")}
      />
    );
  }

  return (
    <CrmPermissionGuard
      allOf={["crm_lead.view", "unit.view"]}
      title={t("crm.matching.forbiddenTitle")}
      message={t("crm.matching.forbiddenMessage")}
    >
      <MatchingWorkspace leadId={leadId} />
    </CrmPermissionGuard>
  );
}
