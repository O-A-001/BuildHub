// Реестри ЯГОНАИ навигатсияи CRM (Phase 3).
//
// ЧАРО РЕЕСТР, НА РӮЙХАТИ ДАРУНИ LAYOUT. Ҳамон рӯйхат ба чор саволи гуногун
// ҷавоб медиҳад: «кадом бандҳо дар меню бошанд?», «оё корбар умуман ба CRM
// дастрасӣ дорад?», «сарлавҳаи ин саҳифа чист?» ва «breadcrumb чӣ гуна аст?».
// Агар ҳар яке нусхаи худро дошта бошад, зуд ё дер онҳо аз ҳам ҷудо мешаванд
// (масалан банди нав ба меню меафтад, вале сарлавҳаи саҳифа холӣ мемонад). Ин
// ҷо ЯК сарчашма ҳаст ва ҳар чор ҷавоб аз он ҳисоб карда мешавад.
//
// ЯГОН МАТН ИН ҶО НЕСТ. Танҳо `labelKey` — калиди `@buildhub/i18n`
// (`crm.navigation.*`). Матни сахткодшуда дар ин файл МАМНӮЪ аст.
//
// ЯГОН ИҶОЗАТ ИН ҶО ИХТИРОЪ НАШУДААСТ. Ҳар код аз backend гирифта шудааст
// (`apps/permissions/constants.py` + `required_permissions`-и view-и дахлдор):
//   * луғатҳо ва дастаҳо -> `crm_settings.view`
//     (`services_dictionaries.VIEW_PERMISSION` — маҳз ҳамин код, на
//     `crm_dictionary.view`/`crm_team.view`, ки API-и луғатҳо ба онҳо такя
//     намекунад);
//   * бандҳо -> `reservation.view` (`apps/reservations`, бе префикси `crm_`);
//   * содирот -> гейти `services_exports.EXPORT_GATES`;
//   * воридот -> `services_imports.IMPORT_PERMISSIONS`;
//   * таҳлил -> `analytics_crm.SCOPE_PERMISSIONS`.
//
// ЭЗОҲ ДАР БОРАИ МАРШРУТҲО. Дар лаҳзаи навиштани ин файл қисми зиёди
// саҳифаҳо ҳанӯз сохта нашудаанд — онҳоро agent-ҳои домен месозанд. Ин ҳолати
// ИНТИЗОРШАВАНДА аст: реестр қарордоди маршрут аст ва саҳифаҳо ба он мутобиқ
// карда мешаванд, на баръакс.
//
// `/crm/matching` дар реестр НЕСТ ва ин қасдан аст: дар backend интихоби объект
// маршрути мустақил надорад, он зерамали lead аст
// (`/api/v1/crm/leads/{id}/match-units/`). Калиди i18n-и `crm.navigation.matching`
// барои ҳамон ҷадвали дохилии саҳифаи lead боқӣ мемонад.

import type { TimelineSubject } from "@buildhub/types";
import { activityHref } from "./activities/constants";
import { contactRoutes } from "./contacts/constants";
import { leadRoutes } from "./leads/constants";
import { opportunityHref } from "./opportunities/constants";
import { reservationHref } from "./reservations/constants";
import { showingHref } from "./showings/constants";

/** Гурӯҳи меню — танҳо барои гурӯҳбандии визуалӣ. */
export type CrmNavGroup = "work" | "insights" | "setup";

export interface CrmNavItem {
  /** Роҳи мутлақи саҳифа. */
  href: string;
  /** Калиди i18n; матн ҳеҷ гоҳ ин ҷо нест. */
  labelKey: string;
  /**
   * Коди иҷозати АСОСӢ.
   *
   * `null` = «ҳар касе, ки умуман ба CRM дастрасӣ дорад». Танҳо саҳифаи асосӣ
   * чунин аст: он рӯйхати ҷамъбастӣ мебошад ва ба соҳиби ҳар иҷозати CRM
   * маъно дорад. Ҳимояи воқеӣ дар худи endpoint-ҳост.
   */
  permission: string | null;
  /**
   * Кодҳои ИЛОВАГӢ — ҳар яке ба танҳоӣ кифоя аст.
   *
   * Барои бахшҳое лозим аст, ки backend онҳоро бо чанд иҷозати гуногун
   * мекушояд (воридот: контакт Ё lead; таҳлил: шахсӣ Ё даста Ё ширкат).
   */
  anyOf?: readonly string[];
  group: CrmNavGroup;
  /**
   * Нишонаи ихтиёрӣ.
   *
   * Ҳоло ҳеҷ банд онро надорад — лоиҳа маҷмӯаи нишонаҳо надорад ва
   * гузоштани emoji ба ҷои он ҳам аз ҷиҳати визуалӣ ва ҳам барои screen
   * reader бад мебуд. Майдон дар қарордод ҳаст, то илова кардани маҷмӯаи
   * ояндаи нишонаҳо реестрро нашиканад.
   */
  icon?: string;
}

