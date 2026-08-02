// Ҳалкунандаи API-и CMS-и мазмун барои саҳифаи dashboard.
//
// ЧАРО ҲАЛКУНАНДА, НА ИСТИФОДАИ МУСТАҚИМИ `client.publicContent`
// -------------------------------------------------------------
// Домени мазмун дар `packages/api-client/src/public-content.ts` зиндагӣ
// мекунад (Phase 4.12), вале adapter-и он дар constructor-и `ApiClient`
// (`packages/api-client/src/index.ts`) сохта мешавад — ва он файли МУШТАРАКИ
// чанд фаза аст. Се сатри васлкунӣ ба orchestrator дода шудааст
// (`needs_from_orchestrator`).
//
// Бинобар ин саҳифа ба `client.publicContent` МУСТАҚИМ такя намекунад:
//
//   * агар adapter васл шуда бошад — маҳз ҳамон истифода мешавад, бе ягон
//     нусхаи мантиқи auth/refresh/envelope;
//   * агар ҳанӯз васл нашуда бошад — саҳифа ҳолати ХАТОи локализатсияшуда
//     нишон медиҳад, на маълумоти сохта. Ҳеҷ mock ва ҳеҷ placeholder.
//
// Тестҳо API-и худро тавассути prop медиҳанд (dependency injection), бинобар
// ин ҳеҷ тест ба ин ҳалкунанда вобаста нест.

import type { PublicContentApi } from "./types";

/** Клиенте, ки метавонад adapter-и мазмунро дошта бошад (ё ҳанӯз надошта бошад). */
interface MaybeContentClient {
  publicContent?: PublicContentApi;
}

/** Adapter-и мазмун ё `null`, агар он ҳанӯз ба `ApiClient` васл нашуда бошад. */
export function resolveContentApi(client: unknown): PublicContentApi | null {
  const candidate = (client as MaybeContentClient | null)?.publicContent;
  return candidate ?? null;
}
