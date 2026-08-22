// Реестри ЯГОНАИ навигатсияи BUILDHUB FIELD (Phase 15).
//
// ЧАРО РЕЕСТР, НА РӮЙХАТИ ДАРУНИ LAYOUT. Ҳамон рӯйхат ба чор саволи гуногун
// ҷавоб медиҳад: «кадом бандҳо дар навори поёнӣ бошанд?», «оё корбар умуман ба
// ин барнома дастрасӣ дорад?», «сарлавҳаи ин экран чист?» ва «роҳи бозгашт чӣ
// гуна аст?». Агар ҳар яке нусхаи худро дошта бошад, зуд ё дер онҳо аз ҳам
// ҷудо мешаванд.
//
// ЯГОН МАТН ИН ҶО НЕСТ. Танҳо `labelKey` — калиди `@buildhub/i18n`
// (`field.nav.*`). Матни сахткодшуда дар ин файл МАМНӮЪ аст.
//
// *** ЯК ДАРВОЗА, НА ДУ ***
// Банд ТАНҲО иҷозат талаб мекунад:
//
//     visible: showFieldNav(hasPermission, hasFeature)
//
// Аргументи дуюм (`hasFeature`) қабул мешавад, вале НАДИДА гирифта мешавад —
// имзои ягона бо `showDocumentsNav`/`showNotificationsBell` нигоҳ дошта
// мешавад, то ҳар ҷои даъват ҳамаи бандҳоро якхела эълон кунад. Сабаби рад
// кардани гейти план дар `shared/constants.ts` ҳуҷҷат шудааст: `/field`
// сарҳади нав намесозад ва план дар ҳамон модуле мемонад, ки маълумотро
// медиҳад.

import { FIELD_PERMISSIONS, fieldRoutes, normalizePath } from "./shared/constants";

export { normalizePath };

export interface FieldNavItem {
  /** Роҳи мутлақи экран. */
  href: string;
  /** Калиди i18n; матн ҳеҷ гоҳ ин ҷо нест. */
  labelKey: string;
  /**
   * Коди иҷозат, ё `undefined` барои банди ШАХСӢ.
   *
   * *** ЧАРО ДУ БАНД ИҶОЗАТ НАДОРАНД ***
   * «Имрӯз» ва «Бештар» маълумоти ШИРКАТро намекушоянд. «Имрӯз» ҷамъбасти он
   * чизест, ки корбар аллакай дида метавонад (ҳар бахши он гейти худро дорад),
   * ва «Бештар» экрани худи корбар аст: забон, ҳисоб, баромадан. Бастани онҳо
   * ба коде, ки ҳеҷ кас талаб намекунад, ҳолати НОМУМКИНро месохт — корбари
   * воридшуда бо навори холии поёнӣ, бе ҳеҷ роҳи баромадан.
   */
  permission?: string;
}

/**
 * Экрани асосии барнома.
 *
 * Ин `/field` НЕСТ, балки `/field/today`. `/field` танҳо даромадгоҳи каноникӣ
 * аст ва ба ҳамин ҷо мебарад; сабаб дар `shared/constants.ts` ҳуҷҷат шудааст
 * (`/field` ба доираи `/field/`-и PWA дохил намешавад).
 */
export const FIELD_HOME: string = fieldRoutes.today;

/**
 * Ҳамаи бандҳои навори поёнӣ бо тартиби намоиш.
 *
 * *** ЧАРО МАҲЗ ПАНҶ ***
 * Навори поёнӣ дар 360px тақсим мешавад: панҷ банд ба ҳар кадом ~72px медиҳад
 * ва ин ҳанӯз аз ҳадди ламси 48px болотар аст. Банди шашум ин ҳисобро вайрон
 * мекард ва ё номҳо бурида мешуданд, ё ҳадафҳо ба ҳам мечаспиданд. Ин ҳадди
 * ВОҚЕИИ экран аст — банди нав бояд ба «Бештар» дарояд, на ба навор.
 *
 * Тартиб маънои корӣ дорад: «Имрӯз» аввал аст, зеро коргар субҳ маҳз онро
 * мекушояд; «Бештар» охирин, зеро ба он кам мераванд.
 */
export const FIELD_NAV_ITEMS: readonly FieldNavItem[] = [
  { href: fieldRoutes.today, labelKey: "field.nav.today" },
  {
    href: fieldRoutes.tasks,
    labelKey: "field.nav.tasks",
    permission: FIELD_PERMISSIONS.tasks,
  },
  {
    href: fieldRoutes.attendance,
    labelKey: "field.nav.attendance",
    permission: FIELD_PERMISSIONS.attendance,
  },
  {
    href: fieldRoutes.notifications,
    labelKey: "field.nav.notifications",
    permission: FIELD_PERMISSIONS.notifications,
  },
  { href: fieldRoutes.more, labelKey: "field.nav.more" },
];

