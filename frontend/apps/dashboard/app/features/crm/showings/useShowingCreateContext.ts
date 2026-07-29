"use client";

// Контексти диалоги «намоиши нав», ки аз query string меояд.
//
// *** ЧАРО ИН ФАЙЛ УМУМАН ЛОЗИМ АСТ ***
// Намоиши нав саҳифаи ҷудогона надорад — он диалоги саҳифаи рӯйхат аст. Вале
// доменҳои ҳамсоя (экрани интихоби объект, саҳифаи deal) ба он бо ID мебаранд,
// зеро дар онҳо ғайр аз ID чизе нест. Худи диалог бошад `CrmRefOption` (ID +
// МАТНИ намоиш) мехоҳад: бе матн корбар дар майдони «Тамос» рақами хом медид.
// Ҳамин ҷо ID-ҳо ба номҳо табдил меёбанд.
//
// *** ҲАР ДАРХОСТ ШАРТӢ АСТ ***
// Параметр набошад — дархост умуман намеравад. Хатои хониш диалогро НАМЕШИКАНАД:
// майдон холӣ мемонад ва корбар худаш интихоб мекунад. Ин ҳолати воқеӣ дорад —
// масалан корбаре, ки намоиш сохта метавонад, вале иҷозати хондани lead-ро
// надорад.
//
// *** ДИАЛОГ ТО ОХИРИ ХОНИШ КУШОДА НАМЕШАВАД ***
// `ShowingCreateDialog` қиматҳои ибтидоиро дар `useEffect` мегузорад. Агар
// диалог пеш аз омадани номҳо кушода мешуд, ҳамон effect баъди ҳар ҷавоб такрор
// мешуд ва вуруди аллакай оғозшудаи корбарро (вақт, ҷои вохӯрӣ) нест мекард.

import { useAuth } from "@buildhub/auth";
import { useSearchParams } from "next/navigation";
import type { CrmRefOption } from "../activities/pickers";
import { useCrmQuery } from "../shared/hooks";
import {
  SHOWING_CREATE_FLAG,
  SHOWING_PARAM_CONTACT,
  SHOWING_PARAM_CREATE,
  SHOWING_PARAM_LEAD,
  SHOWING_PARAM_OPPORTUNITY,
  SHOWING_PARAM_UNIT,
} from "./constants";

export interface ShowingCreateContext {
  /** Оё URL диалоги сохтанро талаб мекунад (`create=1`)? */
  requested: boolean;
  /** Ҳамаи номҳо гирифта шуданд — диалогро кушодан мумкин аст. */
  ready: boolean;
  contact: CrmRefOption | null;
  unit: CrmRefOption | null;
  lead: CrmRefOption | null;
  opportunity: CrmRefOption | null;
}

export function useShowingCreateContext(): ShowingCreateContext {
  const { client } = useAuth();
  const params = useSearchParams();

  const requested = params.get(SHOWING_PARAM_CREATE) === SHOWING_CREATE_FLAG;
  const contactId = params.get(SHOWING_PARAM_CONTACT) ?? "";
  const unitId = params.get(SHOWING_PARAM_UNIT) ?? "";
  const leadId = params.get(SHOWING_PARAM_LEAD) ?? "";
  const opportunityId = params.get(SHOWING_PARAM_OPPORTUNITY) ?? "";

  const contactQuery = useCrmQuery<CrmRefOption>(
    async () => {
      const row = await client.crm.contacts.get(contactId);
      return { id: row.id, label: row.display_name };
    },
    { enabled: requested && contactId !== "", deps: [requested, contactId] }
  );

  const unitQuery = useCrmQuery<CrmRefOption>(
    async () => {
      // Ҳамон коса, ки худи диалог дар ҷустуҷӯи объект истифода мебарад: рақам
      // матни асосӣ, ном — сатри дуюм.
      const row = await client.getUnit(unitId);
      return { id: row.id, label: row.number, ...(row.label === "" ? {} : { hint: row.label }) };
    },
    { enabled: requested && unitId !== "", deps: [requested, unitId] }
  );

  const leadQuery = useCrmQuery<CrmRefOption>(
    async () => {
      const row = await client.crm.leads.get(leadId);
      return { id: row.id, label: row.title };
    },
    { enabled: requested && leadId !== "", deps: [requested, leadId] }
  );

  const opportunityQuery = useCrmQuery<CrmRefOption>(
    async () => {
      const row = await client.crm.opportunities.get(opportunityId);
      return { id: row.id, label: row.title };
    },
    { enabled: requested && opportunityId !== "", deps: [requested, opportunityId] }
  );

  const ready =
    !contactQuery.loading &&
    !unitQuery.loading &&
    !leadQuery.loading &&
    !opportunityQuery.loading;

  return {
    requested,
    ready,
    contact: contactQuery.data,
    unit: unitQuery.data,
    lead: leadQuery.data,
    opportunity: opportunityQuery.data,
  };
}
