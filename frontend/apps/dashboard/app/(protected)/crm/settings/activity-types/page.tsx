"use client";

// Танзимот -> навъҳои фаъолият (`/crm/settings/activity-types`).
//
// ЭЗОҲ ДАР БОРАИ `code`: backend онро бо `ChoiceField(ActivityType.Code)`
// месанҷад, вале ин рӯйхат дар `/crm/meta/enums/` НЕСТ. Барои ҳамин ин ҷо
// майдони матнӣ мондааст ва хатои сервер (`invalid_choice`) дар назди худи
// майдон нишон дода мешавад — рӯйхати сахткодшуда дар frontend сохтани
// сарчашмаи дуюми ҳақиқат мебуд.

import { useCallback } from "react";
import { useAuth } from "@buildhub/auth";
import type {
  ActivityType,
  ActivityTypeCreateBody,
  ActivityTypeUpdateBody,
  CrmDictionaryFilters,
  UUID,
} from "@buildhub/types";
import { useLocale } from "../../../../locale";
import {
  CrmDictionaryManager,
  toSortOrder,
  type CrmDictionaryFormState,
} from "../../../../features/crm/settings";

/** Иҷозати таҳрир — `services_dictionaries.MANAGE_ACTIVITY_TYPES_PERMISSION`. */
const MANAGE_PERMISSION = "crm_settings.manage_activity_types";

export default function CrmActivityTypesPage() {
  const { t } = useLocale();
  const { client } = useAuth();

  const fetchPage = useCallback(
    (params: CrmDictionaryFilters) => client.crm.dictionaries.activityTypes.list(params),
    [client]
  );
  const createRow = useCallback(
    (body: ActivityTypeCreateBody) => client.crm.dictionaries.activityTypes.create(body),
    [client]
  );
  const updateRow = useCallback(
    (id: UUID, body: ActivityTypeUpdateBody) =>
      client.crm.dictionaries.activityTypes.update(id, body),
    [client]
  );

  const toCreateBody = useCallback(
    (state: CrmDictionaryFormState): ActivityTypeCreateBody => ({
      code: state.code.trim(),
      name: state.name.trim(),
      description: state.description,
      sort_order: toSortOrder(state.sortOrder),
      is_active: state.isActive,
    }),
    []
  );

  const toUpdateBody = useCallback(
    (state: CrmDictionaryFormState): ActivityTypeUpdateBody => ({
      name: state.name.trim(),
      description: state.description,
      sort_order: toSortOrder(state.sortOrder),
      is_active: state.isActive,
    }),
    []
  );

  return (
    <CrmDictionaryManager<ActivityType, ActivityTypeCreateBody, ActivityTypeUpdateBody>
      title={t("crm.settings.activityTypes.title")}
      hint={t("crm.settings.activityTypes.hint")}
      managePermission={MANAGE_PERMISSION}
      fetchPage={fetchPage}
      createRow={createRow}
      updateRow={updateRow}
      toCreateBody={toCreateBody}
      toUpdateBody={toUpdateBody}
    />
  );
}
