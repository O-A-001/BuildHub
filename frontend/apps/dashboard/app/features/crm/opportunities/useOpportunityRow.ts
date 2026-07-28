"use client";

// Сатри РӮЙХАТи ҳамин deal — ягона манбаи номҳои намоишӣ барои саҳифаи
// тафсилот.
//
// *** МУАММОИ ВОҚЕИИ QARORDOD ***
// `OpportunityListSerializer` майдонҳои намоишӣ дорад (`contact_name`,
// `assigned_to_name`, `stage_name`, `primary_project_name`,
// `primary_unit_number`, `sales_team_name`, `lead_title`), вале
// `OpportunitySerializer` (тафсилот) онҳоро НАДОРАД — он танҳо ID-и хом
// медиҳад. Дар натиҷа саҳифаи тафсилот номи муштарӣ ва агентро гирифта
// наметавонад, ҳол он ки ҳамон маълумот дар рӯйхат ҳаст. Ин камбудии backend
// аст ва дар ҳисоботи agent сабт шудааст.
//
// *** ЧАРО МАҲЗ ҲАМИН РОҲИ ГИРИФТАН ***
// Endpoint-и рӯйхат филтри `id` надорад, вале филтри `contact` дорад, ва
// deal ҳамеша САХТ ба як контакт баста аст. Бинобар ин ЯК дархост
// (`?contact=<id>&page_size=100`) ҳамаи deal-ҳои ҳамон муштариро меорад ва
// сатри лозимӣ аз рӯи `id` ёфта мешавад. Ҳамаи майдонҳои намоишӣ дар як
// ҷавоб меоянд — на шаш дархости ҷудогона барои шаш ном.
//
// Агар сатр дар саҳифаи аввал набошад (муштарии бо зиёда аз 100 deal —
// ҳолати назариявӣ), hook `null` бармегардонад ва саҳифа ба ID-и хом
// бармегардад. Ҳеҷ ном ихтироъ намешавад.
//
// Дархост ба `row_version` низ вобаста аст: баъди ҳар mutation номҳо (масалан
// масъули нав) метавонанд иваз шаванд ва бояд аз нав хонда шаванд.

import { useAuth } from "@buildhub/auth";
import type { OpportunityDetail, OpportunityListItem } from "@buildhub/types";
import { useCrmQuery } from "../shared/hooks";

/** Ҳадди саҳифа — як дархост ба ҷои чанд. */
const PAGE_SIZE = 100;

export interface OpportunityRowState {
  row: OpportunityListItem | null;
  loading: boolean;
  error: unknown;
}

export function useOpportunityRow(detail: OpportunityDetail | null): OpportunityRowState {
  const { client } = useAuth();

  const contact = detail?.contact ?? "";
  const id = detail?.id ?? "";
  const version = detail?.row_version ?? 0;

  const query = useCrmQuery<OpportunityListItem | null>(
    async () => {
      if (id === "" || contact === "") return null;
      const page = await client.crm.opportunities.list({
        contact,
        page: 1,
        page_size: PAGE_SIZE,
      });
      return page.results.find((row) => row.id === id) ?? null;
    },
    { enabled: id !== "" && contact !== "", deps: [id, contact, version] }
  );

  return { row: query.data, loading: query.loading, error: query.error };
}
