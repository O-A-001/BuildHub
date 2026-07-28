// API-и MATCHING-и CRM (мутобиқати lead ↔ объект).
//
// Ҳамагӣ ду даъват, вале ҳарду барои саҳифаи «интихоби объект» ҳатмианд:
//
//   * `matchUnits` — худи натиҷаи муҳаррики холгузорӣ;
//   * `leadPreferences` — хоҳишҳои муштарӣ, то UI ба саволи «чаро маҳз ин
//     объектҳо?» ҷавоб дода тавонад. Бе он агент рӯйхати холҳоро мебинад, вале
//     намедонад, ки муҳаррик кадом маҳдудиятҳоро ба ҳисоб гирифтааст.
//
// `matchUnits` `POST` аст, вале амали ХОНИШ мебошад — ҳеҷ чиз тағйир намеёбад
// ва бинобар ин `expected_version` талаб карда НАМЕШАВАД. `POST` танҳо барои
// он аст, ки бадани дархост (филтрҳо + вазнҳо) барои query string калон аст.

import type {
  CrmMatchLeadPreferences,
  CrmMatchUnitsBody,
  CrmMatchUnitsResponse,
  UUID,
} from "@buildhub/types";
import type { CrmHttp } from "./http";

export function createMatchingApi(http: CrmHttp) {
  return {
    /**
     * Объектҳои мувофиқи lead — бо хол ва шарҳи ҳар омил.
     *
     * ДУ иҷозат лозим аст: `crm_lead.view` ва `unit.view`. Дуюмаш маҳз дар
     * ҳамин endpoint ва ПЕШ аз хондани lead санҷида мешавад, зеро натиҷа
     * маълумоти инвентарро (нарх, масоҳат, ҳолат) ошкор мекунад.
     *
     * Бадани холӣ комилан қонунист: он маънои «филтри пешфарз + вазнҳои
     * пешфарзи сервер»-ро дорад.
     */
    matchUnits(leadId: UUID, body: CrmMatchUnitsBody = {}): Promise<CrmMatchUnitsResponse> {
      return http.post<CrmMatchUnitsResponse>(`/crm/leads/${leadId}/match-units/`, body);
    },

    /**
     * Хоҳишҳои муштарӣ аз худи lead.
     *
     * Ҷавоб типи ПУРРАи `Lead` аст; ин ҷо танҳо проектсияи танг эълон мешавад
     * (`CrmMatchLeadPreferences`), то домени matching ба типи домени lead
     * вобаста нашавад ва ду сарчашмаи ҳақиқат пайдо нагардад.
     */
    leadPreferences(leadId: UUID): Promise<CrmMatchLeadPreferences> {
      return http.get<CrmMatchLeadPreferences>(`/crm/leads/${leadId}/`);
    },
  };
}

export type MatchingApi = ReturnType<typeof createMatchingApi>;
