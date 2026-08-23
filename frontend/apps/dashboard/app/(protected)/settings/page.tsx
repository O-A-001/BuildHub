"use client";

// Саҳифаи РЕШАГИИ бахши танзимот (Phase 11).
//
// *** ЧАРО ИН САҲИФА УМУМАН ЛОЗИМ БУД ***
// `features/saas/navigation.ts` аллакай `/settings`-ро ҳамчун хонаи модул
// эълон мекард ва ҳар роҳи ноншикаста аз он оғоз мешуд — вале худи саҳифа
// вуҷуд НАДОШТ. Ҳар «Танзимот»-и breadcrumb ба 404 мебурд. Ин ҷо ҳамон
// реестр ба кортҳо табдил меёбад: ЯК сарчашма, ҳам барои меню ва ҳам барои
// ин рӯйхат.
//
// *** ЧАРО ГЕЙТ ДУ ЗИНА ДОРАД ***
// `SaasGuard` ба саволи «оё корбар умуман ба танзимот дастрасӣ дорад?» ҷавоб
// медиҳад — ва ин савол ба ЯК рамз ҷавоб надорад: модул ҳафт иҷозати ҷудо
// дорад. Аз ин рӯ дари вуруд `hasAnySaasPermission` аст, ва ҳар КОРТ бо
// `canSeeSaasNavItem`-и худаш филтр мешавад. Бе зинаи дуюм корбари молиявӣ
// корти «Аъзоён»-ро медид ва ба 403 мезад.

import Link from "next/link";
import type { ReactNode } from "react";
import { useAuth } from "@buildhub/auth";
import {
  IconChecklist,
  IconChevronRight,
  IconMembers,
  IconNotifications,
  IconPayment,
  IconSettings,
  IconWebsite,
  Panel,
  bhColors,
  bhFont,
  type BhIconProps,
} from "@buildhub/ui";
import { useLocale } from "../../locale";
import {
  SAAS_NAV_GROUPS,
  canSeeSaasNavItem,
  hasAnySaasPermission,
  visibleSaasNavItems,
  type SaasNavGroup,
  type SaasNavItem,
} from "../../features/saas/navigation";
import {
  SaasErrorState,
  SaasPageHeader,
  saasRoutes,
  useEntitlements,
  useSaasSharedStyles,
} from "../../features/saas/shared";
// Танзимоти ШАХСИИ огоҳинома (Phase 14). Он ба реестри `features/saas` дохил
// НАМЕШАВАД ва набояд шавад: он реестр қарордоди модули SaaS аст (обуна,
// ҳисоб, аъзоён), огоҳинома бошад ба домени худ тааллуқ дорад. Ин ҷо танҳо
// ЯК корт бо гейти ХУДИ он гузошта мешавад — ҳамон намунаи `WEBSITE_LINKS`.
import { showNotificationSettings } from "../../features/notifications/navigation";
import { notificationRoutes } from "../../features/notifications/shared/constants";
// Сиёсати супоридани объект (Phase 9.8). Он низ ба реестри `features/saas`
// дохил НАМЕШАВАД ва набояд шавад — он қарордоди модули SaaS аст, супоридан
// бошад ба домени муштариён тааллуқ дорад. Ҳамон намунаи `WEBSITE_LINKS`:
// ЯК корт бо гейти ХУДИ он.
import {
  CUSTOMERS_PERMISSIONS,
  customersRoutes,
  useCustomersText,
} from "../../features/customers";

/**
 * Роҳҳое, ки backend ҳанӯз НАДОРАД.
 *
 * *** ЧАРО ИН РӮЙХАТ ХОЛӢ АСТ, ВАЛЕ БОҚӢ МОНД ***
 * Дар оғози ин мавҷ `/settings/billing/invoices` дар он буд: реестри
 * навигатсия онро эълон мекард, вале `apps/common/api/urls_v1.py` ягон роҳи
 * `billing/` надошт. Ду роҳи бад буд — саҳифаи «ба зудӣ» (қарзро пинҳон
 * мекард) ё ҳеҷ кор накардан (корт ба 404-и Next мебурд). Роҳи сеюм: корт
 * МЕМОНАД, вале ҳамчун ғайрифаъол.
 *
 * Мавҷи биллинг (Phase 11.7–11.10) endpoint-ро овард ва рӯйхат холӣ шуд.
 * Худи механизм боқӣ мемонад: банди нави реестр, ки backend ҳанӯз надорад,
 * ба ҳамин ҷо навишта шавад — на ба шарҳи пароканда.
 *
 * Ниг. `packages/api-client/src/saas/billing.ts` -> `PENDING_SAAS_ENDPOINTS`.
 */
