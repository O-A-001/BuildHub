// Реестри ЯГОНАИ навигатсияи МАРКАЗИ ҲУҶҶАТ (Phase 13).
//
// ЧАРО РЕЕСТР, НА РӮЙХАТИ ДАРУНИ LAYOUT. Ҳамон рӯйхат ба чор саволи гуногун
// ҷавоб медиҳад: «кадом бандҳо дар меню бошанд?», «оё корбар умуман ба ин
// бахш дастрасӣ дорад?», «сарлавҳаи ин саҳифа чист?» ва «breadcrumb чӣ гуна
// аст?». Агар ҳар яке нусхаи худро дошта бошад, зуд ё дер онҳо аз ҳам ҷудо
// мешаванд.
//
// ЯГОН МАТН ИН ҶО НЕСТ. Танҳо `labelKey` — калиди `@buildhub/i18n`
// (`documents.nav.*`). Матни сахткодшуда дар ин файл МАМНӮЪ аст.
//
// *** ЯК ДАРВОЗА, НА ДУ ***
// Банди меню ТАНҲО иҷозат талаб мекунад:
//
//     visible: showDocumentsNav(hasPermission, hasFeature)
//
// Аргументи дуюм (`hasFeature`) қабул мешавад, вале НАДИДА гирифта мешавад —
// имзои ягона бо `showIntegrationsNav` нигоҳ дошта мешавад, то `layout.tsx`
// ҳамаи бандҳоро якхела эълон кунад. Сабаби рад кардани гейти план дар худи
// функсия ҳуҷҷат шудааст ва дар `apps/documents/views.py` низ такрор мешавад:
// маркази ҳуҷҷат рӯи ҲАМАИ модулҳо кор мекунад ва бастани он ба як имконият
// ширкати `starter`-ро аз феҳристи ҳуҷҷатҳои CRM-и худаш маҳрум мекард.

import { DOCUMENT_PERMISSIONS, documentRoutes } from "./shared/constants";

export interface DocumentNavItem {
  /** Роҳи мутлақи саҳифа. */
  href: string;
  /** Калиди i18n; матн ҳеҷ гоҳ ин ҷо нест. */
  labelKey: string;
  /**
   * Коди иҷозати АСОСӢ.
   *
   * Ҳар банд коди ХУДРО дорад: `document.search` ва `approval.inbox_view` ду
   * дари ҷудоянд ва корбари дорои сабад набояд маҷбур шавад, ки феҳристи
   * пурраи ширкатро низ бубинад.
   */
  permission: string;
  /**
   * Кодҳои ИЛОВАГӢ — ҳар яке ба танҳоӣ кифоя аст.
   *
   * Барои саҳифаи делегатсия лозим аст: онро ҳам соҳиби
   * `approval.delegate_manage` (супоришҳои ХУД) ва ҳам соҳиби
   * `approval.delegate_for_others` (аз номи каси дигар) мекушояд.
   */
  anyOf?: readonly string[];
}

/** Саҳифаи асосии бахш — ҳадафи банди меню. */
export const DOCUMENTS_HOME = documentRoutes.registry;

/**
 * Ҳамаи бахшҳо бо тартиби намоиш.
 *
 * Тартиб маънои корӣ дорад: аввал феҳрист (ҳолати умумӣ), баъд ҷустуҷӯ (роҳи
 * тезтарини ёфтан), баъд сабад (кори ҳаррӯза) ва дар охир делегатсия — ба он
 * камтар мераванд, вале он ҳамеша дар ҷои худ мемонад.
 */
export const DOCUMENT_NAV_ITEMS: readonly DocumentNavItem[] = [
  {
    href: documentRoutes.registry,
    labelKey: "documents.nav.registry",
    permission: DOCUMENT_PERMISSIONS.registerView,
  },
  {
    href: documentRoutes.search,
    labelKey: "documents.nav.search",
    permission: DOCUMENT_PERMISSIONS.search,
  },
  {
    href: documentRoutes.approvals,
    labelKey: "documents.nav.approvals",
    permission: DOCUMENT_PERMISSIONS.inboxView,
  },
  {
    href: documentRoutes.delegations,
    labelKey: "documents.nav.delegations",
    permission: DOCUMENT_PERMISSIONS.delegateManage,
    anyOf: [DOCUMENT_PERMISSIONS.delegateForOthers],
  },
];

/** Функсияи санҷиши иҷозат (`useAuth().hasPermission`). */
export type DocumentPermissionCheck = (code: string) => boolean;

/** Функсияи санҷиши план (`useEntitlements().hasFeature`) — қабул, вале НАДИДА. */
export type DocumentFeatureCheck = (code: string) => boolean;

/** Ҳамаи кодҳои иҷозати як банд (асосӣ + иловагӣ). */
export function documentNavItemPermissions(item: DocumentNavItem): readonly string[] {
  return [item.permission, ...(item.anyOf ?? [])];
}