/**
 * Экранҳое, ки дар навори поёнӣ ҶОЙ НАДОРАНД — рӯйхати экрани «Бештар».
 *
 * =============================================================================
 * *** ЧАРО ИН РӮЙХАТ ВУҶУД ДОРАД — КАМБУДИИ ВОҚЕИИ ЁФТАШУДА ***
 * =============================================================================
 *
 * Шарҳи `FIELD_NAV_ITEMS` дар боло ошкоро мегӯяд: «банди нав бояд ба "Бештар"
 * дарояд, на ба навор». Вале дар «Бештар» ҳеҷ гоҳ рӯйхати экранҳо сохта нашуд.
 * Натиҷа дар санҷиши ЗИНДА чен карда шуд: `/field/daily-report`,
 * `/field/progress` ва `/field/documents` дар ТАМОМИ барнома ягон истиноди
 * даромад НАДОШТАНД — на дар навори поёнӣ, на дар «Имрӯз», на дар «Бештар».
 * Онҳо танҳо ба касе кушода мешуданд, ки суроғаро аз ёд дастӣ менавишт. Се
 * экрани корӣ аз сездаҳ барои коргар вуҷуд надоштанд.
 *
 * Реестри бахшҳои «Имрӯз» ин холигоҳро пӯшонда наметавонад ва ин қасдан аст:
 * он бахшҳоеро мекашад, ки backend дар `/field/today/` МЕДИҲАД (`sections`), ва
 * экрани дохилкунӣ (ҳисоботи рӯзона, пешрафт, ҳуҷҷатҳо) дар он ҷамъбаст ҷой
 * надорад — он ҷо танҳо кори имрӯзаи ҲИСОБШАВАНДА нишон дода мешавад.
 *
 * *** ЧАРО `labelKey` САРЛАВҲАИ ЭКРАН АСТ, НА КАЛИДИ `field.nav.*` ***
 * Калиди `field.nav.*` танҳо барои панҷ банди навор вуҷуд дорад (номи КӮТОҲ, то
 * дар 72px ғунҷад). Барои ин рӯйхат ҷой маҳдуд нест ва номи ПУРРАИ экран
 * дурусттар аст — маҳз ҳамон матне, ки корбар пас аз гузариш дар сарлавҳа
 * мебинад. Ин ҳамзамон луғати нав ТАЛАБ НАМЕКУНАД: ҳар калид аллакай дар
 * `@buildhub/i18n` ҳаст ва дар ҳар се забон санҷида шудааст.
 *
 * *** ИҶОЗАТҲО АЙНАН ҲАМОНИ ГЕЙТИ САҲИФА ***
 * Ҳар код бо `FieldGuard`-и ҳамон саҳифа мувофиқ аст. Банди намоён, ки баъди
 * ламс экрани «дастрасӣ нест» медиҳад, аз набудани банд бадтар аст.
 */
export const FIELD_MORE_ITEMS: readonly FieldNavItem[] = [
  {
    href: "/field/daily-report",
    labelKey: "field.dailyReport.title",
    permission: FIELD_PERMISSIONS.tasks,
  },
  {
    href: "/field/progress",
    labelKey: "field.progress.title",
    permission: FIELD_PERMISSIONS.tasks,
  },
  {
    href: "/field/inspections",
    labelKey: "field.inspection.title",
    permission: FIELD_PERMISSIONS.tasks,
  },
  {
    href: "/field/defects",
    labelKey: "field.defect.title",
    permission: FIELD_PERMISSIONS.tasks,
  },
  {
    href: "/field/documents",
    labelKey: "field.documents.title",
    permission: FIELD_PERMISSIONS.tasks,
  },
  {
    href: "/field/materials",
    labelKey: "field.materials.title",
    permission: FIELD_PERMISSIONS.warehouse,
  },
  {
    href: "/field/equipment",
    labelKey: "field.equipment.title",
    permission: FIELD_PERMISSIONS.warehouse,
  },
];

/** Функсияи санҷиши иҷозат (`useAuth().hasPermission`). */
export type FieldPermissionCheck = (code: string) => boolean;

/** Функсияи санҷиши план (`useEntitlements().hasFeature`) — қабул, вале НАДИДА. */
export type FieldFeatureCheck = (code: string) => boolean;

/** Ҳамаи кодҳое, ки ҳадди аққал як экрани КОРиро мекушоянд. */
export const FIELD_NAV_PERMISSIONS: readonly string[] = [
  ...new Set(
    FIELD_NAV_ITEMS.map((item) => item.permission).filter(
      (code): code is string => code !== undefined
    )
  ),
];

/**
 * Оё корбар ҳадди аққал як иҷозати кориро дорад?
 *
 * Бандҳои ШАХСӢ («Имрӯз», «Бештар») ин ҷо ҳисоб НАМЕШАВАНД — вагарна ҷавоб
 * ҳамеша `true` мебуд ва савол маъно намедошт. Функсия ба саволи «оё ба ин
 * одам барномаи майдонӣ умуман чизе нишон дода метавонад?» ҷавоб медиҳад.
 */