const PENDING_ROUTES: readonly string[] = [];

/**
 * Ду саҳифаи САЙТИ ОММАВӢ, ки пеш аз Phase 11 бандҳои ҶУДОИ менюи болоӣ
 * буданд.
 *
 * Онҳо дар `features/saas/navigation.ts` НЕСТАНД ва набояд бошанд: реестри
 * он қарордоди модули SaaS аст, ва сайт ба домени `public_site` тааллуқ
 * дорад. Вале маҳз ин саҳифа акнун ягона дари онҳост — банди меню бардошта
 * шуд. Бе ин блок ҳар корбари `public_site.view` дастрасии худро ГУМ мекард
 * (ду роҳи маълум фақат дар хотираи корбар мемонданд).
 */
const WEBSITE_LINKS: readonly { href: string; labelKey: string }[] = [
  { href: "/settings/website", labelKey: "websiteSettings.title" },
  { href: "/settings/website/homepage", labelKey: "landingCms.title" },
];

/** Аломати ҳар гурӯҳи реестр — танҳо ороиш, маъно аз сарлавҳаи матнӣ меояд. */
const GROUP_ICONS: Readonly<Record<SaasNavGroup, (props: BhIconProps) => JSX.Element>> = {
  company: IconSettings,
  billing: IconPayment,
  access: IconMembers,
};

export default function SettingsHomePage() {
  const { hasPermission } = useAuth();
  const { hasFeature } = useEntitlements();
  const { t } = useLocale();
  // Калидҳои `customers.*` дар луғати МАҲАЛЛИИ модул зиндагӣ мекунанд, на дар
  // `@buildhub/i18n` — `t`-и глобалӣ барои онҳо калиди ХОМ бармегардонад.
  const { ct } = useCustomersText();
  useSaasSharedStyles();

  // *** ДУ ШАРТ: ИҶОЗАТ ва ПЛАН ***
  // Сайти оммавӣ имконияти `public_website`-и реестри планҳост. Бе гейти план
  // корбар кортро мебинад, ба он мезанад ва 403 `feature_not_available`
  // мегирад. Худи `/settings` ба план вобаста НЕСТ (вагарна ширкат ба саҳифаи
  // ивази план расида наметавонист) — танҳо ҳамин ду корт.
  const canSeeWebsite = hasPermission("public_site.view") && hasFeature("public_website");

  // *** ЧАРО ИН КОРТ УМУМАН ЛОЗИМ БУД ***
  // `PortalHandoverPolicy` танзими сатҳи ШИРКАТ аст ва ба ҳеҷ кортаи муштарӣ
  // тааллуқ надорад. Бе ин ҷо саҳифа ягон дари навигатсионӣ надошт — яъне
  // маҳз ҳамон нуқсони «модел ҳаст, роҳи расидан нест», ки ин мавҷ мебандад,
  // як зина болотар такрор мешуд.
  const canSeeHandoverPolicy =
    hasPermission(CUSTOMERS_PERMISSIONS.view) && hasFeature("customer_portal");

  // Дари вуруд: ҳамон савол, ки `(protected)/layout.tsx` барои банди меню
  // медиҳад — ду ҷавоби гуногун наметавонанд бошанд.
  if (!hasAnySaasPermission(hasPermission) && !canSeeWebsite) {
    return (
      <SaasErrorState variant="forbidden" message={t("saas.errors.permission_denied")} />
    );
  }

  const visible = visibleSaasNavItems(hasPermission).filter(
    (item) => item.href !== saasRoutes.settings
  );

  return (
    <div className="stack" style={{ gap: 20 }}>
      <SaasPageHeader
        title={t("saas.company.settingsTitle")}
        subtitle={t("saas.company.settingsSubtitle")}
      />

      <div className="bhsa-settings-grid">
        {SAAS_NAV_GROUPS.map((group) => {
          const items = visible.filter((item) => item.group === group.group);
          if (items.length === 0) return null;
          const Icon = GROUP_ICONS[group.group];
          return (
            <SettingsGroup key={group.group} title={t(group.labelKey)} icon={<Icon size={18} />}>
              {items.map((item) => (
                <SectionCard key={item.href} item={item} />
              ))}
            </SettingsGroup>
          );
        })}

      {/*
        *** ТАНЗИМОТИ ОГОҲИНОМА (Phase 14) ***
        Ин ЯГОНА дари саҳифаи `/settings/notifications` дар навигатсия аст:
        менюи болоӣ банди ҷудо намегирад (он аллакай ҳабдаҳ банд дорад) ва
        танзимоти ШАХСИИ корбар ба он ҷо тааллуқ надорад. Бе ин корт саҳифа
        танҳо аз худи `/notifications` дастрас мешуд — яъне корбаре, ки танҳо
        соатҳои хомӯширо гузоштан мехоҳад, онро ҳеҷ гоҳ намеёфт.

        Гейт ҳамон савол аст, ки худи саҳифа медиҳад (`NotificationGuard`) — ду
        ҷавоби гуногун наметавонанд бошанд.
      */}
        {showNotificationSettings(hasPermission) ? (
          <SettingsGroup
            title={t("notifications.common.moduleName")}
            icon={<IconNotifications size={18} />}
          >
            <NavRow
              href={notificationRoutes.settings}
              label={t("notifications.nav.settings")}
              path={notificationRoutes.settings}
            />
          </SettingsGroup>
        ) : null}

        {canSeeHandoverPolicy ? (
          <SettingsGroup title={ct("customers.common.moduleName")} icon={<IconChecklist size={18} />}>
            <NavRow
              href={customersRoutes.handoverPolicy}
              label={ct("customers.handoverPolicy.title")}
              path={customersRoutes.handoverPolicy}
            />
          </SettingsGroup>
        ) : null}

        {canSeeWebsite ? (
          <SettingsGroup title={t("websiteSettings.title")} icon={<IconWebsite size={18} />}>
            {WEBSITE_LINKS.map((link) => (
              <NavRow key={link.href} href={link.href} label={t(link.labelKey)} path={link.href} />
            ))}
          </SettingsGroup>
        ) : null}
      </div>
    </div>
  );
}