/** Решаи бахши CRM — `/crm` худаш саҳифа нест, он ба саҳифаи асосӣ мебарад. */
export const CRM_ROOT_HREF = "/crm";

/** Саҳифаи асосии CRM — ҳадафи redirect-и `/crm`. */
export const CRM_HOME_HREF = "/crm/dashboard";

/** Префикси зербахшҳои танзимот (барои breadcrumb-и дусатҳа). */
export const CRM_SETTINGS_PREFIX = "/crm/settings";

/** Гурӯҳҳо бо тартиби намоиш. */
export const CRM_NAV_GROUPS: readonly { group: CrmNavGroup; labelKey: string }[] = [
  { group: "work", labelKey: "crm.navigation.group.work" },
  { group: "insights", labelKey: "crm.navigation.group.insights" },
  { group: "setup", labelKey: "crm.navigation.group.setup" },
];

/**
 * Ҳамаи бахшҳои CRM бо тартиби намоиш.
 *
 * Тартиб маънои корӣ дорад: аввал он чизе, ки агенти фурӯш ҳар рӯз мекушояд
 * (тамос -> lead -> deal -> қубур), баъд ҷадвал ва бандҳо, баъд таҳлил ва
 * интиқоли маълумот, ва дар охир танзимот.
 */
export const CRM_NAV_ITEMS: readonly CrmNavItem[] = [
  // --- кори ҳаррӯза ---
  {
    href: CRM_HOME_HREF,
    labelKey: "crm.navigation.dashboard",
    permission: null,
    group: "work",
  },
  {
    href: "/crm/contacts",
    labelKey: "crm.navigation.contacts",
    permission: "crm_contact.view",
    group: "work",
  },
  {
    href: "/crm/leads",
    labelKey: "crm.navigation.leads",
    permission: "crm_lead.view",
    group: "work",
  },
  {
    href: "/crm/opportunities",
    labelKey: "crm.navigation.opportunities",
    permission: "crm_opportunity.view",
    group: "work",
  },
  {
    href: "/crm/pipeline",
    labelKey: "crm.navigation.pipeline",
    permission: "crm_opportunity.view",
    group: "work",
  },
  {
    href: "/crm/activities",
    labelKey: "crm.navigation.activities",
    permission: "crm_activity.view",
    group: "work",
  },
  {
    href: "/crm/calendar",
    labelKey: "crm.navigation.calendar",
    // Тақвим ҳамон маълумоти фаъолиятҳоро бо намуди дигар нишон медиҳад;
    // намоишҳо ба он ҳамроҳ мешаванд, вале қадами ҳатмӣ фаъолият аст.
    permission: "crm_activity.view",
    anyOf: ["crm_showing.view"],
    group: "work",
  },
  {
    href: "/crm/showings",
    labelKey: "crm.navigation.showings",
    permission: "crm_showing.view",
    group: "work",
  },
  {
    href: "/crm/reservations",
    labelKey: "crm.navigation.reservations",
    permission: "reservation.view",
    group: "work",
  },

  // --- таҳлил ва интиқоли маълумот ---
  {
    href: "/crm/analytics",
    labelKey: "crm.navigation.analytics",
    permission: "crm_analytics.view",
    anyOf: ["crm_analytics.view_team", "crm_analytics.view_company"],
    group: "insights",
  },
  {
    href: "/crm/import",
    labelKey: "crm.navigation.import",
    permission: "crm_contact.import",
    anyOf: ["crm_lead.import"],
    group: "insights",
  },
  {
    href: "/crm/exports",
    labelKey: "crm.navigation.exports",
    permission: "crm_lead.export",
    anyOf: ["crm_contact.export", "reservation.export"],
    group: "insights",
  },

  // --- танзимот ---
  // Ҳамаи зербахшҳо бо ҲАМОН як иҷозати хониш кушода мешаванд
  // (`crm_settings.view`); иҷозати `manage_*` танҳо ба тугмаҳои дохили саҳифа
  // тааллуқ дорад ва он ҷо аз `CrmPermissionGuard` мегузарад.
  {
    href: `${CRM_SETTINGS_PREFIX}/sources`,
    labelKey: "crm.navigation.settings.sources",
    permission: "crm_settings.view",
    group: "setup",
  },
  {
    href: `${CRM_SETTINGS_PREFIX}/stages`,
    labelKey: "crm.navigation.settings.stages",
    permission: "crm_settings.view",
    group: "setup",
  },
  {
    href: `${CRM_SETTINGS_PREFIX}/lost-reasons`,
    labelKey: "crm.navigation.settings.lostReasons",
    permission: "crm_settings.view",
    group: "setup",
  },
  {
    href: `${CRM_SETTINGS_PREFIX}/activity-types`,
    labelKey: "crm.navigation.settings.activityTypes",
    permission: "crm_settings.view",
    group: "setup",
  },
  {
    href: `${CRM_SETTINGS_PREFIX}/teams`,
    labelKey: "crm.navigation.settings.teams",
    permission: "crm_settings.view",
    group: "setup",
  },
];

