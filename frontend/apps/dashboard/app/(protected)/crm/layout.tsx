"use client";

// Қабати (shell) бахши CRM.
//
// Вазифаҳои он: менюи бахшҳо, роҳи ноншикаста, номи бахши ҷорӣ, сарҳади
// Suspense ва ҳолати фаҳмои «дастрасӣ нест». Ҳеҷ дархости домен ин ҷо нест —
// қабат бояд сабук бошад, вагарна ҳар гузариш дар дохили CRM онро аз нав бор
// мекард.
//
// *** ЧАРО ИН ҶО `<h1>` НЕСТ ***
// `CrmPageHeader` (компоненти муштарак) ошкоро мегӯяд, ки `<h1>`-и ягонаи
// саҳифа МАҲЗ дар он аст. Агар қабат низ `<h1>` медод, ҳар саҳифаи домен ду
// сарлавҳаи дараҷаи як мегирифт ва сохтори саҳифа барои screen reader вайрон
// мешуд. Барои ҳамин номи бахш ин ҷо ҳамчун НОМИ МИНТАҚА кор мекунад:
// `<section aria-labelledby>`. Он ҳам визуалӣ ҳаст ва ҳам дар a11y tree, вале
// сарлавҳа нест.
//
// *** ЧАРО ВАРАҚАИ CSS-и АЛОҲИДА ***
// Дар лоиҳа услубҳо inline мебошанд, вале media query бо `style`-и inline
// имконнопазир аст — маҳз он менюро дар мобилӣ ба тугмаи кушодашаванда табдил
// медиҳад. Варақа ЯК бор бо `id`-и худ ба `document.head` меафтад (ҳамон
// усули `useCrmSharedStyles`), бинобар ин такрор намешавад.
//
// *** `data-hydrated` ***
// E2E пеш аз пахши тугма интизори он мешавад, ки саҳифа воқеан «зинда» шуд
// (`e2e/support/helpers.ts` -> `pageInteractive`). Markup-и server пахшшаванда
// аст, вале ҳанӯз handler надорад ва пахш хомӯшона гум мешавад. Аломат дар
// `useEffect` гузошта мешавад — он танҳо баъди hydration иҷро мешавад.

import { Suspense, useEffect, useId, useState } from "react";
import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@buildhub/auth";
import {
  IconChevronDown,
  IconChevronUp,
  bhColors,
  bhLayout,
  bhRadius,
  useInjectedStyles,
} from "@buildhub/ui";
import { useLocale } from "../../locale";
import {
  CRM_NAV_GROUPS,
  crmNavTrail,
  findCrmNavItem,
  hasAnyCrmPermission,
  visibleCrmNavItems,
  type CrmNavItem,
} from "../../features/crm/navigation";
import {
  CrmBreadcrumbs,
  CrmErrorState,
  CrmLoadingState,
  useCrmSharedStyles,
} from "../../features/crm/shared/components";
// *** ЧАРО ИН ҶО ДИГАР `configureCrmRealtime` НЕСТ (Phase 14) ***
//
// Танзими канали зинда ба `(protected)/layout.tsx` кӯчонида шуд. Даъват
// ИДЕМПОТЕНТ НЕСТ: он пайвасти пешинаро пурра мебандад (`shutdown()`), сарфи
// назар аз шумораи обунашавандагон. Аз Phase 14 зангӯла дар қабати УМУМӢ ба
// ҳамон канал обуна мешавад, ва даъвати ин ҷо socket-и онро дар ҳар вуруд ба
// CRM аз нав месохт, ҳангоми баромадан бошад (`configureCrmRealtime(null)`)
// онро мекушт — зангӯла дар ҳар навигатсия «мурда» мемонд.
//
// Қабати CRM ҳамоно ҳамаи рӯйдодҳои худро мегирад: `useCrmRealtimeEvent` ба
// ҳамон пайвасти ЯГОНАи сатҳи модул обуна мешавад ва ба ҷои танзим танҳо
// ref-count-ро зиёд мекунад.

const SHELL_STYLE_ELEMENT_ID = "crm-shell-styles";

/**
 * CSS-и қабат.
 *
 * Зерменюи бахш ДАР ДОХИЛИ shell-и асосии барнома меистад: сайдбари асосӣ
 * графитӣ аст, ин панел равшан — сафед, бо ҳошияи 1px ва истинодҳои 13px.
 * Бахши фаъол бо матни графитӣ, заминаи хира ва тасмаи 3px-и норинҷӣ дар чап
 * нишон дода мешавад (ниг. `.crm-subnav-link` дар CSS-и муштарак) — ҳамон
 * нишондиҳандае, ки сайдбари асосӣ дорад, то корбар як забонро бинад.
 *
 * Дар экрани васеъ — ду сутун (зерменю + мазмун), зерменю зери topbar часпак
 * аст. Дар экрани танг зерменю пинҳон мешавад ва танҳо баъди пахши тугма
 * кушода мешавад: сутуни доимӣ дар телефон нисфи экранро мегирифт.
 */
