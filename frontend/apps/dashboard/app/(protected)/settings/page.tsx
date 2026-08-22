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
import { useAuth } from "@buildhub/auth";
import { useLocale } from "../../locale";
import {
  SAAS_NAV_GROUPS,
  canSeeSaasNavItem,
  hasAnySaasPermission,
  visibleSaasNavItems,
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
    <div className="stack" style={{ gap: 16 }}>
      <SaasPageHeader
        title={t("saas.company.settingsTitle")}
        subtitle={t("saas.company.settingsSubtitle")}
      />

      {SAAS_NAV_GROUPS.map((group) => {
        const items = visible.filter((item) => item.group === group.group);
        if (items.length === 0) return null;
        return (
          <section key={group.group} className="stack" style={{ gap: 8 }}>
            <h2 style={{ margin: 0, fontSize: 15 }}>{t(group.labelKey)}</h2>
            <div className="row" style={{ gap: 12, flexWrap: "wrap", alignItems: "stretch" }}>
              {items.map((item) => (
                <SectionCard key={item.href} item={item} />
              ))}
            </div>
          </section>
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
        <section className="stack" style={{ gap: 8 }}>
          <h2 style={{ margin: 0, fontSize: 15 }}>{t("notifications.common.moduleName")}</h2>
          <div className="row" style={{ gap: 12, flexWrap: "wrap", alignItems: "stretch" }}>
            <Link
              data-nav={notificationRoutes.settings}
              href={notificationRoutes.settings}
              style={{
                display: "block",
                minWidth: 220,
                flex: "1 1 220px",
                border: "1px solid #e5e7eb",
                borderRadius: 10,
                padding: 12,
              }}
            >
              <span className="stack" style={{ gap: 4 }}>
                <strong>{t("notifications.nav.settings")}</strong>
                <span className="muted" style={{ fontSize: 12 }}>
                  {notificationRoutes.settings}
                </span>
              </span>
            </Link>
          </div>
        </section>
      ) : null}

      {canSeeHandoverPolicy ? (
        <section className="stack" style={{ gap: 8 }}>
          <h2 style={{ margin: 0, fontSize: 15 }}>{ct("customers.common.moduleName")}</h2>
          <div className="row" style={{ gap: 12, flexWrap: "wrap", alignItems: "stretch" }}>
            <Link
              data-nav={customersRoutes.handoverPolicy}
              href={customersRoutes.handoverPolicy}
              style={{
                display: "block",
                minWidth: 220,
                flex: "1 1 220px",
                border: "1px solid #e5e7eb",
                borderRadius: 10,
                padding: 12,
              }}
            >
              <span className="stack" style={{ gap: 4 }}>
                <strong>{ct("customers.handoverPolicy.title")}</strong>
                <span className="muted" style={{ fontSize: 12 }}>
                  {customersRoutes.handoverPolicy}
                </span>
              </span>
            </Link>
          </div>
        </section>
      ) : null}

      {canSeeWebsite ? (
        <section className="stack" style={{ gap: 8 }}>
          <h2 style={{ margin: 0, fontSize: 15 }}>{t("websiteSettings.title")}</h2>
          <div className="row" style={{ gap: 12, flexWrap: "wrap", alignItems: "stretch" }}>
            {WEBSITE_LINKS.map((link) => (
              <Link
                key={link.href}
                data-nav={link.href}
                href={link.href}
                style={{
                  display: "block",
                  minWidth: 220,
                  flex: "1 1 220px",
                  border: "1px solid #e5e7eb",
                  borderRadius: 10,
                  padding: 12,
                }}
              >
                <span className="stack" style={{ gap: 4 }}>
                  <strong>{t(link.labelKey)}</strong>
                  <span className="muted" style={{ fontSize: 12 }}>
                    {link.href}
                  </span>
                </span>
              </Link>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}

function SectionCard({ item }: { item: SaasNavItem }) {
  const { hasPermission } = useAuth();
  const { t } = useLocale();

  // Гейт барои ҳар корт алоҳида — ниг. сарлавҳаи файл.
  if (!canSeeSaasNavItem(item, hasPermission)) return null;

  const label = t(item.labelKey);
  const pending = PENDING_ROUTES.includes(item.href);

  const body = (
    <span className="stack" style={{ gap: 4 }}>
      <strong>{label}</strong>
      <span className="muted" style={{ fontSize: 12 }}>
        {item.href}
      </span>
      {pending ? (
        <span className="muted" style={{ fontSize: 12 }}>
          {t("saas.billing.noInvoicesHint")}
        </span>
      ) : null}
    </span>
  );

  const style = {
    display: "block",
    minWidth: 220,
    flex: "1 1 220px",
    border: "1px solid #e5e7eb",
    borderRadius: 10,
    padding: 12,
  } as const;

  if (pending) {
    // Ҳеҷ `Link` — вагарна клик ба 404-и Next мебурд.
    return (
      <span data-nav={item.href} data-pending="true" aria-disabled="true" style={{ ...style, opacity: 0.6 }}>
        {body}
      </span>
    );
  }

  return (
    <Link data-nav={item.href} data-pending="false" href={item.href} style={style}>
      {body}
    </Link>
  );
}
