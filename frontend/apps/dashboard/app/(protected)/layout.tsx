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

import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@buildhub/auth";
import { LOCALES } from "@buildhub/i18n";
import { useLocale } from "../locale";
import { CRM_HOME_HREF, hasAnyCrmPermission } from "../features/crm/navigation";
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
  const { me, loading, companyId, logout, hasPermission } = useAuth();
  const { t, locale, setLocale } = useLocale();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    if (!me) router.replace("/login");
    else if (!companyId) router.replace("/select-company");
  }, [me, loading, companyId, router]);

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
      visible: hasPermission("executive.view"),
    },
    { href: "/projects", label: t("nav.projects"), visible: hasPermission("project.view") },
    { href: "/inventory", label: t("nav.inventory"), visible: hasPermission("unit.view") },
    {
      href: CRM_HOME_HREF,
      label: t("crm.navigation.crm"),
      visible: hasAnyCrmPermission(hasPermission),
    },
    {
      href: "/construction",
      label: t("construction.common.moduleTitle"),
      visible: hasPermission("construction.view"),
    },
    {
      href: "/procurement",
      label: t("procurement.common.moduleTitle"),
      visible: hasPermission("procurement.view"),
    },
    {
      href: "/warehouse",
      label: t("warehouse.common.moduleTitle"),
      visible: hasPermission("warehouse.view"),
    },
    {
      href: "/equipment",
      label: t("equipment.common.moduleTitle"),
      visible: hasPermission("warehouse.view"),
    },
    {
      href: "/finance",
      label: t("finance.common.moduleName"),
      visible: hasPermission("finance.view"),
    },
    // Муштариён — пас аз молия ва пеш аз қувваи корӣ: ҳарду бахши «пул» дар
    // паҳлӯи ҳам меистанд, зеро корманди фурӯш аз `/finance` маҳз ба
    // пардохти муштарӣ мегузарад.
    {
      href: "/customers",
      label: customersText(locale, "customers.common.moduleName"),
      visible: hasPermission("customers.view"),
    },
    {
      href: "/workforce",
      label: t("workforce.common.moduleName"),
      visible: hasPermission("workforce.view"),
    },
    { href: "/members", label: t("nav.members"), visible: hasPermission("membership.view") },
    { href: "/branches", label: t("nav.branches"), visible: hasPermission("branch.view") },
    { href: "/audit", label: t("nav.audit"), visible: hasPermission("audit.view") },
    {
      href: "/settings/website",
      label: t("websiteSettings.title"),
      visible: hasPermission("public_site.view"),
    },
    {
      href: "/settings/website/homepage",
      label: t("landingCms.title"),
      visible: hasPermission("public_site.view"),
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
