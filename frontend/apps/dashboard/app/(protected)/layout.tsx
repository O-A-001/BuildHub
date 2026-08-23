"use client";

// Қабати умумии ҳамаи саҳифаҳои ҳимояшуда: меню, интихоби забон ва баромад.
//
// *** ГЕЙТИ БАХШ ФУНКСИЯ АСТ, НА ЯК КОД ***
// Аксари бахшҳо як иҷозати «view» доранд, вале CRM чунин нест: он аз даҳ домен
// иборат аст ва ба саволи «оё корбар умуман ба CRM дастрасӣ дорад?» ТАНҲО
// реестри `features/crm/navigation.ts` ҷавоб медиҳад (`hasAnyCrmPermission`).
// Гейти `crm_contact.view`-и танҳо агенти фурӯшро, ки бо lead кор мекунад ва
// тамосро намебинад, аз ТАМОМИ бахш маҳрум мекард — ҳол он ки саҳифаҳои дохилӣ
// барояш кушодаанд.
//
// *** ЗАБОНҲО АЗ `LOCALES` МЕОЯНД ***
// Рӯйхати дастӣ як забонро фаромӯш мекунад ва тарҷумаҳои тайёр барои корбар
// дастнорас мемонанд. Ин ҷо ҳамон рӯйхатест, ки худи пакети i18n эълон
// мекунад — забони нав худ ба худ тугма мегирад.
//
// *** ДУ ДАРВОЗАИ ҶУДО: ИҶОЗАТ ва ПЛАН ***
// `hasPermission(code)` ба саволи «оё ин КОРБАР ҳақ дорад?» ҷавоб медиҳад,
// `hasFeature(code)` — ба саволи «оё ин ШИРКАТ ин модулро харидааст?».
// Онҳо ҳеҷ гоҳ ҳамдигарро иваз намекунанд: соҳиби ширкат ҳамаи иҷозатҳоро
// дорад, вале плани `starter` «Молия»-ро надорад. То ин ҷо меню танҳо саволи
// ЯКУМро медод ва натиҷа банди МУРДА буд — корбар ба `/finance` мезад ва
// 403 `feature_not_available` мегирифт (сценарияи D-и Manual QA).
//
// Бандҳои `/dashboard`, `/projects`, `/inventory`, `/members`, `/branches`,
// `/audit`, `/settings` ҚАСДАН гейти план НАДОРАНД: онҳо ҳастаи маҳсуланд ва
// дар ҳар план кор мекунанд. Бастани онҳо ширкати `starter`-ро аз идораи худи
// обунааш маҳрум мекард — яъне аз роҳи такмили план.

import { useCallback, useEffect, useState } from "react";
import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BhLogo,
  IconAudit,
  IconBranches,
  IconChevronLeft,
  IconChevronRight,
  IconClose,
  IconConstruction,
  IconCrm,
  IconCustomers,
  IconDashboard,
  IconDocuments,
  IconEquipment,
  IconExecutive,
  IconFinance,
  IconIntegrations,
  IconInventory,
  IconLogout,
  IconMembers,
  IconMenu,
  IconProcurement,
  IconProjects,
  IconSettings,
  IconWarehouse,
  IconWorkforce,
} from "@buildhub/ui";
import { useAuth } from "@buildhub/auth";
import { LOCALES } from "@buildhub/i18n";
import { useLocale } from "../locale";
import { CRM_HOME_HREF, hasAnyCrmPermission } from "../features/crm/navigation";
import { SAAS_SETTINGS_HOME, hasAnySaasPermission } from "../features/saas/navigation";
import { INTEGRATIONS_HOME, showIntegrationsNav } from "../features/integrations/navigation";
import { DOCUMENTS_HOME, showDocumentsNav } from "../features/documents/navigation";
import { showNotificationsBell } from "../features/notifications/navigation";
import { NotificationBell } from "../features/notifications/views/bell";
import { configureRealtime } from "../features/realtime";
import { useEntitlements } from "../features/saas/shared/entitlements";
// Луғати модули муштариён ҳанӯз дар `@buildhub/i18n` НЕСТ (дар ҳамин мавҷ
// агенти дигар ба `packages/i18n/src/customerPortal/*` менависад ва ду
// агент дар як файл бархӯрд мекарданд). То кӯчонидан номи банди меню аз
// луғати маҳаллии худи модул гирифта мешавад — имзо ҳамон имзои `t` аст.
import { customersText } from "../features/customers/shared/labels";