const SHELL_CSS = `
.crm-shell { display: grid; grid-template-columns: 216px minmax(0, 1fr); gap: 24px; align-items: start; }
.crm-shell-toggle { display: none; }
.crm-shell-side { position: sticky; top: ${bhLayout.topbarHeight + 16}px; border: 1px solid ${bhColors.border}; border-radius: ${bhRadius.lg}px; background: ${bhColors.surface}; padding: 8px; }
.crm-shell-group + .crm-shell-group { margin-top: 10px; padding-top: 10px; border-top: 1px solid ${bhColors.border}; }
.crm-shell-group-title { margin: 0 0 4px; padding: 4px 10px 2px; font-size: 11px; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; color: ${bhColors.textMuted}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.crm-shell-link:focus-visible, .crm-shell-toggle:focus-visible { outline: 2px solid ${bhColors.focus}; outline-offset: 2px; }
.crm-shell-title { margin: 0; font-size: 18px; line-height: 1.25; font-weight: 600; color: ${bhColors.text}; overflow-wrap: anywhere; }
@media (max-width: 900px) {
  .crm-shell { grid-template-columns: minmax(0, 1fr); gap: 12px; }
  .crm-shell-toggle { display: inline-flex; align-items: center; gap: 8px; width: fit-content; }
  .crm-shell-side { position: static; display: none; }
  .crm-shell-side[data-open="true"] { display: block; }
}
`;

/** Варақаи қабатро як маротиба ба `document.head` мегузорад. */
function useCrmShellStyles(): void {
  // CSS-и муштараки CRM (`.crm-subnav-link`, тугмаҳои `bh-btn`) низ аз ҳамин ҷо
  // меояд, то зерменю ҳатто дар саҳифае, ки ҳеҷ компоненти муштарак надорад,
  // услуби худро гум накунад.
  useCrmSharedStyles();
  useInjectedStyles(SHELL_STYLE_ELEMENT_ID, SHELL_CSS);
}

export default function CrmLayout({ children }: { children: ReactNode }) {
  const { hasPermission } = useAuth();
  const { t } = useLocale();
  const pathname = usePathname();
  const navId = useId();
  const titleId = useId();

  useCrmShellStyles();

  const [hydrated, setHydrated] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => setHydrated(true), []);

  // Баъди гузариш менюи мобилӣ бояд пӯшида шавад — вагарна мазмуни нав дар
  // зери менюи кушода мемонад ва корбар фикр мекунад, ки чизе нашуд.
  useEffect(() => setMenuOpen(false), [pathname]);

  const allowed = hasAnyCrmPermission(hasPermission);
  const items = allowed ? visibleCrmNavItems(hasPermission) : [];
  const current = findCrmNavItem(pathname);
  const sectionTitle = t(current?.labelKey ?? "crm.navigation.crm");
  const trail = crmNavTrail(pathname).map((step) => ({
    key: step.key,
    label: t(step.labelKey),
    href: step.href,
  }));

  if (!allowed) {
    // Саҳифаи холӣ бадтарин ҳолат аст: корбар намедонад, ки ин камбудист ё
    // иҷозат нест. Ҳолати ошкоро бо роҳи ҳал (муроҷиат ба маъмур).
    return (
      <div data-hydrated={hydrated ? "true" : "false"}>
        <CrmErrorState
          variant="forbidden"
          title={t("crm.permissions.deniedTitle")}
          message={t("crm.permissions.denied")}
          hint={t("crm.permissions.deniedHint")}
        />
      </div>
    );
  }

  return (
    <div className="crm-shell" data-hydrated={hydrated ? "true" : "false"}>
      <button
        type="button"
        className="crm-shell-toggle bh-btn"
        data-variant="secondary"
        aria-expanded={menuOpen}
        aria-controls={navId}
        onClick={() => setMenuOpen((open) => !open)}
      >
        {menuOpen ? <IconChevronUp size={16} /> : <IconChevronDown size={16} />}
        {t("crm.navigation.sectionLabel")}
      </button>

      <aside id={navId} className="crm-shell-side" data-open={menuOpen ? "true" : "false"}>
        <nav aria-label={t("crm.navigation.sectionLabel")}>
          {CRM_NAV_GROUPS.map((group) => {
            const groupItems = items.filter((item) => item.group === group.group);
            if (groupItems.length === 0) return null;
            return (
              <div key={group.group} className="crm-shell-group">
                <p className="crm-shell-group-title">{t(group.labelKey)}</p>
                <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 2 }}>
                  {groupItems.map((item) => (
                    <li key={item.href}>
                      <CrmNavLink item={item} active={current?.href === item.href} />
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </nav>
      </aside>

      <div className="crm-shell-main" style={{ minWidth: 0 }}>
        <header className="stack" style={{ gap: 4, marginBottom: 16 }}>
          <CrmBreadcrumbs items={trail} />
          <p id={titleId} className="crm-shell-title">
            {sectionTitle}
          </p>
        </header>

        {/*
          Сарҳади Suspense: саҳифаҳои домен метавонанд `useSearchParams` ё
          боркунии lazy дошта бошанд, ва бе ин сарҳад тамоми қабат (бо меню)
          дар лаҳзаи гузариш нопадид мешуд.

          Сарҳади ХАТО дар `./error.tsx` аст — App Router онро худаш ба ҳамин
          сегмент мебандад ва он хатои `page.tsx`-ро мегирад.
        */}
        <section aria-labelledby={titleId}>
          <Suspense fallback={<CrmLoadingState variant="panel" label={t("crm.common.loading")} />}>
            {children}
          </Suspense>
        </section>
      </div>
    </div>
  );
}

/** Як истиноди меню. */
function CrmNavLink({ item, active }: { item: CrmNavItem; active: boolean }) {
  const { t } = useLocale();
  return (
    <Link
      href={item.href}
      className="crm-shell-link crm-subnav-link"
      aria-current={active ? "page" : undefined}
    >
      {t(item.labelKey)}
    </Link>
  );
}
