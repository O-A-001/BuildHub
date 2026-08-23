"use client";

// Қабати БЕРУНИИ BuildHub Field — навори поёнӣ, муҳофизати сессия, ҳолати
// офлайн ва хабари навсозии PWA.
//
// =============================================================================
// *** ЧАРО ИН ҚАБАТ АЗ `(protected)/layout.tsx` МЕРОС НАМЕГИРАД ***
// =============================================================================
//
// `app/(field)/` гурӯҳи роҳи ҶУДОСТ, яъне менюи ҳабдаҳбандаи dashboard,
// зангӯла, `configureRealtime` ва `SaasEntitlementProvider` ба `/field`
// НАМЕОЯНД. Ин қасдан аст ва се сабаби ҷудо дорад:
//
//   1. ДАРХОСТ. `SaasEntitlementProvider` снапшоти планро мекашад ва зангӯла
//      `unreadCount()` мефиристад. Барномаи майдонӣ ҳангоми оғоз ду дархости
//      иловагӣ намехоҳад — он аксаран дар шабакаи заиф кушода мешавад. Ин
//      фоидаи ВОҚЕӢ ва андозашавандаи ҷудоӣ мебошад.
//   2. МАЪНО. Гейти план ба экрани майдонӣ тааллуқ надорад: `/field` сарҳади
//      нав намесозад ва план дар ҳамон модуле мемонад, ки маълумотро медиҳад.
//   3. РАФТОР. Менюи ҳабдаҳбандаи dashboard дар экрани 360px истифоданашаванда
//      аст; ҷои онро навори поёнии панҷбанда мегирад.
//
// *** ЧИЗЕ, КИ ИН ҶУДОӢ ҲАЛ НАКАРД — ВАЗН ***
//
// Ин ҷо набояд даъвои нодуруст монад. Андозагирии `next build` пас аз ин мавҷ:
// саҳифаи `/field/*` = 611 kB First Load JS, саҳифаи dashboard = ≈615 kB.
// Яъне ҷудо кардани гурӯҳи роҳ ҳамагӣ ≈4 kB сарфа кард, на бештар.
//
// Сабаб дар қабати мо НЕСТ: `@buildhub/i18n` (≈3 MB коди сарчашма) ҳангоми
// ворид шудан ҲАМАИ луғатҳои ҳамаи доменҳоро дар `DICTS` ҷамъ мекунад, ва
// `@buildhub/api-client` тамоми сарҳадҳоро дар як синф мебарад. Ҳарду аз
// `providers.tsx`-и РЕШАГӢ меоянд (`LocaleProvider` + `AuthProvider`) ва ба ҳар
// саҳифаи ҳар барнома мерасанд — гурӯҳи роҳ ба он ҳеҷ таъсир надорад.
//
// Ҳалли ҳақиқӣ берун аз ин мавҷ аст ва пакетҳоеро талаб мекунад, ки ба ин мавҷ
// тааллуқ надоранд: луғати доменӣ бояд ба таври lazy бор шавад (`exports`-и
// зерроҳ дар `@buildhub/i18n`), ва `ApiClient` ба қисмҳо тақсим шавад. То он
// рӯз «shell-и сабук» ҳадаф аст, на ҳақиқати андозашуда.
//
// Вале `app/layout.tsx` + `providers.tsx` ҲАМЕША мерос мераванд, яъне
// `LocaleProvider` ва `AuthProvider` ҳастанд — ва ин ДУРУСТ аст: сессия ҳамон
// сессия аст ва корбар набояд барои `/field` аз нав ворид шавад.
//
// =============================================================================
// *** ЧАРО ДАР ОФЛАЙН БА САҲИФАИ ВУРУД НАМЕБАРЕМ ***
// =============================================================================
//
// Ин қоидаи марказии ҳамин файл аст. `AuthProvider` ҳангоми ҳар боркунӣ
// `refreshSession()`-и шабакавӣ мефиристад. Бе шабака он меафтад ва `me`
// `null` мемонад — АЙНАН ҳамон тавре, ки ҳангоми воқеан тамом шудани сессия.
// Код ин ду ҳолатро фарқ карда НАМЕТАВОНАД.
//
// Агар мо мисли `(protected)/layout.tsx` фавран ба саҳифаи вуруд мебурдем,
// коргари офлайн экрани вурудро медид, паролро дуруст менавишт, дархост боз
// меафтод — ва ӯ ба хулосаи «маро аз система бароварданд» меомад. Ӯ ба админ
// занг мезад, парол иваз мекард, вақти худ ва вақти дигаронро сарф мекард. Ва
// ҳамаи ин дар ҳолате, ки танҳо шабака набуд.
//
// Аз ин рӯ: ҳангоми набудани шабака гузариш УМУМАН намешавад ва экрани
// ростқавлонаи `FieldOfflineState` нишон дода мешавад. Ҳамин ки шабака
// баргашт, `useEffect` аз нав кор мекунад ва гузариши воқеӣ рух медиҳад.
//
// =============================================================================
// *** ЧАРО `navigator.onLine` ЯГОНА МАНБАИ ҲАҚИҚАТ НЕСТ ***
// =============================================================================
//
// Матни боло дуруст буд, вале ДАРВОЗА нодуруст: он танҳо `navigator.onLine`-ро
// мепурсид — маҳз ҳамон сигнале, ки `serviceWorker.ts` ошкоро мегӯяд «`true`-и
// он кафолат НЕСТ».
//
// Дар объекти сохтмонӣ ҳолати маъмултарин ин аст: телефон ба Wi-Fi васл аст,
// вале интернет нест — портали captive, роутери мурда, SIM-и тамомшуда.
// `navigator.onLine` `true` мемонад, ҳеҷ ҳодисаи `offline` намеояд, ва дарвоза
// корбарро мустақим ба `/field/login` мепартояд. Яъне маҳз он камбудӣ рух
// медод, ки тамоми ин сарлавҳа барои пешгирии он навишта шудааст — коргар
// паролро дуруст менавишт, дархост боз меафтод, ва ӯ ба админ занг мезад.
//
// Ҳақиқати воқеӣ дар реҷаи хатои `refreshSession()` мехобад: **хатои шабака
// ҳеҷ гоҳ 401 нест**. Ҳоло `AuthProvider` маҳз ҳаминро таснифи мекунад ва
// `sessionError`-ро медиҳад (`packages/auth/src/index.tsx`):
//
//   * `"network"` — ба сервер нарасидем. Сессия эҳтимол ЗИНДА аст, гузариш
//     МАНЪ, экрани ростқавлона нишон дода мешавад;
//   * `"expired"` — сервер ошкоро гуфт «токен қабул нашуд». Ин ҳолати ВОҚЕИИ
//     баромад аст ва он бетағйир ба саҳифаи вуруд мебарад.
//
// `navigator.onLine === false` ҳамоно эътимоднок мемонад ва истифода мешавад:
// `false`-и он кафолат ҲАСТ. Ду сигнал ҷамъ мешаванд, на иваз.