type NavGroup = "overview" | "sales" | "operations" | "finance" | "documents" | "admin";

interface NavItem {
  href: string;
  label: string;
  visible: boolean;
  /** Гурӯҳи сайдбар — ТАНҲО намоиш; дастрасӣ аз `visible` меояд. */
  group: NavGroup;
  icon: ReactNode;
}

/** Тартиби гурӯҳҳо дар сайдбар ва калиди унвони онҳо. */
const NAV_GROUPS: readonly { code: NavGroup; labelKey: string }[] = [
  { code: "overview", labelKey: "nav.group.overview" },
  { code: "sales", labelKey: "nav.group.sales" },
  { code: "operations", labelKey: "nav.group.operations" },
  { code: "finance", labelKey: "nav.group.finance" },
  { code: "documents", labelKey: "nav.group.documents" },
  { code: "admin", labelKey: "nav.group.admin" },
];

const SIDEBAR_STORAGE_KEY = "bh.sidebar";

/** Ҳолати сайдбар аз `localStorage` — ҳар хато фурӯ бурда мешавад. */
function readSidebarRail(): boolean {
  try {
    return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === "rail";
  } catch {
    return false;
  }
}

function writeSidebarRail(rail: boolean): void {
  try {
    window.localStorage.setItem(SIDEBAR_STORAGE_KEY, rail ? "rail" : "full");
  } catch {
    /* реҷаи private — ҳолат танҳо дар хотира мемонад */
  }
}

/** Ҳарфҳои аввали ном барои аватар; e-mail → ҳарфи аввал. */
function initialsOf(fullName: string | null | undefined, email: string): string {
  const source = (fullName ?? "").trim();
  if (source) {
    const parts = source.split(/\s+/).filter(Boolean);
    const first = parts[0]?.[0] ?? "";
    const second = parts.length > 1 ? parts[parts.length - 1]?.[0] ?? "" : "";
    return (first + second).toUpperCase();
  }
  return (email[0] ?? "?").toUpperCase();
}

