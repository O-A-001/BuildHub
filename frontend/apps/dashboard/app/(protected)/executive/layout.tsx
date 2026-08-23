"use client";

// Қабати (shell) бахши Маркази идораи роҳбар — ҳамон намунае, ки CRM дорад:
// панели паҳлӯи гурӯҳбандишуда (чап) + фазои саҳифа (рост).
//
// *** ЧАРО ПАНЕЛ, НА ДУ ҚАТОРИ TAB ***
// Модул 21 бахш дорад. Ду қатори tab дар боло (ченкунӣ дар 1440px) 21 калимаи
// хираро дар ду сатр мечид ва бахши ҷорӣ гум мешуд. Панел бахшҳоро ба чор
// гурӯҳ (ширкат / мониторинг / таҳлил / абзор) тақсим мекунад ва бахши фаъолро
// бо хати 3px-и норинҷӣ нишон медиҳад — шакл + вазни матн, на танҳо ранг.
//
// Ин ҶУДО аз `ExecutiveGuard`-и саҳифаҳост: қабат ҳеҷ иҷозатро намесанҷад ва
// ҳеҷ дархост намефиристад. Бандҳо ҳамон `SUBNAV`-и пештара ҳастанд бо ҳамон
// филтри иҷозат (`useExecutiveNav`); ҳеҷ route ё дастрасӣ тағйир наёфтааст.
//
// *** ЧАРО `<h1>` ИН ҶО НЕСТ ***
// `ExecutivePageHeader`-и ҳар саҳифа `<h1>`-и ягонаро медиҳад; қабат танҳо
// навигатсия аст.

import { Suspense, useEffect, useId, useState } from "react";
import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  bhColors,
  bhLayout,
  bhMotion,
  bhRadius,
  IconChevronDown,
  IconChevronUp,
  useInjectedStyles,
} from "@buildhub/ui";
import { useLocale } from "../../locale";
import { ExecutiveLoadingState } from "../../features/executive/shared";
import { isExecutiveNavActive, useExecutiveNav } from "../../features/executive/overview/chrome";

const SHELL_STYLE_ELEMENT_ID = "executive-shell-styles";

const SHELL_CSS = `
.bhx-shell { display: grid; grid-template-columns: 216px minmax(0, 1fr); gap: 24px; align-items: start; }
.bhx-shell-toggle { display: none; }
.bhx-shell-side { position: sticky; top: ${bhLayout.topbarHeight + 16}px; border: 1px solid ${bhColors.border}; border-radius: ${bhRadius.lg}px; background: ${bhColors.surface}; padding: 8px; }
.bhx-shell-group + .bhx-shell-group { margin-top: 10px; padding-top: 10px; border-top: 1px solid ${bhColors.border}; }
.bhx-shell-group-title { margin: 0 0 4px; padding: 4px 10px 2px; font-size: 11px; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; color: ${bhColors.textMuted}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.bhx-shell-link { display: flex; align-items: center; min-height: 34px; padding: 6px 10px 6px 13px; border-radius: ${bhRadius.md}px; color: ${bhColors.textStrong}; font-size: 13px; font-weight: 500; text-decoration: none; transition: background-color ${bhMotion.fast} ${bhMotion.ease}, color ${bhMotion.fast} ${bhMotion.ease}; }
.bhx-shell-link:hover { background: ${bhColors.surfaceMuted}; color: ${bhColors.text}; text-decoration: none; }
.bhx-shell-link[aria-current="page"] { background: ${bhColors.surfaceMuted}; color: ${bhColors.text}; font-weight: 600; box-shadow: inset 3px 0 0 0 ${bhColors.accent}; }
.bhx-shell-link:focus-visible, .bhx-shell-toggle:focus-visible { outline: 2px solid ${bhColors.focus}; outline-offset: 2px; }
@media (max-width: 900px), (pointer: coarse) { .bhx-shell-link { min-height: 44px; } }
@media (max-width: 900px) {
  .bhx-shell { grid-template-columns: minmax(0, 1fr); gap: 12px; }
  .bhx-shell-toggle { display: inline-flex; align-items: center; gap: 8px; width: fit-content; }
  .bhx-shell-side { position: static; display: none; }
  .bhx-shell-side[data-open="true"] { display: block; }
}
`;

export default function ExecutiveLayout({ children }: { children: ReactNode }) {
  const { t } = useLocale();
  const pathname = usePathname();
  const navId = useId();
  const groups = useExecutiveNav();
  const [menuOpen, setMenuOpen] = useState(false);

  useInjectedStyles(SHELL_STYLE_ELEMENT_ID, SHELL_CSS);

  // Drawer-и мобилӣ пас аз гузариш пӯшида мешавад.
  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  // Корбаре, ки ба ҳеҷ бахш иҷозат надорад, панелро намебинад; гейти худи
  // саҳифа (`ExecutiveGuard`) ҳолати «дастрасӣ нест»-ро мегӯяд.
  if (groups.length === 0) return <>{children}</>;

  return (
    <div className="bhx-shell">
      <button
        type="button"
        className="bhx-shell-toggle bh-btn"
        data-variant="secondary"
        aria-expanded={menuOpen}
        aria-controls={navId}
        onClick={() => setMenuOpen((open) => !open)}
      >
        {menuOpen ? <IconChevronUp size={16} /> : <IconChevronDown size={16} />}
        {t("executive.dashboard.subnav")}
      </button>

      <aside id={navId} className="bhx-shell-side" data-open={menuOpen ? "true" : "false"}>
        <nav aria-label={t("executive.dashboard.subnav")}>
          {groups.map((group) => (
            <div key={group.group} className="bhx-shell-group">
              <p className="bhx-shell-group-title">{t(group.labelKey)}</p>
              <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 2 }}>
                {group.items.map((item) => (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className="bhx-shell-link"
                      aria-current={isExecutiveNavActive(item.href, pathname) ? "page" : undefined}
                    >
                      {t(item.labelKey)}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </aside>

      <div style={{ minWidth: 0 }}>
        <Suspense fallback={<ExecutiveLoadingState label={t("executive.common.loading")} />}>{children}</Suspense>
      </div>
    </div>
  );
}