export function hasAnyFieldPermission(hasPermission: FieldPermissionCheck): boolean {
  return FIELD_NAV_PERMISSIONS.some((code) => hasPermission(code));
}

/** Оё корбар ин бандро дида метавонад? Банди бе иҷозат ҳамеша намоён аст. */
export function canSeeFieldNavItem(
  item: FieldNavItem,
  hasPermission: FieldPermissionCheck
): boolean {
  if (item.permission === undefined) return true;
  return hasPermission(item.permission);
}

/** Бандҳои НАМОЁН бо нигоҳ доштани тартиби реестр. */
export function visibleFieldNavItems(
  hasPermission: FieldPermissionCheck
): readonly FieldNavItem[] {
  return FIELD_NAV_ITEMS.filter((item) => canSeeFieldNavItem(item, hasPermission));
}

/**
 * Экранҳои НАМОЁНи рӯйхати «Бештар».
 *
 * Ҳамон қоидаи гейт: банде, ки корбар кушода наметавонад, умуман кашида
 * намешавад — ламс ба экрани «дастрасӣ нест» бадтарин ҷавоб дар телефон аст.
 */
export function visibleFieldMoreItems(
  hasPermission: FieldPermissionCheck
): readonly FieldNavItem[] {
  return FIELD_MORE_ITEMS.filter((item) => canSeeFieldNavItem(item, hasPermission));
}

/**
 * Оё банди «BuildHub Field» дар менюи АСОСИИ dashboard намоён аст?
 *
 * *** ИН ФУНКСИЯ ҲОЗИР ҲЕҶ ҶО ДАЪВАТ НАМЕШАВАД ***
 * Банди `/field` дар ин мавҷ ба `(protected)/layout.tsx` илова НАШУД: он файл
 * ба ин мавҷ тааллуқ надорад ва ду агент дар як файл бархӯрд мекарданд.
 * Функсия аллакай ин ҷост, то он тағйир як САТР бошад ва касе рӯйхати нави
 * иҷозатро дар layout аз нав насозад.
 *
 * Аргументи дуюм қабул мешавад ва НАДИДА гирифта мешавад — имзои ягона бо
 * `showDocumentsNav`. Хонанда бояд фавран бубинад, ки дарвозаи план ин ҷо
 * ҚАСДАН нест, на ин ки касе онро фаромӯш кардааст.
 */
export function showFieldNav(
  hasPermission: FieldPermissionCheck,
  _hasFeature?: FieldFeatureCheck
): boolean {
  return hasAnyFieldPermission(hasPermission);
}

/** Як зинаи роҳи бозгашт. */
export interface FieldNavTrailItem {
  key: string;
  labelKey: string;
  /** `null` = зинаи бе гузариш (экрани ҶОРӢ). */
  href: string | null;
}

/**
 * Роҳи бозгашт барои роҳи ҷорӣ.
 *
 * Ҳамеша аз «Имрӯз» оғоз мешавад: он экрани асосии барнома аст ва бозгашт ба
 * он аз ҳар умқ маънодор мемонад. Барои худи «Имрӯз» роҳ ЯК зина дорад ва он
 * зина `href: null` мегирад — экрани ҷорӣ ба худаш истинод намедиҳад.
 *
 * `/field`-и каноникӣ ҳамчун «Имрӯз» ҳисоб мешавад: он ҳамон экранро мекушояд
 * ва ду зинаи гуногун барои як мазмун корбарро ба иштибоҳ мебурд.
 */
export function fieldNavTrail(pathname: string): readonly FieldNavTrailItem[] {
  const path = normalizePath(pathname);

  if (path === FIELD_HOME || path === fieldRoutes.root) {
    return [{ key: FIELD_HOME, labelKey: "field.nav.today", href: null }];
  }

  const trail: FieldNavTrailItem[] = [
    { key: FIELD_HOME, labelKey: "field.nav.today", href: FIELD_HOME },
  ];

  const item = FIELD_NAV_ITEMS.find((entry) => entry.href === path);
  if (item !== undefined) trail.push({ key: item.href, labelKey: item.labelKey, href: null });
  return trail;
}

/**
 * Оё ин банд ҳозир ФАЪОЛ аст?
 *
 * `/field`-и каноникӣ банди «Имрӯз»-ро равшан мекунад: корбар ҳамон экранро
 * мебинад ва навори поёнии бе банди фаъол ӯро гум мекард.
 */
export function isFieldNavItemActive(item: FieldNavItem, pathname: string): boolean {
  const path = normalizePath(pathname);
  if (item.href === FIELD_HOME && path === fieldRoutes.root) return true;
  return path === item.href;
}