export default function ProtectedLayout({ children }: { children: React.ReactNode }) {
  const { me, loading, companyId, logout, hasPermission, accessToken, client } = useAuth();
  const { hasFeature } = useEntitlements();
  const { t, locale, setLocale } = useLocale();
  const router = useRouter();
  const pathname = usePathname();

  // Сайдбар: рели танг дар миз (ҳолат дар localStorage) ва drawer дар мобилӣ.
  const [rail, setRail] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  useEffect(() => {
    setRail(readSidebarRail());
  }, []);
  useEffect(() => {
    setDrawerOpen(false);
  }, [pathname]);
  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setDrawerOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawerOpen]);
  const toggleRail = useCallback(() => {
    setRail((current) => {
      writeSidebarRail(!current);
      return !current;
    });
  }, []);

  useEffect(() => {
    if (loading) return;
    if (!me) router.replace("/login");
    else if (!companyId) router.replace("/select-company");
  }, [me, loading, companyId, router]);

  // *** ЧАРО КАНАЛИ ЗИНДА МАҲЗ ИН ҶО ТАНЗИМ МЕШАВАД (Phase 14) ***
  //
  // `configureRealtime` ИДЕМПОТЕНТ НЕСТ: ҳар даъват пайвасти пешинаро ПУРРА
  // мебандад (`connection?.shutdown()`), сарфи назар аз шумораи компонентҳои
  // обунашуда. То ин мавҷ ду ҷои даъват буд — `crm/layout.tsx` ва
  // `construction/analytics/page.tsx` — ва онҳо ба ҳам намерасиданд, зеро
  // корбар кам вақт ҳарду бахшро якҷоя мекушод.
  //
  // Зангӯла ин ҳолатро тағйир медиҳад: он дар ҳар саҳифа ҳаст ва ба ҳамон
  // канал обуна мешавад. Бо се ҷои даъват ҳар гузариш аз `/crm` ба саҳифаи
  // дигар `configureRealtime(null)`-и қабати CRM-ро иҷро мекард ва socket-и
  // зангӯларо МЕКУШТ; бозгашт онро аз нав месохт — яъне ticket-и нав, handshake-и
  // нав ва гум шудани рӯйдодҳо дар мобайн.
  //
  // Ҳалли интихобшуда: ЯК ҷои танзим дар қабати УМУМӢ ва бардоштани ду ҷои
  // дигар. Роҳи дигар — идемпотент кардани худи `configureRealtime` — рад шуд:
  // он бояд конфигуратсияи навро бо кӯҳна муқоиса кунад, ва ҳар ду
  // конфигуратсия функсияҳои НАВ доранд (`getTicket` дар ҳар render нав аст),
  // яъне муқоиса ё ҳамеша «фарқ дорад» медод (ҳеҷ чиз ҳал намешуд), ё
  // функсияҳоро нодида мегирифт (ва танзимоти воқеан навро гум мекард).
  // Як ҷои танзим ин саволро тамоман нест мекунад.
  //
  // Handshake бо ticket-и якдафъаина меравад, на бо худи access JWT: query
  // string ба access log-и nginx пурра меафтад ва токени дарозумр набояд ҳеҷ
  // гоҳ ба он расад. Пайваст худ ба худ КУШОДА НАМЕШАВАД — то он даме, ки
  // ҳадди аққал як компонент онро талаб кунад (ref-count дар сатҳи модул).
  useEffect(() => {
    configureRealtime({
      getToken: () => accessToken(),
      getTicket: async () => {
        // Бе сессия дархост ҳам намеравад — realtime хомӯш мемонад.
        if (accessToken() === null) return null;
        const { ticket } = await client.createWsTicket();
        return ticket;
      },
    });
    return () => configureRealtime(null);
  }, [accessToken, client]);

  if (loading || !me || !companyId) return <div className="center">{t("common.loading")}</div>;

  const nav: readonly NavItem[] = [
    { href: "/dashboard", label: t("nav.dashboard"), visible: true, group: "overview", icon: <IconDashboard /> },
    // Маркази назорати роҳбарият — АВВАЛИН банд пас аз `/dashboard`.
    // Ин саҳифаи РОҲБАРИЯТ аст: он ҷамъбасти ҳамаи модулҳои поёнро медиҳад,
    // бинобар ин дар ҷои поёни рӯйхат маъно надошт — соҳиби ширкат бояд онро
    // якум бинад, на пас аз ёздаҳ модули амалиётӣ.
    {
      href: "/executive",
      label: t("executive.common.moduleName"),
      visible: hasPermission("executive.view") && hasFeature("executive"),
      group: "overview",
      icon: <IconExecutive />,
    },
    { href: "/projects", label: t("nav.projects"), visible: hasPermission("project.view"), group: "operations", icon: <IconProjects /> },
    { href: "/inventory", label: t("nav.inventory"), visible: hasPermission("unit.view"), group: "sales", icon: <IconInventory /> },
    {
      href: CRM_HOME_HREF,
      label: t("crm.navigation.crm"),
      visible: hasAnyCrmPermission(hasPermission) && hasFeature("crm"),
      group: "sales",
      icon: <IconCrm />,
    },
    {
      href: "/construction",
      label: t("construction.common.moduleTitle"),
      visible: hasPermission("construction.view") && hasFeature("construction"),
      group: "operations",
      icon: <IconConstruction />,
    },
    {
      href: "/procurement",
      label: t("procurement.common.moduleTitle"),
      visible: hasPermission("procurement.view") && hasFeature("procurement"),
      group: "operations",
      icon: <IconProcurement />,
    },
    {
      href: "/warehouse",
      label: t("warehouse.common.moduleTitle"),
      visible: hasPermission("warehouse.view") && hasFeature("warehouse"),
      group: "operations",
      icon: <IconWarehouse />,
    },
    // Иҷозат ҳамон `warehouse.view` аст (техника аз анбор ҷудо нашудааст),
    // вале имконияти ПЛАН ҷудост: `equipment` як сатри ҷудои реестр аст ва
    // планҳо онро бе анбор мефурӯшанд.
    {
      href: "/equipment",
      label: t("equipment.common.moduleTitle"),
      visible: hasPermission("warehouse.view") && hasFeature("equipment"),
      group: "operations",
      icon: <IconEquipment />,
    },
    {
      href: "/finance",
      label: t("finance.common.moduleName"),
      visible: hasPermission("finance.view") && hasFeature("finance"),
      group: "finance",
      icon: <IconFinance />,
    },
    // Муштариён — пас аз молия ва пеш аз қувваи корӣ: ҳарду бахши «пул» дар
    // паҳлӯи ҳам меистанд, зеро корманди фурӯш аз `/finance` маҳз ба
    // пардохти муштарӣ мегузарад.
    //
    // Коди имконият `customer_portal` аст, на `customers`: реестри backend
    // маҳз ҳамин номро дорад ва номи дигар ҳамеша `undefined` (яъне
    // fail-open) медод — гейт бесадо аз кор мемонд.
    {
      href: "/customers",
      label: customersText(locale, "customers.common.moduleName"),
      visible: hasPermission("customers.view") && hasFeature("customer_portal"),
      group: "sales",
      icon: <IconCustomers />,
    },
    {
      href: "/workforce",
      label: t("workforce.common.moduleName"),
      visible: hasPermission("workforce.view") && hasFeature("workforce"),
      group: "operations",
      icon: <IconWorkforce />,
    },
    // *** МАРКАЗИ ҲУҶҶАТ (Phase 13) — пеш аз «Аъзоён» ***
    //
    // Ин банд гейти ПЛАН НАДОРАД ва ин ягона банди «модулӣ»-и чунин аст.
    // Сабаб меъморист, на фаромӯшӣ: маркази ҳуҷҷат қабати ФЕДЕРАТСИЯ аст ва
    // рӯи ҲАМАИ модулҳо кор мекунад — `apps/documents/views.py` ошкоро
    // `RequiresFeature` эълон намекунад. Бастани он ба як имконият маънои «бе
    // плани сохтмон ҳуҷҷатҳои CRM-ро ҳам намебинӣ»-ро медошт.
    //
    // Маҳдудияти план ба таври ТАБИӢ кор мекунад: навъе, ки модули он дар
    // плани ширкат нест, умуман сатр надорад ва дар феҳрист намеояд.
    //
    // `showDocumentsNav` аргументи дуюмро қабул мекунад ва онро НАДИДА
    // мегирад — имзои ягона бо `showIntegrationsNav` нигоҳ дошта мешавад, то
    // хонанда фавран бубинад, ки дарвозаи план ин ҷо ҚАСДАН нест.
    {
      href: DOCUMENTS_HOME,
      label: t("documents.common.moduleName"),
      visible: showDocumentsNav(hasPermission, hasFeature),
      group: "documents",
      icon: <IconDocuments />,
    },
    { href: "/members", label: t("nav.members"), visible: hasPermission("membership.view"), group: "admin", icon: <IconMembers /> },
    { href: "/branches", label: t("nav.branches"), visible: hasPermission("branch.view"), group: "admin", icon: <IconBranches /> },
    { href: "/audit", label: t("nav.audit"), visible: hasPermission("audit.view"), group: "admin", icon: <IconAudit /> },
    // *** ЯК БАНД БА ҶОИ ДУ (Phase 11) ***
    // Пештар ин ҷо ду банди ҷудо буданд — `/settings/website` ва
    // `/settings/website/homepage`. Ҳарду зерсаҳифаи ҳамон бахши танзимот
    // мебошанд ва менюи болоӣ аллакай понздаҳ банд дошт. Акнун ЯК банди
    // `/settings` ҳаст ва ҳарду саҳифаи сайт аз он ҷо дастрасанд.
    //
    // Гейт ба ЯК рамз ҷавоб надорад: модул ҳафт иҷозати ҷудо дорад
    // (`subscription.*`, `billing.*`, `usage.view`, `company.manage`), ва
    // `hasAnySaasPermission` ҳамон саволро медиҳад, ки худи саҳифаи
    // `/settings` медиҳад — ду ҷавоби гуногун наметавонанд бошанд.
    //
    // `/onboarding` дар меню ҚАСДАН НЕСТ: он роҳи ЯКДАФЪАИНАИ ширкати нав
    // аст (пас аз signup) ва банди доимии меню онро ба «саҳифаи ҳамеша
    // тайёр» табдил медод. Ба он аз `/settings` ва аз худи signup мераванд.
    {
      href: SAAS_SETTINGS_HOME,
      label: t("saas.company.settingsTitle"),
      visible: hasAnySaasPermission(hasPermission) || hasPermission("public_site.view"),
      group: "admin",
      icon: <IconSettings />,
    },
    // *** ИНТЕГРАТСИЯ (Phase 12) — зери «Танзимот» ***
    //
    // Ин ЯГОНА банди меню аст, ки ҲАР ДУ дарвозаро якҷоя мегирад:
    //
    //   * `integration.view` — «оё ин ОДАМ ҳуқуқ дорад?»;
    //   * `api_access`       — «оё ин ШИРКАТ API-ро харидааст?».
    //
    // Бе дуюмӣ банд МУРДА мешуд: соҳиби ширкат ҳамаи иҷозатҳоро дорад, вале
    // плани `starter` `api_access` НАДОРАД ва саҳифа 403
    // `feature_not_available` медод — маҳз ҳамон камбудии сценарияи D-и
    // Manual QA, ки барои бастани он `SaasEntitlementProvider` сохта шудааст.
    //
    // Худи саҳифа низ ҳамон ду дарвозаро такрор мекунад (`IntegrationGuard`):
    // меню роҳи ягонаи вуруд нест — суроғаро дастӣ низ нависанд мешавад.
    {
      href: INTEGRATIONS_HOME,
      label: t("integrations.common.moduleName"),
      visible: showIntegrationsNav(hasPermission, hasFeature),
      group: "admin",
      icon: <IconIntegrations />,
    },
  ];

  const company = me.companies.find((item) => item.id === companyId) ?? null;
  const isActive = (href: string) =>
    href === "/dashboard" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
  const activeItem = nav.find((item) => item.visible && isActive(item.href)) ?? null;
  const grouped = NAV_GROUPS.map((group) => ({
    ...group,
    items: nav.filter((item) => item.visible && item.group === group.code),
  })).filter((group) => group.items.length > 0);
  const initials = initialsOf(me.user.full_name, me.user.email);

  return (
    <div className="bh-shell" data-rail={rail ? "true" : "false"} data-drawer={drawerOpen ? "open" : "closed"}>
      <aside className="bh-sidebar" aria-label={t("nav.sidebar")}>
        <div className="bh-sidebar-head">
          <Link href="/dashboard" className="bh-logo" style={{ minWidth: 0 }} aria-label={t("app.title")}>
            <BhLogo text={t("app.title")} onDark size={15} />
          </Link>
          <button
            type="button"
            className="bh-icon-btn bh-sidebar-close"
            aria-label={t("nav.closeMenu")}
            onClick={() => setDrawerOpen(false)}
          >
            <IconClose />
          </button>
          <button
            type="button"
            className="bh-icon-btn bh-rail-toggle"
            aria-label={rail ? t("nav.expandSidebar") : t("nav.collapseSidebar")}
            aria-pressed={rail}
            onClick={toggleRail}
          >
            {rail ? <IconChevronRight /> : <IconChevronLeft />}
          </button>
        </div>
        {/*
          `className="nav"` ҳамчун синфи ҳамсаф мемонад: e2e-и дастӣ
          `nav.nav a[href="/finance"]`-ро мехонад. Қоидаи визуалӣ надорад.
        */}
        <nav className="nav bh-sidebar-scroll" aria-label={t("nav.main")}>
          {grouped.map((group) => (
            <ul key={group.code} className="bh-sidebar-group" aria-label={t(group.labelKey)}>
              <li aria-hidden="true" className="bh-sidebar-group-title" title={t(group.labelKey)}>
                {t(group.labelKey)}
              </li>
              {group.items.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="bh-nav-item"
                    aria-current={isActive(item.href) ? "page" : undefined}
                    title={rail ? item.label : undefined}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ))}
        </nav>
        <div className="bh-sidebar-foot">
          {company ? (
            <div className="bh-company" title={company.name}>
              <strong>{company.name}</strong>
              <span>{company.slug}</span>
            </div>
          ) : null}
        </div>
      </aside>
      <div className="bh-backdrop" aria-hidden="true" onClick={() => setDrawerOpen(false)} />
      <div className="bh-workspace">
        <header className="bh-topbar">
          <button
            type="button"
            className="bh-icon-btn bh-menu-toggle"
            aria-label={t("nav.openMenu")}
            aria-expanded={drawerOpen}
            onClick={() => setDrawerOpen(true)}
          >
            <IconMenu />
          </button>
          <div className="bh-topbar-title">
            {company ? <strong>{company.name}</strong> : <strong>{t("app.title")}</strong>}
            {activeItem ? (
              <>
                <span aria-hidden="true">/</span>
                <span>{activeItem.label}</span>
              </>
            ) : null}
          </div>
          <div className="bh-topbar-tools">
            {/*
              *** ЗАНГӮЛА (Phase 14) ***
              Гейт ТАНҲО иҷозат аст — ҳамон коде, ки худи сарҳад талаб мекунад.
              Он на танҳо намоишро, балки ДАРХОСТРО низ мебандад: бе
              `notification.view` компонент умуман mount намешавад ва ҳеҷ даъвати
              `unreadCount()` намеравад. Ин муҳим аст, зеро қабати умумӣ дар ҲАР
              саҳифа render мешавад ва як дархости 403-мегирифта дар он ҷо ба хатои
              доимии ҳар кушодани барнома табдил меёфт.
            */}
            {showNotificationsBell(hasPermission, hasFeature) ? <NotificationBell /> : null}
            <div className="bh-locale" role="group" aria-label={t("nav.language")}>
              {LOCALES.map((code) => (
                <button
                  key={code}
                  type="button"
                  // Забони ҷорӣ бо `aria-pressed` эълон мешавад: ранг ягона манбаи
                  // маъно набошад, вагарна корбари screen reader намедонад, ки
                  // ҳозир кадом забон фаъол аст.
                  aria-pressed={code === locale}
                  onClick={() => setLocale(code)}
                >
                  {t(`locale.${code}`)}
                </button>
              ))}
            </div>
            <div className="bh-user" title={me.user.email}>
              <span className="bh-avatar" aria-hidden="true">
                {initials}
              </span>
              <span className="muted">{me.user.email}</span>
            </div>
            <button
              type="button"
              className="bh-icon-btn"
              style={{ width: "auto", paddingLeft: 8, paddingRight: 8, gap: 6 }}
              aria-label={t("auth.logout")}
              onClick={() => {
                void logout();
                router.replace("/login");
              }}
            >
              <IconLogout size={18} />
              <span className="bh-logout-label">{t("auth.logout")}</span>
            </button>
          </div>
        </header>
        <main className="container bh-main">{children}</main>
      </div>
    </div>
  );
}
