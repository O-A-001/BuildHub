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
  crmColors,
} from "../../features/crm/shared/components";
import { configureCrmRealtime } from "../../features/crm/shared/hooks";

const SHELL_STYLE_ELEMENT_ID = "crm-shell-styles";

/**
 * CSS-и қабат.
 *
 * Дар экрани васеъ — ду сутун (меню + мазмун). Дар экрани танг меню пинҳон
 * мешавад ва танҳо баъди пахши тугма кушода мешавад: сутуни доимии 232px дар
 * телефон нисфи экранро мегирифт.
 */
const SHELL_CSS = `
.crm-shell { display: grid; grid-template-columns: 232px minmax(0, 1fr); gap: 24px; align-items: start; }
.crm-shell-toggle { display: none; }
.crm-shell-side { position: sticky; top: 16px; }
.crm-shell-group + .crm-shell-group { margin-top: 16px; }
.crm-shell-link { display: block; padding: 6px 10px; border-radius: 8px; color: #0f172a; }
.crm-shell-link:hover { background: #f1f5f9; }
.crm-shell-link[aria-current="page"] { background: #dbeafe; color: #1e40af; font-weight: 600; }
.crm-shell-link:focus-visible, .crm-shell-toggle:focus-visible { outline: 2px solid #2563eb; outline-offset: 2px; }
@media (max-width: 900px) {
  .crm-shell { grid-template-columns: minmax(0, 1fr); gap: 12px; }
  .crm-shell-toggle { display: inline-flex; align-items: center; gap: 8px; }
  .crm-shell-side { position: static; display: none; }
  .crm-shell-side[data-open="true"] { display: block; }
}
`;

/** Варақаи қабатро як маротиба ба `document.head` мегузорад. */
function useCrmShellStyles(): void {
  useEffect(() => {
    if (typeof document === "undefined") return;
    if (document.getElementById(SHELL_STYLE_ELEMENT_ID) !== null) return;
    const element = document.createElement("style");
    element.id = SHELL_STYLE_ELEMENT_ID;
    element.textContent = SHELL_CSS;
    document.head.appendChild(element);
  }, []);
}

export default function CrmLayout({ children }: { children: ReactNode }) {
  const { hasPermission, accessToken, client } = useAuth();
  const { t } = useLocale();
  const pathname = usePathname();
  const navId = useId();
  const titleId = useId();

  useCrmShellStyles();

  const [hydrated, setHydrated] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => setHydrated(true), []);

  // Realtime танҳо пас аз hydration ва танҳо дар қабати CRM танзим мешавад:
  // токен маҳз дар браузер дастрас аст, ва берун аз CRM ба он ниёз нест.
  // Ҳангоми баромадан танзимот бекор мешавад, то socket бо токени кӯҳна
  // дубора пайваст нашавад.
  //
  // Handshake бо ticket-и якдафъаина меравад (`getTicket`), на бо худи access
  // JWT: query string ба access log-и nginx пурра меафтад ва токени дарозумр
  // набояд ҳеҷ гоҳ ба он расад. Ticket пеш аз ҳар пайваст нав гирифта мешавад.
  useEffect(() => {
    configureCrmRealtime({
      getToken: () => accessToken(),
      getTicket: async () => {
        // Бе сессия дархост ҳам намеравад — realtime хомӯш мемонад.
        if (accessToken() === null) return null;
        const { ticket } = await client.createWsTicket();
        return ticket;
      },
    });
    return () => configureCrmRealtime(null);
  }, [accessToken, client]);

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
        className="crm-shell-toggle"
        aria-expanded={menuOpen}
        aria-controls={navId}
        onClick={() => setMenuOpen((open) => !open)}
      >
        {t("crm.navigation.sectionLabel")}
      </button>

      <aside id={navId} className="crm-shell-side" data-open={menuOpen ? "true" : "false"}>
        <nav aria-label={t("crm.navigation.sectionLabel")}>
          {CRM_NAV_GROUPS.map((group) => {
            const groupItems = items.filter((item) => item.group === group.group);
            if (groupItems.length === 0) return null;
            return (
              <div key={group.group} className="crm-shell-group">
                <p
                  style={{
                    margin: "0 0 6px",
                    padding: "0 10px",
                    fontSize: 11,
                    fontWeight: 700,
                    letterSpacing: "0.04em",
                    textTransform: "uppercase",
                    color: crmColors.textMuted,
                  }}
                >
                  {t(group.labelKey)}
                </p>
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
        <header className="stack" style={{ gap: 6, marginBottom: 16 }}>
          <CrmBreadcrumbs items={trail} />
          <p id={titleId} style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>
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
      className="crm-shell-link"
      aria-current={active ? "page" : undefined}
    >
      {t(item.labelKey)}
    </Link>
  );
}