import { useEffect } from "react";
import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@buildhub/auth";
import {
  IconChecklist,
  IconClock,
  IconHome,
  IconMore,
  IconNotifications,
  type BhIconProps,
} from "@buildhub/ui";

import { useLocale } from "../../../locale";
import {
  isFieldNavItemActive,
  visibleFieldNavItems,
  type FieldNavItem,
} from "../navigation";
import { fieldRoutes, normalizePath } from "./constants";
import { FieldBanner, FieldLoadingState, FieldOfflineState } from "./primitives";
import { isOnlineNow, useFieldServiceWorker, useOnline } from "./serviceWorker";
import { useFieldSharedStyles } from "./styles";

/**
 * Роҳи интихоби ширкат.
 *
 * *** ҚАРЗИ ОШКОР ***
 * Ин суроға БЕРУН аз доираи PWA (`/field/`) аст: дар режими `standalone`
 * гузариш ба он барномаро тарк мекунад ва браузерро мекушояд. Барои вуруд ин
 * мушкил ҳал шуд (`/field/login`-и худӣ), вале барои интихоби ширкат нусхаи
 * майдонӣ ҳанӯз нест. Ҳолат нодир аст — он танҳо ба корбари дорои ЧАНД ширкат
 * ва танҳо ЯК бор дахл дорад — вале он ҳамоно қарз аст ва дар ҳисоботи мавҷ
 * сабт шудааст.
 */
