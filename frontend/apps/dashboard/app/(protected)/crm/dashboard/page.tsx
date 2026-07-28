"use client";

// Маршрути `/crm/dashboard` — саҳифаи асосии CRM.
//
// Файл қасдан ХОЛӢ аст: тамоми мантиқ дар `features/crm/dashboard` зиндагӣ
// мекунад. Ду сабаб:
//   * компоненти feature бе маршрут дар тест render мешавад — тест ба
//     `app/(protected)/...` вобаста намемонад;
//   * як домен метавонад дар чанд маршрут пайдо шавад (масалан widget-и ҳамон
//     рақамҳо дар саҳифаи дигар), ва он гоҳ ҳеҷ чиз кӯчонида намешавад.
//
// `"use client"` ҳатмист: саҳифа `useSearchParams` (филтрҳо дар URL) ва
// `useAuth` истифода мебарад. Сарҳади `Suspense`-и лозимии `useSearchParams`
// аллакай дар `app/(protected)/crm/layout.tsx` ҳаст.

import { CrmDashboardPage } from "../../../features/crm/dashboard";

export default function CrmDashboardRoute() {
  return <CrmDashboardPage />;
}
