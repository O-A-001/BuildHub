"use client";

// Матни сатҳи таваҷҷуҳ (`interest_level`).
//
// ҚИМАТҲО ҲАМЕША АЗ СЕРВЕР МЕОЯНД: рӯйхати сатҳҳо аз `/crm/meta/statuses/`
// (домени `unit_interest` -> enum-и `InterestLevel`) гирифта мешавад ва ҳеҷ ҷо
// дар frontend сабт нашудааст. Ин модул ТАНҲО ба саволи «ин кодро чӣ гуна
// НАВИШТАН?» ҷавоб медиҳад.
//
// ЧАРО НЕ ФАҚАТ `useCrmDictionaries().label(...)`. Он аввал калиди
// `crm.enum.<kind>.<code>` / `crm.status.<kind>.<code>`-ро меҷӯяд, вале тести
// parity-и пакети i18n талаб мекунад, ки ҲАР калиди namespace бо `crm.<номи
// namespace>.` сар шавад — яъне `crm.enum.*` дар namespace-и `matching`
// имконнопазир аст. Бинобар ин тартиби ҷустуҷӯ чунин аст:
//
//   1. `crm.matching.level.<code>` — тарҷумаи мо (ҳар се забон);
//   2. `label("unit_interest", code)` — матни сервер аз `/crm/meta/statuses/`
//      ё матни «номаълум»-и луғат.
//
// Ҳамин тавр сатҳи НАВи backend бе ҳеҷ тағйири код дар UI пайдо мешавад ва ҳеҷ
// гоҳ ҳамчун коди хом («shortlisted») намоён намегардад.

import { useCallback } from "react";
import { hasTranslation } from "@buildhub/i18n";
import type { CrmEnumItem } from "@buildhub/types";
import { useLocale } from "../../../locale";
import { useCrmDictionaries } from "../shared/hooks";

/** Калиди домени `/crm/meta/statuses/`, ки сатҳҳои таваҷҷуҳро медиҳад. */
export const INTEREST_LEVEL_KIND = "unit_interest";

/** Калиди i18n-и як сатҳ. */
export function interestLevelKey(code: string): string {
  return `crm.matching.level.${code}`;
}

export interface InterestLevels {
  /** Код -> матни намоиш. Ҳеҷ гоҳ коди хом бармегардонад. */
  label: (code: string) => string;
  /** Қиматҳои интихобшаванда бо матни маҳаллисозишуда. */
  options: CrmEnumItem[];
  /** Оё луғат бор шуд (форма то ин лаҳза набояд `<select>` фиристад). */
  ready: boolean;
}

export function useInterestLevels(): InterestLevels {
  const { locale, t } = useLocale();
  const dictionaries = useCrmDictionaries();
  const { label: dictionaryLabel, ready } = dictionaries;

  const label = useCallback(
    (code: string): string => {
      if (code === "") return t("crm.common.unknown");
      const key = interestLevelKey(code);
      if (hasTranslation(locale, key)) return t(key);
      return dictionaryLabel(INTEREST_LEVEL_KIND, code);
    },
    [dictionaryLabel, locale, t]
  );

  const options = dictionaries
    .options(INTEREST_LEVEL_KIND)
    .map((item) => ({ value: item.value, label: label(item.value) }));

  return { label, options, ready };
}
