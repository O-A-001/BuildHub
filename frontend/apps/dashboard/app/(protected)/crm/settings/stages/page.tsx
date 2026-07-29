"use client";

// Танзимот -> марҳилаҳои қубур (`/crm/settings/stages`).
//
// Ягона луғате, ки сатри СИСТЕМАВӢ дорад (`is_system`). Ба чунин марҳила
// конверсия ва `mark-won`/`mark-lost` аз рӯи `code` муроҷиат мекунанд, бинобар
// ин backend танҳо `name`, `description`, `color`, `icon` ва `sort_order`-ро
// иҷозат медиҳад (`SYSTEM_EDITABLE_FIELDS`). Ин фарқ дар худи майдонҳо эълон
// шудааст — `CrmDictionaryManager` онҳоро мебандад ва хатои серверро низ
// нишон медиҳад.

import { useCallback, useMemo } from "react";
import { useAuth } from "@buildhub/auth";
import type {
  CrmDictionaryFilters,
  DealStage,
  DealStageCreateBody,
  DealStageUpdateBody,
  UUID,
} from "@buildhub/types";
import { useLocale } from "../../../../locale";
import { CrmStatusBadge, type CrmColumn } from "../../../../features/crm/shared";
import {
  CrmDictionaryManager,
  extraFlag,
  extraText,
  toSortOrder,
  type CrmDictionaryFieldSpec,
  type CrmDictionaryFormState,
} from "../../../../features/crm/settings";

/** Иҷозати таҳрир — `services_dictionaries.MANAGE_STAGES_PERMISSION`. */
const MANAGE_PERMISSION = "crm_settings.manage_stages";

export default function CrmDealStagesPage() {
  const { t } = useLocale();
  const { client } = useAuth();

  const fetchPage = useCallback(
    (params: CrmDictionaryFilters) => client.crm.dictionaries.dealStages.list(params),
    [client]
  );
  const createRow = useCallback(
    (body: DealStageCreateBody) => client.crm.dictionaries.dealStages.create(body),
    [client]
  );
  const updateRow = useCallback(
    (id: UUID, body: DealStageUpdateBody) => client.crm.dictionaries.dealStages.update(id, body),
    [client]
  );

  const fields: readonly CrmDictionaryFieldSpec[] = [
    {
      name: "color",
      label: t("crm.dictionaries.color"),
      hint: t("crm.settings.colorHint"),
      kind: "text",
      // Дар рӯйхати `SYSTEM_EDITABLE_FIELDS` ҳаст.
      systemEditable: true,
    },
    {
      name: "icon",
      label: t("crm.dictionaries.icon"),
      hint: t("crm.settings.iconHint"),
      kind: "text",
      systemEditable: true,
    },
    {
      name: "is_closed",
      label: t("crm.dictionaries.stage.isClosed"),
      hint: t("crm.dictionaries.stage.isClosedHint"),
      kind: "checkbox",
      // Дар рӯйхати иҷозатдодашуда НЕСТ — сатри системавӣ инро тағйир намедиҳад.
      systemEditable: false,
    },
  ];

  const toCreateBody = useCallback(
    (state: CrmDictionaryFormState): DealStageCreateBody => ({
      code: state.code.trim(),
      name: state.name.trim(),
      description: state.description,
      sort_order: toSortOrder(state.sortOrder),
      is_active: state.isActive,
      color: extraText(state.extras, "color"),
      icon: extraText(state.extras, "icon"),
      is_closed: extraFlag(state.extras, "is_closed"),
    }),
    []
  );

  const toUpdateBody = useCallback(
    (state: CrmDictionaryFormState, row: DealStage): DealStageUpdateBody => {
      const body: DealStageUpdateBody = {
        name: state.name.trim(),
        description: state.description,
        sort_order: toSortOrder(state.sortOrder),
        color: extraText(state.extras, "color"),
        icon: extraText(state.extras, "icon"),
      };
      // Майдонҳои қулфшуда УМУМАН фиристода намешаванд: `guard_system_entry`
      // танҳо тағйири ВОҚЕИро рад мекунад, вале фиристодани қимати ҳамон хел
      // ҳам маъно надорад ва хатари хатои нобиноро зиёд мекунад.
      if (!row.is_system) {
        body.is_active = state.isActive;
        body.is_closed = extraFlag(state.extras, "is_closed");
      }
      return body;
    },
    []
  );

  const extrasOf = useCallback(
    (row: DealStage | null) => ({
      color: row?.color ?? "",
      icon: row?.icon ?? "",
      is_closed: row?.is_closed ?? false,
    }),
    []
  );

  const extraColumns = useMemo<ReadonlyArray<CrmColumn<DealStage>>>(
    () => [
      {
        key: "is_closed",
        header: t("crm.dictionaries.stage.isClosed"),
        hideOnMobile: true,
        render: (row) =>
          row.is_closed ? (
            <CrmStatusBadge
              label={t("crm.common.yes")}
              tone="muted"
              title={t("crm.dictionaries.stage.isClosedHint")}
            />
          ) : (
            <span className="muted">{t("crm.common.no")}</span>
          ),
      },
    ],
    [t]
  );

  return (
    <CrmDictionaryManager<DealStage, DealStageCreateBody, DealStageUpdateBody>
      title={t("crm.settings.stages.title")}
      hint={t("crm.settings.stages.hint")}
      managePermission={MANAGE_PERMISSION}
      fetchPage={fetchPage}
      createRow={createRow}
      updateRow={updateRow}
      toCreateBody={toCreateBody}
      toUpdateBody={toUpdateBody}
      fields={fields}
      extrasOf={extrasOf}
      isSystemRow={(row) => row.is_system}
      extraColumns={extraColumns}
    />
  );
}
