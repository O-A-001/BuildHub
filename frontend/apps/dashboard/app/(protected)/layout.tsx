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

import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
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

interface NavItem {
  href: string;
  label: string;
  visible: boolean;
}

export default function ProtectedLayout({ children }: { children: React.ReactNode }) {
  const { me, loading, companyId, logout, hasPermission, accessToken, client } = useAuth();
  const { hasFeature } = useEntitlements();
  const { t, locale, setLocale } = useLocale();
  const router = useRouter();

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
    { href: "/dashboard", label: t("nav.dashboard"), visible: true },
    // Маркази назорати роҳбарият — АВВАЛИН банд пас аз `/dashboard`.
    // Ин саҳифаи РОҲБАРИЯТ аст: он ҷамъбасти ҳамаи модулҳои поёнро медиҳад,
    // бинобар ин дар ҷои поёни рӯйхат маъно надошт — соҳиби ширкат бояд онро
    // якум бинад, на пас аз ёздаҳ модули амалиётӣ.
    {
      href: "/executive",
      label: t("executive.common.moduleName"),
      visible: hasPermission("executive.view") && hasFeature("executive"),
    },
    { href: "/projects", label: t("nav.projects"), visible: hasPermission("project.view") },
    { href: "/inventory", label: t("nav.inventory"), visible: hasPermission("unit.view") },
    {
      href: CRM_HOME_HREF,
      label: t("crm.navigation.crm"),
      visible: hasAnyCrmPermission(hasPermission) && hasFeature("crm"),
    },
    {
      href: "/construction",
      label: t("construction.common.moduleTitle"),
      visible: hasPermission("construction.view") && hasFeature("construction"),
    },
    {
      href: "/procurement",
      label: t("procurement.common.moduleTitle"),
      visible: hasPermission("procurement.view") && hasFeature("procurement"),
    },
    {
      href: "/warehouse",
      label: t("warehouse.common.moduleTitle"),
      visible: hasPermission("warehouse.view") && hasFeature("warehouse"),
    },
    // Иҷозат ҳамон `warehouse.view` аст (техника аз анбор ҷудо нашудааст),
    // вале имконияти ПЛАН ҷудост: `equipment` як сатри ҷудои реестр аст ва
    // планҳо онро бе анбор мефурӯшанд.
    {
      href: "/equipment",
      label: t("equipment.common.moduleTitle"),
      visible: hasPermission("warehouse.view") && hasFeature("equipment"),
    },
    {
      href: "/finance",
      label: t("finance.common.moduleName"),
      visible: hasPermission("finance.view") && hasFeature("finance"),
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
    },
    {
      href: "/workforce",
      label: t("workforce.common.moduleName"),
      visible: hasPermission("workforce.view") && hasFeature("workforce"),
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
    },
    { href: "/members", label: t("nav.members"), visible: hasPermission("membership.view") },
    { href: "/branches", label: t("nav.branches"), visible: hasPermission("branch.view") },
    { href: "/audit", label: t("nav.audit"), visible: hasPermission("audit.view") },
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
    },
  ];

  return (
    <div>
      <nav className="nav">
        <strong>{t("app.title")}</strong>
        {nav.map((item) =>
          item.visible ? (
            <Link key={item.href} href={item.href}>
              {item.label}
            </Link>
          ) : null
        )}
        <span style={{ marginLeft: "auto" }} />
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
        <div className="row" role="group" aria-label={t("nav.language")}>
          {LOCALES.map((code) => (
            <button
              key={code}
              type="button"
              className="muted"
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
        <span className="muted">{me.user.email}</span>
        <button
          type="button"
          className="muted"
          onClick={() => {
            void logout();
            router.replace("/login");
          }}
        >
          {t("auth.logout")}
        </button>
      </nav>
      <main className="container">{children}</main>
    </div>
  );
}
