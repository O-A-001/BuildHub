"use client";

// Қабати ҲИМОЯШУДАИ портал: ҳар чизе, ки дар `app/(portal)/…` меистад, танҳо
// баъди сессияи фаъол дида мешавад.
//
// *** ГЕЙТ ДАР ЯК ҶО ***
// Санҷиш ин ҷо (дар layout) аст, на дар ҳар саҳифа: саҳифаи нави домен, ки
// фаромӯш карда шавад, худ ба худ ҳимоя мегирад. `loading` ҳолати СЕЮМ аст —
// «ҳанӯз намедонем»: бе он portal ҳангоми ҳар навсозии саҳифа як лаҳза ба
// `/login` мепарид, зеро access-token танҳо дар хотира аст ва барқарорсозӣ
// (refresh -> me) вақт мегирад.

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { type Locale } from "@buildhub/i18n";
import type { PortalBranding } from "@buildhub/types";
import {
  IconAudit,
  IconCalendar,
  IconChecklist,
  IconCompliance,
  IconDocuments,
  IconHome,
  IconInbox,
  IconInventory,
  IconLogout,
  IconNotifications,
  IconSite,
  IconUser,
  IconWallet,
} from "@buildhub/ui";
import { useCustomerAuth } from "../auth";
import { setUnreadCount, useUnreadCount } from "../components/unreadNotifications";
import { LocaleSwitcher } from "../LocaleSwitcher";
import { useLocale } from "../locale";

/**
 * Бахшҳои портал бо тартиби меню (қарордоди Phase 9).
 *
 * Роҳҳо БЕ префикси `/customer` навишта мешаванд: `basePath`-и
 * `next.config.js` онро худаш илова мекунад. Ҳамин ҷо ягона рӯйхат аст —
 * навигатсия ва тести он аз ҳамин мехонанд.
 *
 * Икон `aria-hidden` аст ва ТАНҲО ороиш: маъно аз тамғаи намоён меояд (§95).
 */
const NAV_ITEMS: readonly { href: string; labelKey: string; icon: typeof IconHome }[] = [
  { href: "/dashboard", labelKey: "customerPortal.nav.dashboard", icon: IconHome },
  // Роҳ `/properties` аст, вале матн «Квартираҳои ман» — истилоҳи backend
  // (`property`) ба экран намебарояд, ва баръакс, роҳ ба ном вобаста нест.
  { href: "/properties", labelKey: "customerPortal.nav.units", icon: IconInventory },
  { href: "/contracts", labelKey: "customerPortal.nav.contracts", icon: IconAudit },
  // Ҷадвали пардохт бахши ҶУДОГОНА аст, на зерсаҳифаи «Пардохтҳо»: харидор
  // «кай ва чанд бояд диҳам»-ро дар ҳамон ҷо мепурсад, ки таърихи пардохтро
  // намебинад — ва баръакс.
  { href: "/installments", labelKey: "customerPortal.nav.installments", icon: IconCalendar },
  { href: "/payments", labelKey: "customerPortal.nav.payments", icon: IconWallet },
  { href: "/progress", labelKey: "customerPortal.nav.progress", icon: IconSite },
  { href: "/documents", labelKey: "customerPortal.nav.documents", icon: IconDocuments },
  { href: "/requests", labelKey: "customerPortal.nav.requests", icon: IconInbox },
  // Банди ягонаи «Қабул» дар мавҷи 9.8 ба ДУ банд тақсим шуд: раванди
  // супоридан як бор рух медиҳад ва тамом мешавад, кафолат бошад солҳо давом
  // мекунад. Дар як экран ҷамъ кардани онҳо саволи «кафолати ман кай тамом
  // мешавад»-ро зери рӯйхати нуқсҳо пинҳон мекард.
  { href: "/handover", labelKey: "customerPortal.nav.handover", icon: IconChecklist },
  { href: "/warranty", labelKey: "customerPortal.nav.warranty", icon: IconCompliance },
  { href: "/profile", labelKey: "customerPortal.nav.profile", icon: IconUser },
];

