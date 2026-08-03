"use client";

// Навиштани ҳолати филтрҳо ба URL.
//
// ЧАРО `window.history`, НА `useRouter().push`: Next 15 API-и модарзодии
// history-ро дастгирӣ мекунад ва `usePathname`/`useSearchParams` баъди он
// худ ба худ навсозӣ мешаванд. `router.push` бошад RSC-и саҳифаро аз нав
// мекашид — каталог маълумотро аллакай дар браузер мегирад, пас он рафту
// омади иловагӣ фақат сустӣ меовард.
//
// Ҳамаи компонентҳо ин функсияро тавассути prop-и `onNavigate` мегиранд, то
// ҳам дар тест (harness-и `next/navigation`) ва ҳам дар маҳсулот ЯГОНА роҳи
// навиштан бошад.

/** Ба таърих меафзояд (тағйири филтр — қадами back-и корбар). */
export function pushApartmentUrl(url: string): void {
  if (typeof window === "undefined") return;
  window.history.pushState(null, "", url);
}

/** Ҷои сабти ҷориро иваз мекунад (масалан танҳо тағйири намуди намоиш). */
export function replaceApartmentUrl(url: string): void {
  if (typeof window === "undefined") return;
  window.history.replaceState(null, "", url);
}
