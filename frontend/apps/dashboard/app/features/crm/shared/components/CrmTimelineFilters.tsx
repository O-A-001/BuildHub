"use client";

// Филтри лентаи рӯйдодҳо.
//
// *** КАМБУДИЕ, КИ ИН КОМПОНЕНТ МЕБАНДАД ***
// `GET /crm/timeline/` аз рӯзи аввал `event_type`-ро дастгирӣ мекунад ва дар
// `@buildhub/i18n` калидҳои тайёри `crm.timeline.filterByType` ва
// `crm.timeline.allTypes` меистанд — вале ҳеҷ саҳифа онҳоро истифода
// намебурд. Дар натиҷа лентаи контакти фаъол ба рӯйхати садҳосатраи
// филтрнашаванда табдил меёфт: агент «кай занг задем?»-ро танҳо бо чашм
// меҷуст.
//
// *** ЧАРО РӮЙХАТИ НАВЪҲО АЗ i18n ГИРИФТА МЕШАВАД ***
// Backend барои навъҳои рӯйдод enum НАМЕДИҲАД (`/crm/meta/enums/` онро
// надорад), вале барои ҲАР коди `timeline.py` дар пакети тарҷума калиди
// `crm.timeline.event.<код>` ҳаст ва мувофиқати онҳо бо тести parity
// муҳофизат мешавад. Пас ягона сарчашмаи рӯйхат ҳамон пакет аст — рӯйхати
// сахткодшудаи дуюм фавран аз backend дур мешуд.

import { useMemo } from "react";
import { localeKeys } from "@buildhub/i18n";
import { useLocale } from "../../../../locale";
import { LabeledField } from "../../../../components/unit/ui";
import { CrmFilters } from "./CrmFilters";

/** Префикси калидҳои номи рӯйдод дар пакети тарҷума. */
const EVENT_KEY_PREFIX = "crm.timeline.event.";

export interface CrmTimelineFiltersProps {
  /** Коди ҷории `event_type`; сатри холӣ = «ҳама навъҳо». */
  eventType: string;
  onEventTypeChange: (value: string) => void;
  /** Ҳангоми боркунии аввал майдонро хомӯш мекунад. */
  disabled?: boolean;
}

export function CrmTimelineFilters({
  eventType,
  onEventTypeChange,
  disabled = false,
}: CrmTimelineFiltersProps) {
  const { t, locale } = useLocale();

  const options = useMemo(() => {
    return localeKeys(locale)
      .filter((key) => key.startsWith(EVENT_KEY_PREFIX))
      .map((key) => ({ value: key.slice(EVENT_KEY_PREFIX.length), label: t(key) }))
      .sort((left, right) => left.label.localeCompare(right.label, locale));
  }, [locale, t]);

  return (
    <CrmFilters
      summary={t("crm.common.filters")}
      activeCount={eventType === "" ? 0 : 1}
      onClear={() => onEventTypeChange("")}
      disabled={disabled}
    >
      <LabeledField label={t("crm.timeline.filterByType")} htmlFor="crm-timeline-event-type">
        <select
          id="crm-timeline-event-type"
          // Локатори қарордод: `crm-<домен>-filter-<номи параметри query>`.
          data-testid="crm-timeline-filter-event_type"
          className="crm-focusable"
          value={eventType}
          disabled={disabled}
          onChange={(event) => onEventTypeChange(event.target.value)}
        >
          <option value="">{t("crm.timeline.allTypes")}</option>
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </LabeledField>
    </CrmFilters>
  );
}

export default CrmTimelineFilters;