// =============================================================================
// БРЕНДИНГ: ду посбон пеш аз он ки қимати сервер ба DOM равад
// =============================================================================
//
// Ҳарду майдон аз база меоянд ва база бо дасти ОДАМ (маъмури ширкат) пур
// мешавад. Backend ҳангоми НАВИШТАН ҳарду шаклро месанҷад
// (`validate_hex_color`, `_resolve_file`), вале мизоҷ набояд ба он такя кунад:
// сатре, ки ба атрибути `style` меафтад, метавонад қоидаи CSS-и бегона биёрад,
// ва `src`-и схемаи ношинос — роҳи навбатии `javascript:`. Ду функсияи софи
// поён ҳамон ҳимояи дуюманд ва тестҳо онҳоро мустақим санҷида метавонанд.

/** Танҳо `#RRGGBB` — ҳамон шакле, ки `validate_hex_color` иҷозат медиҳад. */
function safeColor(value: string | null | undefined): string | null {
  return typeof value === "string" && /^#[0-9a-fA-F]{6}$/.test(value) ? value : null;
}

// =============================================================================
// КОНТРАСТ: шакли дурусти ранг ҳанӯз ранги ХОНДАШАВАНДА нест
// =============================================================================
//
// *** НУҚСИ ВОҚЕӢ, КИ ИН БАХШ ОНРО МЕБАНДАД ***
// `safeColor` танҳо ШАКЛро месанҷад. Маъмури ширкат метавонад комилан қонунӣ
// `#FFFFFF` (ё ҳар ранги равшани дигар) гузорад — ҳам `validate_hex_color`-и
// backend, ҳам `safeColor` онро қабул мекунанд. То ин ислоҳ ҳамон қимат ба
// `--accent` мерафт, вале `--accent-fg` дар `globals.css` СОБИТИ `#ffffff` буд:
// тугмаи асосӣ ва нишони огоҳинома сафед-дар-сафед мешуданд ва харидор тугмаи
// «Пардохт»-ро умуман намедид. Ҳамин мушкил ба матни `color: var(--accent)` дар
// заминаи сафеди корт низ дахл дорад.
//
// Аз ин рӯ мизоҷ ду тағйирёбандаи ҳосилавӣ мегузорад ва ҳарду аз ҳисоби
// ДУРАХШОНӢ меоянд, на аз фарзия:
//   * `--accent-fg`  — матн/нишона ДАР БОЛОИ ранги ширкат;
//   * `--accent-text` — ранги ширкат ҳамчун МАТН/канор дар заминаи равшани саҳифа.

type Rgb = readonly [number, number, number];