/**
 * Истинод ба объекти рӯйдоди лентаи ягона (`CrmTimeline.subjectHref`).
 *
 * *** ЧАРО ЯГОНА ФУНКСИЯ БАРОИ ҲАМАИ ЛЕНТАҲО ***
 * Лентаи ягона дар чор ҷо намоиш меёбад (мизи корӣ, хронологияи контакт, lead ва
 * deal) ва ҳар яке ҲАМОН маҷмӯи навъҳоро мегирад. Нусхаи алоҳида дар ҳар саҳифа
 * маънои он мебуд, ки маршрути нав дар се ҷо илова мешавад ва дар чорумаш
 * фаромӯш — маҳз ҳамон камбудӣ, ки истиноди мурда медиҳад.
 *
 * `null` = ин навъ саҳифаи ХУДРО надорад (`note`, `unit_interest`): онҳо танҳо
 * дар доираи волиди худ мавҷуданд. Истиноди мурда аз набудани истинод бадтар
 * аст — он 404 медиҳад ва эътимоди корбарро мешиканад.
 *
 * `switch` бе `default` қасдан аст: `TimelineSubjectType` рӯйхати БАСТА мебошад,
 * ва навъи нави backend бояд хатои КОМПИЛЯТСИЯ диҳад, на пайванди холӣ.
 */
export function crmSubjectHref(subject: TimelineSubject): string | null {
  switch (subject.type) {
    case "contact":
      return contactRoutes.detail(subject.id);
    case "lead":
      return leadRoutes.detail(subject.id);
    case "opportunity":
      return opportunityHref(subject.id);
    case "activity":
      return activityHref(subject.id);
    case "showing":
      return showingHref(subject.id);
    case "reservation":
      return reservationHref(subject.id);
    case "note":
    case "unit_interest":
      return null;
  }
}

/** Функсияи санҷиши иҷозат (`useAuth().hasPermission`). */
export type CrmPermissionCheck = (code: string) => boolean;

/** Ҳамаи кодҳои иҷозати як банд (асосӣ + иловагӣ). */
export function crmNavItemPermissions(item: CrmNavItem): readonly string[] {
  const codes: string[] = [];
  if (item.permission !== null) codes.push(item.permission);
  for (const code of item.anyOf ?? []) codes.push(code);
  return codes;
}

/**
 * Ҳамаи кодҳои иҷозати CRM, ки ҳадди аққал як бахшро мекушоянд.
 *
 * Маҳз ҳамин рӯйхат ба саволи «оё корбар умуман ба CRM дастрасӣ дорад?»
 * ҷавоб медиҳад — вагарна қабати CRM саҳифаи холӣ нишон медод.
 */
export const CRM_NAV_PERMISSIONS: readonly string[] = [
  ...new Set(CRM_NAV_ITEMS.flatMap((item) => crmNavItemPermissions(item))),
];

