"use client";

// Сохтани deal-и нав — `/crm/opportunities/new`.
//
// МАРҲИЛА ва ҲОЛАТ дар форма НЕСТАНД ва ин қасдан аст: марҳилаи ибтидоӣ аз
// луғати ХУДИ ширкат гирифта мешавад (`resolve_initial_stage`). Агар клиент
// метавонист марҳиларо интихоб кунад, deal фавран дар «омода барои шартнома»
// сохта мешуд ва ҳамаи талаботи марҳилаҳо убур мегардиданд.
//
// ПЕШ АЗ ПУР КАРДАН: `?contact=` ва `?lead=` аз суроға хонда мешаванд. Ин барои
// гузариш аз саҳифаи контакт ё lead лозим аст — корбар набояд ID-ро дастӣ
// нусхабардорӣ кунад.
//
// ҲИМОЯ АЗ SUBMIT-и ДУКАРАТА дар `useCrmMutation` аст (қулфи фаврӣ дар `ref`),
// на танҳо дар `disabled`-и тугма: байни клики аввал ва render-и нав чанд
// миллисония ҳаст ва дар ҳамон фосила клики дуюм мегузарад.

import { useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@buildhub/auth";
import type { OpportunityDetail } from "@buildhub/types";
import { useLocale } from "../../../../locale";
import {
  CrmPageHeader,
  CrmPermissionGuard,
  useCrmMutation,
} from "../../../../features/crm/shared";
import {
  EMPTY_OPPORTUNITY_FORM,
  OPPORTUNITIES_HREF,
  OPPORTUNITY_PERMISSIONS,
  OpportunityForm,
  opportunityFormToCreateBody,
  opportunityHref,
  type OpportunityFormValues,
} from "../../../../features/crm/opportunities";

export default function NewOpportunityPage() {
  const { t } = useLocale();
  const { client } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();

  const contact = searchParams.get("contact") ?? "";
  const lead = searchParams.get("lead") ?? "";

  const initial = useMemo<OpportunityFormValues>(
    () => ({ ...EMPTY_OPPORTUNITY_FORM, contact, lead }),
    [contact, lead]
  );

  const create = useCrmMutation<[OpportunityFormValues], OpportunityDetail>(
    (values) => client.crm.opportunities.create(opportunityFormToCreateBody(values)),
    {
      onSuccess: (detail) => {
        // Ба саҳифаи худи deal, на ба рӯйхат: баъди сохтан корбар қариб ҳамеша
        // амали навбатиро дар ҳамон deal иҷро мекунад (марҳила, таъинот).
        router.push(opportunityHref(detail.id));
      },
    }
  );

  return (
    <CrmPermissionGuard permission={OPPORTUNITY_PERMISSIONS.create}>
      <div className="stack" style={{ gap: 16 }}>
        <CrmPageHeader
          title={t("crm.opportunities.newTitle")}
          subtitle={t("crm.opportunities.newSubtitle")}
          backHref={OPPORTUNITIES_HREF}
          backLabel={t("crm.opportunities.backToList")}
        />

        <OpportunityForm
          mode="create"
          initial={initial}
          pending={create.loading}
          error={create.error}
          onSubmit={(values) => void create.mutate(values)}
          onCancel={() => router.push(OPPORTUNITIES_HREF)}
        />
      </div>
    </CrmPermissionGuard>
  );
}