const SELECT_COMPANY_ROUTE = "/select-company";

export interface FieldShellProps {
  children: ReactNode;
}

export function FieldShell({ children }: FieldShellProps) {
  const { me, loading, companyId, hasPermission, sessionError } = useAuth();
  const { t } = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const online = useOnline();
  const { updateReady, applyUpdate, dismissUpdate } = useFieldServiceWorker();

  // Hook-ҳо пеш аз ҳар `return`-и барвақт — тартиби устувори React.
  useFieldSharedStyles();

  // Саҳифаи вуруд дар ҳамин гурӯҳи роҳ мехобад, вале муҳофизат ба он ТААЛЛУҚ
  // НАДОРАД: вагарна қабат корбари бе сессияро аз саҳифаи вуруд ба ҳамон
  // саҳифаи вуруд мебурд — ҳалқаи беохир.
  const isLoginScreen = normalizePath(pathname) === fieldRoutes.login;

  /**
   * «Алоқа нест» — ҷамъи ДУ сигнали мустақил.
   *
   * `!online` — эътирофи худи браузер (`false`-и он кафолат аст).
   * `sessionError === "network"` — далели ВОҚЕӢ: дархости сессия ба сервер
   * нарасид. Маҳз ин узв ҳолати портали captive-ро мегирад, ки дар он сигнали
   * якум хомӯш мемонад.
   */
  const connectionDown = !online || sessionError === "network";

  useEffect(() => {
    if (loading || isLoginScreen) return;
    // Бе шабака ҳеҷ ҷо намебарем — сабаб дар сарлавҳаи файл.
    //
    // `isOnlineNow()` ошкоро ба ҷои қимати `online`-и render истифода мешавад.
    // Ин на эҳтиёткории зиёдатӣ, балки ислоҳи хатои ВОҚЕИСТ: ҳангоми hydration
    // React аввал снапшоти СЕРВЕРро мегирад (`true`, зеро дар сервер
    // `navigator` нест) ва эффектҳои ҳамон commit ҳамон қимати кӯҳнаро
    // мебинанд. Дар натиҷа дастгоҳи ОФЛАЙН як бор ба саҳифаи вуруд мерафт —
    // маҳз он чизе, ки тамоми ин тарҳ барои пешгирии он вуҷуд дорад. Қарори
    // гузариш бояд ҳақиқати ҲАМОН ЛАҲЗАро бипурсад.
    if (!isOnlineNow()) return;
    // Дархости сессия ба сервер НАРАСИД — ин ҳеҷ чиз дар бораи худи сессия
    // намегӯяд. Гузариш ба вуруд ин ҷо хулосаи БЕАСОС мебуд, ва маҳз он
    // хулоса коргарро ба «маро бароварданд» мебурд. `AuthProvider` худаш
    // кӯшиши такрорӣ мекунад (`online` / `visibilitychange`), ва вақте ҷавоби
    // ВОҚЕИИ сервер омад, ҳамин эффект аз нав кор мекунад.
    if (sessionError === "network") return;
    if (!me) router.replace(fieldRoutes.login);
    else if (!companyId) router.replace(SELECT_COMPANY_ROUTE);
  }, [loading, isLoginScreen, online, sessionError, me, companyId, router]);

  const banners = (
    <>
      {connectionDown ? <FieldOfflineState variant="banner" /> : null}
      {updateReady ? (
        <FieldBanner
          tone="info"
          testId="field-update-banner"
          title={t("field.shell.updateReady")}
          message={t("field.shell.updateHint")}
          action={
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button
                type="button"
                className="bhfl-btn bhfl-btn-primary bhfl-btn-inline"
                onClick={applyUpdate}
              >
                {t("field.shell.updateAction")}
              </button>
              <button type="button" className="bhfl-btn bhfl-btn-inline" onClick={dismissUpdate}>
                {t("field.shell.updateDismiss")}
              </button>
            </div>
          }
        />
      ) : null}
    </>
  );

  // --- саҳифаи вуруд: бе муҳофизат ва бе навори поёнӣ ------------------------
  //
  // Навор ин ҷо намоён НЕСТ: то вуруд ҳеҷ банди он кор намекунад ва панҷ ҳадафи
  // мурда корбарро танҳо ба иштибоҳ мебурданд.
  if (isLoginScreen) {
    return (
      <div className="bhfl-app">
        {banners}
        <main className="bhfl-main" aria-label={t("field.shell.mainContent")}>
          {children}
        </main>
      </div>
    );
  }

  // --- сессия ҳанӯз маълум нест ----------------------------------------------
  if (loading) {
    return (
      <div className="bhfl-app">
        {banners}
        <main className="bhfl-main" aria-label={t("field.shell.mainContent")}>
          <FieldLoadingState label={t("field.shell.checking")} />
        </main>
      </div>
    );
  }

  // --- офлайн ВА сессия дастрас нест -----------------------------------------
  //
  // Ин ҳолати САХТТАРИН аст ва маҳз ин ҷо матн ҳал мекунад. Гузариш намешавад;
  // корбар мефаҳмад, ки ӯ НАбаромадааст ва барнома танҳо шабака интизор аст.
  if (connectionDown && (!me || !companyId)) {
    return (
      <div className="bhfl-app">
        <main className="bhfl-main" aria-label={t("field.shell.mainContent")}>
          <FieldOfflineState variant="blocked" />
        </main>
      </div>
    );
  }

  // --- гузариш дар ҷараён аст ------------------------------------------------
  if (!me || !companyId) {
    return (
      <div className="bhfl-app">
        {banners}
        <main className="bhfl-main" aria-label={t("field.shell.mainContent")}>
          <FieldLoadingState label={t("field.shell.redirecting")} rows={1} />
        </main>
      </div>
    );
  }

  const items = visibleFieldNavItems(hasPermission);

  return (
    <div className="bhfl-app">
      {banners}

      <main id="bhfl-main" className="bhfl-main" aria-label={t("field.shell.mainContent")}>
        {children}
      </main>

      <nav className="bhfl-nav" aria-label={t("field.nav.label")}>
        {items.map((item) => (
          <FieldNavLink key={item.href} item={item} pathname={pathname} label={t(item.labelKey)} />
        ))}
      </nav>
    </div>
  );
}

