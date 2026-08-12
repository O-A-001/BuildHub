"use client";

// `/executive/warehouse` — захира, арзиш, истеъмол, огоҳиҳо.
//
// Гейт: `executive.view` + `executive.view_operations`. Захира ба ЛОИҲА
// тақсим намешавад, бинобар ин блокҳои он барои scope-и чандлоиҳагӣ
// `available: false` мегиранд — саҳифа сабабро мегӯяд, на рӯйхати холӣ.
//
// Тамоми мантиқ дар `features/executive/analytics` мемонад — ҳамон қарордоди
// Phase 8/9: саҳифа ТУНУК аст ва танҳо `default export` дорад.

import { ExecutiveWarehouseSectionView } from "../../../features/executive/analytics";

export default function ExecutiveWarehousePage() {
  return <ExecutiveWarehouseSectionView />;
}