/** Ҳамаи кодҳое, ки ҳадди аққал як бахшро мекушоянд. */
export const DOCUMENT_NAV_PERMISSIONS: readonly string[] = [
  ...new Set(DOCUMENT_NAV_ITEMS.flatMap((item) => documentNavItemPermissions(item))),
];

/**
 * Оё корбар ҳадди аққал як иҷозати модулро дорад?
 *
 * Ин ба ПЛАН вобаста НЕСТ — қасдан: функсия ба саволи «одам ҳуқуқ дорад?»
 * ҷавоб медиҳад ва даъваткунанда худаш қарор мегирад, ки чӣ кор кунад. Як
 * функсияи «ҳамааш якҷоя» ҳангоми ислоҳи хато фарқи ду сабабро пинҳон мекард.
 */
export function hasAnyDocumentPermission(hasPermission: DocumentPermissionCheck): boolean {
  return DOCUMENT_NAV_PERMISSIONS.some((code) => hasPermission(code));
}

/** Оё корбар ин бандро дида метавонад (танҳо иҷозат)? */
export function canSeeDocumentNavItem(
  item: DocumentNavItem,
  hasPermission: DocumentPermissionCheck
): boolean {
  return documentNavItemPermissions(item).some((code) => hasPermission(code));
}

/** Бандҳои НАМОЁН бо нигоҳ доштани тартиби реестр (танҳо иҷозат). */
export function visibleDocumentNavItems(
  hasPermission: DocumentPermissionCheck
): readonly DocumentNavItem[] {
  return DOCUMENT_NAV_ITEMS.filter((item) => canSeeDocumentNavItem(item, hasPermission));
}

/**
 * Оё банди «Маркази ҳуҷҷат» дар менюи асосӣ намоён аст?
 *
 * Маҳз ҳамин функсия дар `(protected)/layout.tsx` даъват мешавад.
 *
 * *** ЧАРО АРГУМЕНТИ ДУЮМ ҲАСТ, ВАЛЕ ИСТИФОДА НАМЕШАВАД ***
 * `layout.tsx` ҳамаи бандҳоро бо як имзо эълон мекунад ва хонанда бояд ФАВРАН
 * бубинад, ки ин банд дарвозаи планро САНҶИДА НАМЕТАВОНАД, на ин ки касе онро
 * фаромӯш кардааст. Аргументи ошкори нодидагирифташуда ҳамин саволро дар ҷои
 * даъват мебандад — ва тест онро сабт мекунад.
 *
 * Сабаби меъморӣ: маркази ҳуҷҷат рӯи ҳамаи модулҳо кор мекунад ва ҳеҷ
 * `Feature`-и худӣ надорад; `apps/documents/views.py` низ `RequiresFeature`
 * эълон намекунад. Навъе, ки модули он дар план нест, сатр ҳам надорад.
 */
export function showDocumentsNav(
  hasPermission: DocumentPermissionCheck,
  _hasFeature?: DocumentFeatureCheck
): boolean {
  return hasPermission(DOCUMENT_PERMISSIONS.registerView);
}

/** Як зинаи роҳи ноншикаста. */
export interface DocumentNavTrailItem {
  key: string;
  labelKey: string;
  /** `null` = зинаи бе саҳифа (саҳифаи ҶОРӢ). */
  href: string | null;
}

/**
 * Роҳи ноншикаста барои роҳи ҷорӣ.
 *
 * Ҳамеша аз феҳрист оғоз мешавад: он саҳифаи асосии бахш аст ва аз ҳар умқ
 * бозгашт ба он маънодор мемонад. Барои худи феҳрист роҳ ЯК зина дорад ва
 * он зина `href: null` мегирад — саҳифаи ҷорӣ ба худаш истинод намедиҳад.
 */
export function documentNavTrail(pathname: string): readonly DocumentNavTrailItem[] {
  const path = normalizePath(pathname);

  if (path === DOCUMENTS_HOME) {
    return [{ key: DOCUMENTS_HOME, labelKey: "documents.nav.registry", href: null }];
  }

  const trail: DocumentNavTrailItem[] = [
    { key: DOCUMENTS_HOME, labelKey: "documents.nav.registry", href: DOCUMENTS_HOME },
  ];

  const item = DOCUMENT_NAV_ITEMS.find((entry) => entry.href === path);
  if (item !== undefined) trail.push({ key: item.href, labelKey: item.labelKey, href: null });
  return trail;
}

/**
 * Роҳро ба шакли муқоисашаванда меорад.
 *
 * `usePathname` query ва hash-ро намедиҳад, вале ин функсия ҳамчун ёрдамчии
 * соф аз ҷойҳои дигар низ даъват мешавад. Slash-и охирин низ бардошта мешавад.
 */
function normalizePath(pathname: string): string {
  const withoutQuery = pathname.split(/[?#]/, 1)[0] ?? pathname;
  if (withoutQuery.length > 1 && withoutQuery.endsWith("/")) return withoutQuery.slice(0, -1);
  return withoutQuery;
}