/**
 * Як гурӯҳи танзимот — корт бо аломат ва рӯйхати истинодҳо.
 *
 * Аломат ороиш аст (`aria-hidden` дар худи икон); номи гурӯҳ ҳамеша матн аст.
 */
function SettingsGroup({
  title,
  icon,
  children,
}: {
  title: string;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <Panel as="section" padding="16px 18px" style={{ display: "grid", gap: 10, minWidth: 0 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <span className="bhsa-nav-mark">{icon}</span>
        <h2 style={{ margin: 0, fontSize: bhFont.size.cardTitle, fontWeight: 600 }}>{title}</h2>
      </div>
      <ul className="bhsa-nav-list">{children}</ul>
    </Panel>
  );
}

/** Сатри истинод: тамға + роҳ, тирча дар рост. `data-nav` қарордоди тест аст. */
function NavRow({
  href,
  label,
  path,
  hint,
  pending = false,
}: {
  href: string;
  label: string;
  path: string;
  hint?: string;
  pending?: boolean;
}) {
  const body = (
    <>
      <span style={{ display: "grid", gap: 2, minWidth: 0, flex: "1 1 auto" }}>
        <strong style={{ fontSize: 14, fontWeight: 600, overflowWrap: "anywhere" }}>{label}</strong>
        <span style={{ fontSize: 12, color: bhColors.textMuted, overflowWrap: "anywhere" }}>{path}</span>
        {hint ? <span style={{ fontSize: 12, color: bhColors.textMuted }}>{hint}</span> : null}
      </span>
      <IconChevronRight size={16} />
    </>
  );

  if (pending) {
    // Ҳеҷ `Link` — вагарна клик ба 404-и Next мебурд.
    return (
      <li>
        <span className="bhsa-nav-card" data-nav={href} data-pending="true" aria-disabled="true">
          {body}
        </span>
      </li>
    );
  }

  return (
    <li>
      <Link className="bhsa-nav-card" data-nav={href} data-pending="false" href={href}>
        {body}
      </Link>
    </li>
  );
}

function SectionCard({ item }: { item: SaasNavItem }) {
  const { hasPermission } = useAuth();
  const { t } = useLocale();

  // Гейт барои ҳар корт алоҳида — ниг. сарлавҳаи файл.
  if (!canSeeSaasNavItem(item, hasPermission)) return null;

  const pending = PENDING_ROUTES.includes(item.href);

  return (
    <NavRow
      href={item.href}
      label={t(item.labelKey)}
      path={item.href}
      hint={pending ? t("saas.billing.noInvoicesHint") : undefined}
      pending={pending}
    />
  );
}