interface FieldNavLinkProps {
  item: FieldNavItem;
  pathname: string;
  label: string;
}

/**
 * Икони банд аз рӯи суроға.
 *
 * Харита ИН ҶО аст, на дар реестри `navigation.ts`: реестр қарордоди роҳу
 * иҷозат аст ва тести навигатсия онро сатр ба сатр месанҷад; икон танҳо
 * намоиш аст. Суроғаи ношинос иконе намегирад — банд бе икон ҳамоно тамға
 * дорад ва кор мекунад.
 */
const NAV_ICONS: Readonly<Record<string, (props: BhIconProps) => JSX.Element>> = {
  [fieldRoutes.today]: IconHome,
  [fieldRoutes.tasks]: IconChecklist,
  [fieldRoutes.attendance]: IconClock,
  [fieldRoutes.notifications]: IconNotifications,
  [fieldRoutes.more]: IconMore,
};

/**
 * Як банди навори поёнӣ: нишонаи шаклӣ + икон + тамға.
 *
 * `aria-current="page"` ҳам маънои дастрасӣ ва ҳам ҳадафи услуб аст: варақаи
 * `bhfl-` маҳз аз рӯи ҳамин атрибут рангу нишонаро мегузорад. Синфи ҷудои
 * `is-active` нусхаи дуюми ҳамон ҳақиқат мешуд ва рӯзе аз он ҷудо мегашт.
 * Икон `aria-hidden` аст — номи банд аз тамға меояд (§28).
 */
function FieldNavLink({ item, pathname, label }: FieldNavLinkProps) {
  const active = isFieldNavItemActive(item, pathname);
  const Icon = NAV_ICONS[item.href];
  return (
    <Link
      href={item.href}
      className="bhfl-nav-item"
      aria-current={active ? "page" : undefined}
      data-testid={`field-nav-${item.href}`}
    >
      <span className="bhfl-nav-mark" aria-hidden="true" />
      {Icon === undefined ? null : <Icon size={22} strokeWidth={active ? 2 : 1.75} />}
      <span>{label}</span>
    </Link>
  );
}
