"use client";

// Хроми муштараки саҳифаҳои ин мавҷ: subnav (§122) ва навори филтрҳо (§25).

import Link from "next/link";
import { usePathname } from "next/navigation";
import { EXECUTIVE_PERIODS } from "@buildhub/types";
import { useAuth } from "@buildhub/auth";
import { useLocale } from "../../../locale";
import {
  EXECUTIVE_PERMISSIONS,
  ExecutiveFilterField,
  ExecutiveFilterBar,
  controlStyle,
} from "../shared";
import { ANALYTICS_NAV_ITEMS } from "../analytics/routes";
import { ExecutiveSearch } from "../analytics/search-view";
import { executiveRoutes } from "./routes";
import type { ExecutiveFilters } from "./filters";

// =============================================================================
// 1. Subnav (§122)
// =============================================================================

interface SubnavItem {
  href: string;
  labelKey: string;
  permission: string;
}

/**
 * Бандҳои subnav.
 *
 * *** ЧАРО ТАНҲО БАНДҲОИ МАВҶУД ***
 * Банди ғайрифаъоли «ба зудӣ» дар DOM ҚАСДАН нест: он ба screen reader
 * ҳамчун истиноди воқеӣ мерасид, дар ҷустуҷӯи саҳифа пайдо мешуд ва ба
 * роҳбар ваъдаи дурӯғ медод.
 *
 * *** НАВОР ҲОЛО ПУРРА АСТ (§122) ***
 * Бандҳои бахшҳои аналитикӣ (фурӯш, молия, сохтмон, таъминот, анбор, сифат,
 * қувваи корӣ, муштариён) ва абзорҳои 10.9 (тамоюл, баррасӣ, ҳисобот) аз
 * `analytics/routes.ts` меоянд: он ҷо ҳар банд иҷозати ХУДРО дар паҳлӯи роҳ
 * эълон мекунад ва ҳеҷ рӯйхати дуюм нест.
 */
const SUBNAV: readonly SubnavItem[] = [
  {
    href: executiveRoutes.overview,
    labelKey: "executive.nav.overview",
    permission: EXECUTIVE_PERMISSIONS.view,
  },
  {
    href: executiveRoutes.projects,
    labelKey: "executive.nav.portfolio",
    permission: EXECUTIVE_PERMISSIONS.view,
  },
  {
    href: executiveRoutes.portfolio,
    labelKey: "executive.portfolio.title",
    permission: EXECUTIVE_PERMISSIONS.viewPortfolio,
  },
  // --- мавҷи 10.5/10.6: хавф, огоҳӣ ва қуттии корӣ ---
  //
  // Ҳар се `executive.view` мехоҳанд (ҳамон `EXECUTIVE_SECTION_PERMISSIONS`):
  // хониш дари модул аст, навиштан коди ҶУДО дорад
  // (`manage_risks`/`manage_alerts`) ва он дар худи саҳифа санҷида мешавад.
  {
    href: executiveRoutes.risks,
    labelKey: "executive.nav.risks",
    permission: EXECUTIVE_PERMISSIONS.view,
  },
  {
    href: executiveRoutes.riskMatrix,
    labelKey: "executive.nav.riskMatrix",
    permission: EXECUTIVE_PERMISSIONS.view,
  },
  {
    href: executiveRoutes.alerts,
    labelKey: "executive.nav.alerts",
    permission: EXECUTIVE_PERMISSIONS.view,
  },
  {
    href: executiveRoutes.inbox,
    labelKey: "executive.nav.inbox",
    permission: EXECUTIVE_PERMISSIONS.view,
  },
  {
    href: executiveRoutes.targets,
    labelKey: "executive.targets.title",
    permission: EXECUTIVE_PERMISSIONS.view,
  },
  {
    href: executiveRoutes.settings,
    labelKey: "executive.settings.title",
    permission: EXECUTIVE_PERMISSIONS.view,
  },
  // --- мавҷи 10.7–10.9: бахшҳои аналитикӣ, тамоюл, баррасӣ, ҳисобот ---
  ...ANALYTICS_NAV_ITEMS,
];

/**
 * Навори бахш + ҷустуҷӯи умумӣ (§87, §90).
 *
 * Ҷустуҷӯ маҳз ин ҷо меистад ва на дар ҳар саҳифа: он контексти ТАМОМИ
 * модул аст ва такрори он дар понздаҳ саҳифа маънои понздаҳ нусхаи debounce
 * ва понздаҳ ҷои фаромӯш кардани он мебуд.
 */
