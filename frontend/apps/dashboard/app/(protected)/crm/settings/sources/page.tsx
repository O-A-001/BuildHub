"use client";

// Танзимот -> манбаъҳои lead (`/crm/settings/sources`).
//
// Саҳифа ҳамагӣ се чиз медиҳад: даъватҳои API, тарҷумаи сарлавҳаҳо ва
// сохтани бадани ДАҚИҚи дархост. Ҳамаи қоидаҳои муштарак (сатри глобалӣ,
// ғайрифаъол, коди такрорӣ, тағйироти нигоҳ надошта) дар
// `CrmDictionaryManager` мебошанд.

import { useCallback } from "react";
import { useAuth } from "@buildhub/auth";
import type {
  CrmDictionaryFilters,
  LeadSource,
  LeadSourceCreateBody,
  LeadSourceUpdateBody,
  UUID,
} from "@buildhub/types";
import { useLocale } from "../../../../locale";
import {
  CrmDictionaryManager,
  extraText,
  toSortOrder,
  type CrmDictionaryFieldSpec,
  type CrmDictionaryFormState,
} from "../../../../features/crm/settings";

/** Иҷозати таҳрир — `services_dictionaries.MANAGE_SOURCES_PERMISSION`. */
const MANAGE_PERMISSION = "crm_settings.manage_sources";

export default function CrmLeadSourcesPage() {
  const { t } = useLocale();
  const { client } = useAuth();

  const fetchPage = useCallback(
    (params: CrmDictionaryFilters) => client.crm.dictionaries.leadSources.list(params),
    [client]
  );
  const createRow = useCallback(
    (body: LeadSourceCreateBody) => client.crm.dictionaries.leadSources.create(body),
    [client]
  );
  const updateRow = useCallback(
    (id: UUID, body: LeadSourceUpdateBody) => client.crm.dictionaries.leadSources.update(id, body),
    [client]
  );

  const fields: readonly CrmDictionaryFieldSpec[] = [
    {
      name: "source_type",
      label: t("crm.settings.sourceType"),
      hint: t("crm.settings.sourceTypeHint"),
      kind: "enum",
      // Рӯйхат аз `/crm/meta/enums/` меояд — ҳеҷ enum-и сахткодшуда нест.
      enumName: "LeadSourceType",
    },
  ];

  const toCreateBody = useCallback(
    (state: CrmDictionaryFormState): LeadSourceCreateBody => ({
      code: state.code.trim(),
      name: state.name.trim(),
      description: state.description,
      sort_order: toSortOrder(state.sortOrder),
      is_active: state.isActive,
      source_type: extraText(state.extras, "source_type"),
    }),
    []
  );

  const toUpdateBody = useCallback(
    (state: CrmDictionaryFormState): LeadSourceUpdateBody => ({
      name: state.name.trim(),
      description: state.description,
      sort_order: toSortOrder(state.sortOrder),
      is_active: state.isActive,
      source_type: extraText(state.extras, "source_type"),
    }),
    []
  );

  const extrasOf = useCallback(
    (row: LeadSource | null) => ({ source_type: row?.source_type ?? "" }),
    []
  );

  return (
    <CrmDictionaryManager<LeadSource, LeadSourceCreateBody, LeadSourceUpdateBody>
      title={t("crm.settings.sources.title")}
      hint={t("crm.settings.sources.hint")}
      managePermission={MANAGE_PERMISSION}
      fetchPage={fetchPage}
      createRow={createRow}
      updateRow={updateRow}
      toCreateBody={toCreateBody}
      toUpdateBody={toUpdateBody}
      fields={fields}
      extrasOf={extrasOf}
    />
  );
}
