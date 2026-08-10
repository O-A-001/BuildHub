// Табдили хатои backend ба калиди i18n.
//
// ЧАРО ин ҷо, на дар ҳар саҳифа: харидор ҳеҷ гоҳ набояд коди хом
// (`customer_portal_disabled`) ё матни хоми backend-ро бинад. Ҳамин ҷо
// қоидаи ягона аст: агар барои коди backend матни тарҷумашуда бошад — ҳамон,
// вагарна калиди fallback-и худи саҳифа.

import { ApiClientError } from "@buildhub/api-client";
import { hasTranslation, type Locale } from "@buildhub/i18n";

/**
 * Калиди i18n барои хатои гирифташуда.
 *
 * `fallbackKey` калиди КОНТЕКСТӢ аст (масалан «телефон ё парол нодуруст»),
 * на паёми умумӣ — вагарна корбар аз хатои шабака ва хатои парол ҳамон як
 * ҷумларо мегирифт.
 */
export function portalErrorKey(locale: Locale, error: unknown, fallbackKey: string): string {
  if (!(error instanceof ApiClientError) || error.code === "") return fallbackKey;
  const key = `customerPortal.errors.${error.code}`;
  return hasTranslation(locale, key) ? key : fallbackKey;
}
