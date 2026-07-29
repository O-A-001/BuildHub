"use client";

// Танзимот -> сабабҳои бохт (`/crm/settings/lost-reasons`).
//
// Луғати соддатарин: майдони иловагӣ надорад. Ҳамаи қоидаҳо дар
// `CrmDictionaryManager` мебошанд.

import { useCallback } from "react";
import { useAuth } from "@buildhub/auth";
import type {
  CrmDictionaryFilters,
  LostReason,
  LostReasonCreateBody,
  LostReasonUpdateBody,
  UUID,
} from "@buildhub/types";
import { useLocale } from "../../../../locale";
import {
  CrmDictionaryManager,
  toSortOrder,
  type CrmDictionaryFormState,
} from "../../../../features/crm/settings";

/** Иҷозати таҳрир — `services_dictionaries.MANAGE_LOST_REASONS_PERMISSION`. */
const MANAGE_PERMISSION = "crm_settings.manage_lost_reasons";

export default function CrmLostReasonsPage() {
  const { t } = useLocale();
  const { client } = useAuth();

  const fetchPage = useCallback(
    (params: CrmDictionaryFilters) => client.crm.dictionaries.lostReasons.list(params),
    [client]
  );
  const createRow = useCallback(
    (body: LostReasonCreateBody) => client.crm.dictionaries.lostReasons.create(body),
    [client]
  );
  const updateRow = useCallback(
    (id: UUID, body: LostReasonUpdateBody) => client.crm.dictionaries.lostReasons.update(id, body),
    [client]
  );

  const toCreateBody = useCallback(
    (state: CrmDictionaryFormState): LostReasonCreateBody => ({
      code: state.code.trim(),
      name: state.name.trim(),
      description: state.description,
      sort_order: toSortOrder(state.sortOrder),
      is_active: state.isActive,
    }),
    []
  );

  const toUpdateBody = useCallback(
    (state: CrmDictionaryFormState): LostReasonUpdateBody => ({
      name: state.name.trim(),
      description: state.description,
      sort_order: toSortOrder(state.sortOrder),
      is_active: state.isActive,
    }),
    []
  );

  return (
    <CrmDictionaryManager<LostReason, LostReasonCreateBody, LostReasonUpdateBody>
      title={t("crm.settings.lostReasons.title")}
      hint={t("crm.settings.lostReasons.hint")}
      managePermission={MANAGE_PERMISSION}
      fetchPage={fetchPage}
      createRow={createRow}
      updateRow={updateRow}
      toCreateBody={toCreateBody}
      toUpdateBody={toUpdateBody}
    />
  );
}