/** Дурахшонии нисбӣ, WCAG 2.1 §1.4.3 — ягона ченаки объективии «равшанӣ». */
function luminance([red, green, blue]: Rgb): number {
  const channel = (value: number): number => {
    const c = value / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(red) + 0.7152 * channel(green) + 0.0722 * channel(blue);
}

/** Таносуби контрасти WCAG байни ду дурахшонӣ (1:1 то 21:1). */
function contrast(first: number, second: number): number {
  const high = Math.max(first, second);
  const low = Math.min(first, second);
  return (high + 0.05) / (low + 0.05);
}

function toRgb(hex: string): Rgb {
  return [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
  ];
}

function toHex([red, green, blue]: Rgb): string {
  return `#${[red, green, blue].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

/**
 * Сиёҳ ё сафед — кадоме, ки дар болои `color` беҳтар хонда мешавад.
 *
 * Интихоб на аз рӯи «ранг равшан ба назар мерасад», балки аз рӯи ҳисоби
 * контраст меравад: маҳз ҳамин фарқ ранги миёна (масалан `#F59E0B`)-ро дуруст
 * ҳал мекунад, ки чашми одам онро «на равшан, на торик» мешуморад.
 */
function foregroundFor(color: string): string {
  const lum = luminance(toRgb(color));
  return contrast(lum, 0) >= contrast(lum, 1) ? "#000000" : "#ffffff";
}

//: Заминаи САХТТАРИН, ки ранг ба он меафтад. `--surface` сафед аст ва `--bg`
//: (`#f6f6f4`) аз он камтар равшан, бинобар ин ҳисоб бо сафед ҳарду ҳолатро
//: мепӯшонад.
const SURFACE_LUMINANCE = 1;

//: Ҳадди WCAG AA барои матни оддӣ. Матни accent дар портал андозаи оддӣ дорад
//: (истинод дар корт, банди фаъоли навигатсия), бинобар ин 3:1-и матни КАЛОН
//: кофӣ нест.
const MIN_TEXT_CONTRAST = 4.5;

/**
 * Ҳамон ранг, вале то ҳадди хондашавандагӣ ТОРИК карда шудааст.
 *
 * Торик кардан ҳамоҳангии зарбӣ аст, на иваз кардани ранг: тобиш нигоҳ дошта
 * мешавад ва харидор ҳамоно ранги ширкати худро мебинад — танҳо чунон торик,
 * ки матнро хонда тавонад. Агар ранг аллакай кофӣ бошад, сатри АСЛӢ бе тағйир
 * бармегардад (аз ҷумла бо ҳамон ҳарфи регистр).
 */
function readableTextColor(color: string): string {
  let current = toRgb(color);
  // 0.85^24 ≈ 0.02 — ҳалқа барои ҳар ранги воридотӣ ҳатман хотима меёбад ва
  // ҳеҷ гоҳ беохир намешавад.
  let steps = 0;
  while (steps < 24 && contrast(luminance(current), SURFACE_LUMINANCE) < MIN_TEXT_CONTRAST) {
    current = [
      Math.round(current[0] * 0.85),
      Math.round(current[1] * 0.85),
      Math.round(current[2] * 0.85),
    ];
    steps += 1;
  }
  return steps === 0 ? color : toHex(current);
}

/**
 * Танҳо `https:`/`http:` ё роҳи origin-нисбӣ (`/…`).
 *
 * `data:`/`blob:`/`javascript:` рад мешаванд: ҳатто агар `<img src>` онҳоро
 * иҷро накунад, қабули схемаи номаълум ба ин ҷо роҳи ғайричашмдошт мекушояд.
 */
function safeImageUrl(value: string | null | undefined): string | null {
  if (typeof value !== "string" || value === "") return null;
  if (value.startsWith("/") && !value.startsWith("//")) return value;
  return /^https?:\/\//i.test(value) ? value : null;
}

export default function PortalLayout({ children }: { children: React.ReactNode }) {
  const { me, loading, logout, client, refreshMe } = useCustomerAuth();
  const { locale, setLocale, t } = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const unread = useUnreadCount();
  const [branding, setBranding] = useState<PortalBranding | null>(null);
  //: Логотипи ширкат бор нашуд — ниг. шарҳи `onError` дар `header`.
  const [logoBroken, setLogoBroken] = useState(false);
  //: Интихоби забон ба сервер фиристода шуда истодааст.
  const [languageSaving, setLanguageSaving] = useState(false);
  //: Навишти забон ноком шуд — ниг. `role="alert"`-и зери интихобкунак.
  const [languageFailed, setLanguageFailed] = useState(false);
  //: Навигатсияи поён — барои ғелонидани банди фаъол ба мадди назар.
  const navRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!loading && me === null) router.replace("/login");
  }, [loading, me, router]);

  // Навигатсия 11 банд дорад ва уфуқӣ ғелонда мешавад: банди фаъоли бахши
  // охирин («Кафолат», «Профил») дар аввал аз экран берун мемонд ва харидор
  // намедид, ки дар куҷост. Ин танҳо НАМОИШ аст — ҳеҷ маълумот, ҳеҷ дархост.
  // `scrollLeft` ҳамчун хосият гузошта мешавад (на `scrollIntoView`), то
  // саҳифа худаш ҳеҷ гоҳ амудӣ наҷунбад.
  useEffect(() => {
    const nav = navRef.current;
    if (nav === null) return;
    const active = nav.querySelector<HTMLElement>('a[aria-current="page"]');
    if (active === null) return;
    nav.scrollLeft = Math.max(0, active.offsetLeft - (nav.clientWidth - active.offsetWidth) / 2);
  }, [pathname, loading, me]);

  // ===========================================================================
  // *** ЗАБОН: САРЧАШМАИ ҲАҚИҚАТ ПРОФИЛИ СЕРВЕР АСТ, НА `localStorage` ***
  // ===========================================================================
  //
  // *** НУҚСИ ВОҚЕӢ, КИ ИН ДУ БЛОК ОНРО МЕБАНДАНД ***
  //
  // Интихобкунаки забони ҳамин сарлавҳа то ин мавҷ ТАНҲО `setLocale`-ро даъват
  // мекард ва он танҳо ба `localStorage["bh.locale"]` менавишт. Дар натиҷа:
  //
  //     харидор дар сарлавҳа «Русӣ»-ро интихоб мекунад
  //     -> матни экран русӣ мешавад
  //     -> `CustomerProfile.preferred_language` ҳамоно `tg` мемонад
  //     -> `GET /portal/progress/` матни ТОҶИКӢ бармегардонад
  //        (`views_portal_progress._row` -> `profile.preferred_language`)
  //
  // Яъне пас аз навсозии саҳифа интерфейс русӣ ва маълумоти сервер тоҷикӣ
  // мешуд — ду забон дар ЯК экран. Ва ваъдаи ошкори худи мо
  // (`customerPortal.profile.languageHint` — «Забон дар ҳамаи дастгоҳҳои шумо
  // нигоҳ дошта мешавад») аз сарлавҳа ДУРӮҒ мебаромад: дар телефони дуюм
  // ҳамон харидор боз тоҷикиро мегирифт.
  //
  // Форма дар `/profile` ин корро аллакай ДУРУСТ мекард
  // (`ProfileSettings.onSubmit` -> `PATCH /portal/me/`). Яъне портал ДУ роҳи
  // ивази забон дошт ва танҳо якеаш ҳақиқӣ буд.
  //
  // *** ҚАРОР: ЯК САРЧАШМА ***
  // 1. Профил ба забони интерфейс ҲОКИМ аст (эффекти зерин) — сессия ҳар бор,
  //    ки барқарор мешавад, `localStorage`-ро бо қимати сервер ҳамоҳанг
  //    мекунад. `localStorage` намемонад, вале вазифаи он акнун танҳо
  //    ПЕШГИРИИ ҷаҳиши забон то расидани `GET /portal/me/` аст.
  // 2. Интихобкунак АВВАЛ ба сервер менависад ва танҳо баъди тасдиқ забони
  //    экранро иваз мекунад (ҳамон тартиби `ProfileSettings`). Агар дархост
  //    ноком шавад, ҳеҷ чиз тағйир намеёбад ва харидор инро мебинад — вагарна
  //    ҳамон ҷудошавии боло бесадо бармегашт.
  useEffect(() => {
    if (me === null) return;
    setLocale(me.preferred_language as Locale);
  }, [me, setLocale]);

  const changeLanguage = async (next: Locale): Promise<void> => {
    if (next === locale) return;
    setLanguageFailed(false);
    setLanguageSaving(true);
    try {
      await client.customerPortal.me.patch({ preferred_language: next });
      setLocale(next);
      // Профили нав ҳамон қиматро тасдиқ мекунад — эффекти боло баъд аз он
      // бетағйир мемонад ва ҳалқа ба вуҷуд намеояд.
      await refreshMe();
    } catch {
      setLanguageFailed(true);
    } finally {
      setLanguageSaving(false);
    }
  };

  // *** БРЕНДИНГИ ШИРКАТ: ЯК БОР, БЕ ГЕЙТ ***
  // Кабинет то ин мавҷ номи СОБИТи «Кабинети харидор»-ро нишон медод — яъне
  // харидори ҳар ширкат айнан як сарлавҳаро мебинад ва аз он намефаҳмад, ки
  // кабинети КИ кушода аст. Ҳол он ки сайти оммавии ҳамон ширкат (Phase 4)
  // логотип ва рангро аллакай дорад.
  //
  // Дархост ГЕЙТ НЕСТ: `client.customerPortal.branding.get()` ҳеҷ гоҳ
  // намепартояд ва дар нокомӣ `null` медиҳад. Он гоҳ сарлавҳа ҳамон номи
  // ҷории i18n мемонад — фароварди ОРОМОНА, на экрани холӣ.
  useEffect(() => {
    if (loading || me === null) return;
    let cancelled = false;
    void client.customerPortal.branding.get().then((value) => {
      if (!cancelled) setBranding(value);
    });
    return () => {
      cancelled = true;
    };
  }, [client, loading, me]);

  // *** ШУМОРАИ ОГОҲИНОМА: ЯК БОР, БЕ POLLING ***
  // Кабинет аз телефон кушода мешавад ва пурсиши даврӣ трафику батареяро
  // бемаъно масраф мекунад. Рақам ин ҷо ЯК бор — пас аз барқарор шудани
  // сессия — гирифта мешавад; баъд аз амали худи корбар саҳифаи
  // `/notifications` онро мустақим нав мекунад (`setUnreadCount`).
  useEffect(() => {
    if (loading || me === null) return;
    let cancelled = false;
    const read = async (): Promise<void> => {
      try {
        const { count } = await client.customerPortal.notifications.unreadCount();
        if (!cancelled) setUnreadCount(count);
      } catch {
        // Нишон умуман пайдо намешавад — ин хатои НОФАЪОЛ аст ва кабинетро
        // намебандад.
        if (!cancelled) setUnreadCount(null);
      }
    };
    void read();
    return () => {
      cancelled = true;
    };
  }, [client, loading, me]);

  if (loading) {
    return (
      <div className="center">
        <p className="muted">{t("customerPortal.auth.session.restoring")}</p>
      </div>
    );
  }

  // Redirect дар `useEffect` рух медиҳад; то он вақт ҳеҷ маълумоти ҳимояшуда
  // намоён намешавад.
  if (me === null) {
    return (
      <div className="center">
        <p className="muted">{t("customerPortal.auth.session.expired")}</p>
      </div>
    );
  }

  // *** ФАРОВАРДИ ОРОМОНА ***
  // Ном ё аз сервер меояд, ё ҳамон номи i18n-и пештара мемонад. Матни холии
  // сервер («   ») ба номи ҷорӣ мефарояд — сарлавҳаи БЕНОМ аз номи умумӣ
  // бадтар аст.
  const brandName =
    (branding?.company_name ?? "").trim() || t("customerPortal.common.appName");
  const logoUrl = safeImageUrl(branding?.logo_url);
  const accent = safeColor(branding?.primary_color);

  return (
    <div
      className="shell"
      // Ранги ширкат тағйирёбандаҳои МАВҶУДАИ палитраро иваз мекунад — ҳеҷ
      // синфи нав ва ҳеҷ палитраи дуюм. Style-и inline аст, на CSS:
      // `globals.css` палитраи СОБИТ дорад ва қимати tenant-ро танҳо дар вақти
      // иҷро гирифтан мумкин аст.
      //
      // Ҳар се якҷоя мераванд: гузоштани `--accent` бе ду ҳосилаи он маҳз ҳамон
      // нуқси сафед-дар-сафед мебуд, ки ин ҳисоб онро мебандад.
      style={
        accent === null
          ? undefined
          : ({
              "--accent": accent,
              "--accent-fg": foregroundFor(accent),
              "--accent-text": readableTextColor(accent),
            } as React.CSSProperties)
      }
    >
      <header className="topbar">
        <span className="brand">
          {logoUrl === null || logoBroken ? null : (
            // `alt=""` ҚАСДАН: логотип ин ҷо ТАКРОРИ номест, ки дарҳол дар
            // ҳамон сатр меистад. Матни `alt`-и такрорӣ ба screen-reader ду
            // маротиба ҳамон номро мехонд (§95).
            //
            // `next/image` низ ҚАСДАН нест — ҳамон қарори саҳифаи нақшаи
            // ошёна: сарчашма URL-и ИМЗОШУДАИ S3-и tenant аст ва домени он
            // дар `next.config.js` пешакӣ маълум нест.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={logoUrl}
              alt=""
              data-testid="portal-brand-logo"
              // *** ЧАРО ХАТОИ БОРКУНӢ ЛОГОТИПРО ПИНҲОН МЕКУНАД ***
              //
              // `logo_url` URL-и ИМЗОШУДАИ S3 аст ва мӯҳлат дорад. Пас аз он
              // браузер дар ҷои логотип иконкаи шикастаро мегузорад — дар
              // САРЛАВҲАИ ҳар саҳифаи кабинет. Бартараф кардани он бехатар
              // аст: номи ширкат (`brandName`) ҳамеша дар ҳамон сатр мемонад
              // ва `alt=""` аллакай мегӯяд, ки сурат маълумоти нав намедиҳад.
              onError={() => setLogoBroken(true)}
            />
          )}
          {brandName}
        </span>
        <div className="tools">
          {/*
            Нишони огоҳинома. Рақам ҳамеша бо МАТН ҳамроҳ меравад
            (`aria-label`), вагарна барои screen-reader он танҳо як адади
            бемаъно мебуд (§95).
          */}
          <Link
            className="bell"
            href="/notifications"
            aria-label={
              unread === null || unread === 0
                ? t("customerPortal.notifications.nav")
                : `${t("customerPortal.notifications.nav")}: ${t(
                    "customerPortal.notifications.unread"
                  )} ${unread}`
            }
          >
            <IconNotifications size={22} />
            <span className="bell-label">{t("customerPortal.notifications.nav")}</span>
            {unread !== null && unread > 0 ? <span className="pill">{unread}</span> : null}
          </Link>
          {/*
            Ҳамон интихобкунанда, ки акнун дар экрани ВУРУД низ меистад
            (`app/LocaleSwitcher.tsx`). Фарқ танҳо дар як чиз: ин ҷо сессия
            ҳаст, бинобар ин интихоб ба ПРОФИЛ низ навишта мешавад.
            `disabled` ҳангоми навишт: ду дархости паиҳам метавонистанд бо
            тартиби дилхоҳ баргарданд ва профилро бо интихоби КӮҲНА банданд.
          */}
          <LocaleSwitcher
            disabled={languageSaving}
            describedBy={languageFailed ? "portal-locale-error" : undefined}
            onChange={(next) => {
              void changeLanguage(next);
            }}
          />
          {/*
            Нокомии навишт бесадо намемонад. Худи интихобкунак ба `locale`
            баста аст, бинобар ин он худ ба худ ба забони пештара бармегардад —
            вале БЕ ин ҷумла харидор танҳо мебинад, ки интихобаш «нагирифт», ва
            сабабашро намедонад (§28).
          */}
          {languageFailed ? (
            <span id="portal-locale-error" className="error" role="alert">
              {t("customerPortal.common.language.saveFailed")}
            </span>
          ) : null}
          <button type="button" onClick={() => void logout()}>
            <IconLogout size={18} />
            {t("customerPortal.auth.logout.action")}
          </button>
        </div>
      </header>

      <main className="content">{children}</main>

      <nav ref={navRef} className="bottom-nav" aria-label={t("customerPortal.nav.label")}>
        {NAV_ITEMS.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            aria-current={pathname === item.href ? "page" : undefined}
          >
            <item.icon size={22} />
            <span>{t(item.labelKey)}</span>
          </Link>
        ))}
      </nav>
    </div>
  );
}