export function ExecutiveSubnav() {
  const { t } = useLocale();
  const { hasPermission } = useAuth();
  const pathname = usePathname();

  const items = SUBNAV.filter((item) => hasPermission(item.permission));
  if (items.length === 0) return null;

  return (
    <div
      className="row"
      style={{ gap: 12, alignItems: "flex-start", justifyContent: "space-between", flexWrap: "wrap" }}
    >
      <nav aria-label={t("executive.dashboard.subnav")} className="bhx-tabs">
        {items.map((item) => {
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className="bhx-tab bhx-focusable"
              aria-current={active ? "page" : undefined}
              aria-selected={active}
              role="tab"
            >
              {t(item.labelKey)}
            </Link>
          );
        })}
      </nav>

      <ExecutiveSearch />
    </div>
  );
}

// =============================================================================
// 2. Навори филтрҳо
// =============================================================================

export interface ExecutiveOption {
  value: string;
  label: string;
}

export interface ExecutiveFiltersBarProps {
  filters: ExecutiveFilters;
  onChange: (patch: Partial<ExecutiveFilters>) => void;
  portfolios?: readonly ExecutiveOption[];
  projects?: readonly ExecutiveOption[];
  disabled?: boolean;
}

/**
 * Давра ҳамеша намоён аст (`toolbar`), портфел ва лоиҳа низ: ҳар се
 * контексти ҲАР рақами саҳифаанд, на филтри «иловагӣ».
 */
export function ExecutiveFiltersBar({
  filters,
  onChange,
  portfolios = [],
  projects = [],
  disabled = false,
}: ExecutiveFiltersBarProps) {
  const { t } = useLocale();
  const custom = filters.period === "custom";

  return (
    <ExecutiveFilterBar
      summary={t("executive.common.filters")}
      toolbar={
        <>
          <ExecutiveFilterField
            label={t("executive.common.field.period")}
            htmlFor="executive-period"
          >
            {() => (
              <select
                id="executive-period"
                value={filters.period}
                disabled={disabled}
                onChange={(event) => onChange({ period: event.target.value })}
                style={controlStyle(false)}
              >
                {EXECUTIVE_PERIODS.map((code) => (
                  <option key={code} value={code}>
                    {t(`executive.period.${code}`)}
                  </option>
                ))}
              </select>
            )}
          </ExecutiveFilterField>

          <ExecutiveFilterField
            label={t("executive.dashboard.portfolioFilter")}
            htmlFor="executive-portfolio"
          >
            {() => (
              <select
                id="executive-portfolio"
                value={filters.portfolio}
                disabled={disabled}
                onChange={(event) => onChange({ portfolio: event.target.value })}
                style={controlStyle(false)}
              >
                <option value="">{t("executive.dashboard.allPortfolios")}</option>
                {portfolios.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            )}
          </ExecutiveFilterField>

          <ExecutiveFilterField
            label={t("executive.common.field.project")}
            htmlFor="executive-project"
          >
            {() => (
              <select
                id="executive-project"
                value={filters.project}
                disabled={disabled}
                onChange={(event) => onChange({ project: event.target.value })}
                style={controlStyle(false)}
              >
                <option value="">{t("executive.dashboard.allProjects")}</option>
                {projects.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            )}
          </ExecutiveFilterField>
        </>
      }
    >
      {/* Санаҳо танҳо барои давраи ДИЛХОҲ маъно доранд — вагарна сервер
          онҳоро сарфи назар мекунад ва корбар «филтри кор накарда»-ро мебинад. */}
      <ExecutiveFilterField
        label={t("executive.common.field.dateFrom")}
        htmlFor="executive-date-from"
      >
        {() => (
          <input
            id="executive-date-from"
            type="date"
            value={filters.date_from}
            disabled={disabled || !custom}
            onChange={(event) => onChange({ date_from: event.target.value })}
            style={controlStyle(false)}
          />
        )}
      </ExecutiveFilterField>
      <ExecutiveFilterField label={t("executive.common.field.dateTo")} htmlFor="executive-date-to">
        {() => (
          <input
            id="executive-date-to"
            type="date"
            value={filters.date_to}
            disabled={disabled || !custom}
            onChange={(event) => onChange({ date_to: event.target.value })}
            style={controlStyle(false)}
          />
        )}
      </ExecutiveFilterField>
    </ExecutiveFilterBar>
  );
}
