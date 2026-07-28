"use client";

// Loader-и `allowed-actions` барои таваҷҷуҳ ба объект.
//
// `useAllowedActions` реестри loader-ҳоро дорад, зеро худи hook роҳҳои
// доменҳоро намедонад (вагарна қабати муштарак ба ҳар домен вобаста мешуд).
// Ҳар домен loader-и худро ЯК БОР мебандад — маҳз ин файл ҳамон як ҷои
// домени `unit_interest` аст.
//
// Бастан ҳангоми БОР ШУДАНИ модул иҷро мешавад: ҳар компоненте, ки аз
// `./index` чизе ворид мекунад, ба таври худкор реестри дурустро мегирад ва
// ҳеҷ саҳифа `options.load`-ро такрор навиштан лозим намекунад.

import { registerAllowedActionsLoader } from "../shared/hooks";

let registered = false;

/**
 * Loader-ро мебандад (идемпотентӣ).
 *
 * `resetAllowedActionsLoaders()` дар тестҳо реестрро тоза мекунад, бинобар ин
 * функсия содир мешавад ва тест метавонад онро аз нав даъват кунад. Парчами
 * `registered` танҳо кори такрории ҳангоми hot-reload-ро пешгирӣ мекунад.
 */
export function registerUnitInterestAllowedActions(): void {
  registerAllowedActionsLoader("unit_interest", (client, id) =>
    client.crm.unitInterests.allowedActions(id)
  );
  registered = true;
}

/** Танҳо барои тест: оё бастан иҷро шуд? */
export function isUnitInterestLoaderRegistered(): boolean {
  return registered;
}

registerUnitInterestAllowedActions();
