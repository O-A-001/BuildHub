"use client";

// Матни намоиши кодҳо — БЕ ЯГОН enum-и сахткодшуда.
//
// Кодҳои банд (`status`, `reservation_type`, `deposit_status`,
// `source`) аз `/crm/meta/enums/` меоянд ва тавассути
// `useCrmDictionaries().label(...)` ба матн табдил меёбанд.
//
// ҲОЛАТИ ОБЪЕКТ (`UnitStatus`) ИСТИСНОСТ: он ба реестри enum-ҳои CRM дохил
// нашудааст (`apps/crm/meta.py` объектҳоро дар бар намегирад), вале Phase 2
// барои ҳамон кодҳо аллакай луғати i18n дорад — `status.<code>`. Бинобар ин
// матн аз ҳамон ҷо гирифта мешавад, ва коди ношинос ба «номаълум» меафтад,
// на ба калиди хом дар экран.

import { hasTranslation, type Locale } from "@buildhub/i18n";

/**
 * Матни ҳолати объект аз луғати Phase 2.
 *
 * `translate()` барои калиди набуда ХУДИ КАЛИДРО бармегардонад — яъне бе ин
 * санҷиш корбар «status.some_new_code»-ро дар экран медид. `hasTranslation`
 * маҳз ҳамин ҳолатро мебандад.
 */
export function unitStatusLabel(
  locale: Locale,
  t: (key: string) => string,
  code: string | null | undefined
): string {
  if (code === null || code === undefined || code === "") return t("crm.common.notSet");
  const key = `status.${code}`;
  return hasTranslation(locale, key) ? t(key) : t("crm.common.unknown");
}