/** Оё корбар ин бандро дида метавонад? */
export function canSeeCrmNavItem(item: CrmNavItem, hasPermission: CrmPermissionCheck): boolean {
  const codes = crmNavItemPermissions(item);
  // Банди бе иҷозат (саҳифаи асосӣ) ба ҳар касе, ки ба CRM дастрасӣ дорад.
  if (codes.length === 0) return hasAnyCrmPermission(hasPermission);
  return codes.some((code) => hasPermission(code));
}

/** Бандҳои НАМОЁН бо нигоҳ доштани тартиби реестр. */
export function visibleCrmNavItems(hasPermission: CrmPermissionCheck): readonly CrmNavItem[] {
  return CRM_NAV_ITEMS.filter((item) => canSeeCrmNavItem(item, hasPermission));
}

/** Оё корбар ҳадди аққал як иҷозати CRM дорад? */
export function hasAnyCrmPermission(hasPermission: CrmPermissionCheck): boolean {
  return CRM_NAV_PERMISSIONS.some((code) => hasPermission(code));
}

/**
 * Банди реестр аз рӯи роҳи ҷорӣ.
 *
 * Мутобиқати ДАРОЗТАРИН ғолиб меояд: `/crm/settings/teams` бояд ба банди
 * танзимот афтад, на ба бахши дигар; `/crm/leads/<uuid>` ба банди `/crm/leads`
 * тааллуқ дорад, зеро саҳифаи тафсилот зерсаҳифаи ҳамон бахш аст.
 *
 * Муқоиса ба ҷузъҳои роҳ такя мекунад (`/crm/lead` набояд ба `/crm/leads`
 * афтад), ва query/hash пеш аз муқоиса бурида мешаванд.
 */
export function findCrmNavItem(pathname: string): CrmNavItem | null {
  const path = normalizePath(pathname);
  let best: CrmNavItem | null = null;
  for (const item of CRM_NAV_ITEMS) {
    if (path !== item.href && !path.startsWith(`${item.href}/`)) continue;
    if (best === null || item.href.length > best.href.length) best = item;
  }
  return best;
}

/** Як зинаи роҳи ноншикаста. */
export interface CrmNavTrailItem {
  key: string;
  labelKey: string;
  /** `null` = зинаи бе саҳифа (масалан «Танзимот» — саҳифаи ҷамъбастӣ надорад). */
  href: string | null;
}

/**
 * Роҳи ноншикаста барои роҳи ҷорӣ.
 *
 * Ҳамеша аз «CRM» оғоз мешавад, то корбар аз ҳар умқ ба саҳифаи асосӣ
 * баргашта тавонад. Зербахши танзимот зинаи мобайниро мегирад, вале он
 * истинод НЕСТ: дар backend ва дар маршрутҳо саҳифаи `/crm/settings` вуҷуд
 * надорад ва истиноди мурда додан бадтар аз надодани он аст.
 */
export function crmNavTrail(pathname: string): readonly CrmNavTrailItem[] {
  const trail: CrmNavTrailItem[] = [
    { key: "crm", labelKey: "crm.navigation.crm", href: CRM_HOME_HREF },
  ];
  const item = findCrmNavItem(pathname);
  if (item === null || item.href === CRM_HOME_HREF) return trail;

  if (item.href.startsWith(`${CRM_SETTINGS_PREFIX}/`)) {
    trail.push({ key: CRM_SETTINGS_PREFIX, labelKey: "crm.navigation.settings", href: null });
  }
  trail.push({ key: item.href, labelKey: item.labelKey, href: item.href });
  return trail;
}

/**
 * Роҳро ба шакли муқоисашаванда меорад.
 *
 * `next/navigation`-и `usePathname` query ва hash-ро намедиҳад, вале ин
 * функсия ҳамчун ёрдамчии соф аз ҷойҳои дигар низ даъват мешавад (масалан аз
 * `href`-и дастӣ), бинобар ин буридан ин ҷо иҷро мешавад. Slash-и охирин низ
 * бардошта мешавад: `/crm/leads/` ва `/crm/leads` як саҳифаанд.
 */
function normalizePath(pathname: string): string {
  const withoutQuery = pathname.split(/[?#]/, 1)[0] ?? pathname;
  if (withoutQuery.length > 1 && withoutQuery.endsWith("/")) return withoutQuery.slice(0, -1);
  return withoutQuery;
}
