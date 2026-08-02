"use client";

// Навиштани ҳолати ҷустуҷӯ ба URL.
//
// ЧАРО `window.history`, НА `useRouter().push`: Next 15 API-и модарзодии
// history-ро дастгирӣ мекунад ва `useSearchParams` баъди он худ ба худ навсозӣ
// мешавад. `router.push` бошад RSC-и саҳифаро аз нав мекашид — ҷустуҷӯ
// маълумотро аллакай дар браузер мегирад, пас он рафту омади иловагӣ фақат
// сустӣ меовард.

/** Ба таърих меафзояд (пурсиши нав — қадами back-и корбар). */
export function pushSearchUrl(url: string): void {
  if (typeof window === "undefined") return;
  window.history.pushState(null, "", url);
}

/** Ҷои сабти ҷориро иваз мекунад (тағйири филтр дар дохили ҳамон пурсиш). */
export function replaceSearchUrl(url: string): void {
  if (typeof window === "undefined") return;
  window.history.replaceState(null, "", url);
}
