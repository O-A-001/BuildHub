"use client";

// Таҳрири deal — `/crm/opportunities/[opportunityId]/edit`.
//
// СЕ ҶУЗЪИ ҲАТМӢ, ки ин саҳифаро аз «форма + тугма» фарқ мекунанд:
//
// 1. `expected_version` ҲАМЕША аз ҷавоби ОХИРИНи сервер гирифта мешавад
//    (`detail.row_version`) ва ҳеҷ гоҳ бо даст афзоиш намеёбад. Бе он backend
//    400 `expected_version_required` медиҳад.
//
// 2. 409 `stale_version` -> `CrmVersionConflictDialog`. Ин ЯГОНА ҳолатест, ки
//    «маълумотро нав кунед» ҷавоби дуруст аст: корбари дигар ҳамон сатрро
//    иваз кардааст ва навиштани мо тағйири ӯро нест мекард.
//
// 3. Танҳо майдонҳои ТАҒЙИРЁФТА фиристода мешаванд. Бадани пурра ҳар майдонро
//    аз нав менавишт ва дар audit-log фаҳмидан душвор мешуд, ки воқеан чӣ иваз
//    шуд.

import { useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useAuth } from "@buildhub/auth";
import type { OpportunityDetail } from "@buildhub/types";
import { useLocale } from "../../../../../locale";
import {
  CrmErrorState,
  CrmLoadingState,
  CrmPageHeader,
  CrmPermissionGuard,
  CrmVersionConflictDialog,
  isNotFoundError,
  isStaleVersionError,
  useCrmError,
  useCrmMutation,
  useCrmQuery,
} from "../../../../../features/crm/shared";
import {
  EMPTY_OPPORTUNITY_FORM,
  OPPORTUNITY_PERMISSIONS,
  OpportunityForm,
  opportunityFormChanges,
  opportunityFormFromDetail,
  opportunityHref,
  type OpportunityFormValues,
} from "../../../../../features/crm/opportunities";

function routeParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

export default function EditOpportunityPage() {
  const { t } = useLocale();
  const { client } = useAuth();
  const router = useRouter();
  const params = useParams();
  const crmError = useCrmError();

  const opportunityId = routeParam(params.opportunityId);

  const [conflictError, setConflictError] = useState<unknown>(null);

  const query = useCrmQuery<OpportunityDetail>(
    () => client.crm.opportunities.get(opportunityId),
    { enabled: opportunityId !== "", deps: [opportunityId] }
  );

  const detail = query.data;

  const initial = useMemo<OpportunityFormValues>(
    () => (detail === null ? EMPTY_OPPORTUNITY_FORM : opportunityFormFromDetail(detail)),
    [detail]
  );

  const save = useCrmMutation<[OpportunityFormValues], OpportunityDetail>(
    (values) => {
      // Паёми техникӣ бо забони АНГЛИСӢ: ин ҳолат ба корбар намерасад (форма
      // танҳо баъди боркунӣ render мешавад) ва матни он танҳо дар лог дида
      // мешавад — тарҷумаи он маъно надорад.
      if (detail === null) return Promise.reject(new Error("opportunity detail is not loaded"));
      return client.crm.opportunities.update(
        detail.id,
        opportunityFormChanges(initial, values),
        detail.row_version
      );
    },
    {
      onSuccess: (updated) => {
        // Маълумоти ТОЗА фавран ба кэш меафтад: `row_version`-и нав барои
        // амали навбатӣ лозим аст.
        query.setData(updated);
        router.push(opportunityHref(updated.id));
      },
      onStale: (error) => setConflictError(error),
    }
  );

  if (query.loading && detail === null) {
    return <CrmLoadingState variant="panel" label={t("crm.common.loading")} />;
  }

  if (query.error !== null && detail === null) {
    const notFound = isNotFoundError(query.error);
    return (
      <CrmErrorState
        variant={notFound ? "notFound" : "error"}
        title={notFound ? t("crm.opportunities.notFound") : undefined}
        hint={notFound ? t("crm.opportunities.notFoundHint") : undefined}
        message={crmError.message(query.error)}
        requestId={crmError.requestId(query.error)}
        onRetry={query.reload}
      />
    );
  }

  if (detail === null) return null;

  return (
    <CrmPermissionGuard permission={OPPORTUNITY_PERMISSIONS.update}>
      <div className="stack" style={{ gap: 16 }}>
        <CrmPageHeader
          title={t("crm.opportunities.editTitle")}
          subtitle={t("crm.opportunities.editSubtitle")}
          backHref={opportunityHref(detail.id)}
          backLabel={t("crm.opportunities.backToDeal")}
        />

        <OpportunityForm
          mode="edit"
          initial={initial}
          pending={save.loading}
          // Ихтилофи версия хатои ФОРМА нест ва соҳиби худро дорад
          // (`CrmVersionConflictDialog`). Бе ин шарт ҳамон паём ду бор дар
          // экран мебуд ва корбар намедонист, ки кадомашро бовар кунад.
          error={isStaleVersionError(save.error) ? null : save.error}
          onSubmit={(values) => void save.mutate(values)}
          onCancel={() => router.push(opportunityHref(detail.id))}
        />

        <CrmVersionConflictDialog
          error={conflictError}
          hasUnsavedChanges
          onReload={() => {
            setConflictError(null);
            query.reload();
          }}
          onDismiss={() => setConflictError(null)}
        />
      </div>
    </CrmPermissionGuard>
  );
}
