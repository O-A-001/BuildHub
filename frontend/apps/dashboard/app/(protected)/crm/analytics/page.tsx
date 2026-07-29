"use client";

// Маршрути `/crm/analytics` — ҳашт бахши таҳлил.
//
// Ҳамон қоидаи `/crm/dashboard`: файли маршрут танҳо компоненти домен-ро
// мегузорад, то тестҳо ба сохтори `app/(protected)/...` вобаста набошанд ва
// худи бахш дар ҳар ҷои дигар низ истифода шавад.
//
// `"use client"`: бахш филтрҳоро дар URL нигоҳ медорад (`useSearchParams`) ва
// ба `useAuth` такя мекунад. Сарҳади `Suspense` дар қабати CRM аст.

import { CrmAnalyticsPage } from "../../../features/crm/analytics";

export default function CrmAnalyticsRoute() {
  return <CrmAnalyticsPage />;
}
