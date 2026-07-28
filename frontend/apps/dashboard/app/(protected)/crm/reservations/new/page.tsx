"use client";

// Саҳифаи гузоштани банди нав.
//
// Контекст аз query string гирифта мешавад: саҳифаи объект, тамос, lead ё deal
// истиноди тайёр месозад (`newHoldHref(...)`) ва корбар ҳамон маълумотро
// дубора интихоб намекунад. Ҳар параметр ихтиёрист — саҳифа бе онҳо низ пурра
// кор мекунад.
//
// Худи шакл дар `HoldForm` аст: саҳифа танҳо иҷозат, сарлавҳа ва хондани
// параметрҳоро ба ӯҳда дорад.

import { useSearchParams } from "next/navigation";
import { useLocale } from "../../../../locale";
import { CrmPageHeader } from "../../../../features/crm/shared/components";
import { CrmPermissionGuard } from "../../../../features/crm/shared/stateful";
import {
  HOLD_PARAM_CONTACT,
  HOLD_PARAM_LEAD,
  HOLD_PARAM_OPPORTUNITY,
  HOLD_PARAM_UNIT,
  HoldForm,
  RESERVATIONS_HREF,
  RESERVATION_CREATE_HOLD,
} from "../../../../features/crm/reservations";

export default function NewReservationPage() {
  return (
    <CrmPermissionGuard permission={RESERVATION_CREATE_HOLD}>
      <NewReservation />
    </CrmPermissionGuard>
  );
}

function NewReservation() {
  const { t } = useLocale();
  const params = useSearchParams();

  // `URLSearchParams.get` барои калиди набуда `null` медиҳад — маҳз ҳамон
  // қиматест, ки шакл интизор аст, бинобар ин ягон табдил лозим нест.
  const unitId = params.get(HOLD_PARAM_UNIT);
  const contactId = params.get(HOLD_PARAM_CONTACT);
  const leadId = params.get(HOLD_PARAM_LEAD);
  const opportunityId = params.get(HOLD_PARAM_OPPORTUNITY);

  return (
    <div className="stack" style={{ gap: 16 }}>
      <CrmPageHeader
        title={t("crm.reservations.newTitle")}
        subtitle={t("crm.reservations.newSubtitle")}
        backHref={RESERVATIONS_HREF}
        backLabel={t("crm.reservations.backToList")}
      />
      <HoldForm
        initialUnitId={unitId}
        initialContactId={contactId}
        leadId={leadId}
        opportunityId={opportunityId}
      />
    </div>
  );
}
