// Ёридиҳандаҳои E2E-и бахши CRM (Phase 3).
//
// ЧАРО ФАЙЛИ ҶУДОГОНА. `helpers.ts`, `backend.ts`, `fixtures.ts` ва `text.ts`
// қарордоди Phase 2-ро мебаранд ва даҳҳо тести мавҷуда ба онҳо такя мекунанд.
// Ҳар чизи нави CRM маҳз ин ҷо меистад: ҳамон фикстураҳо ТАМДИД мешаванд
// (`base.extend`), на тағйир дода мешаванд.
//
// *** СЕ ҚОИДАИ ЛОКАТОР ***
//   1. РОҲ (`/crm/leads/<id>`) — аз реестри `features/crm/navigation.ts`;
//   2. МАТНИ НАМОЁН — ҲАМЕША аз `@buildhub/i18n` бо КАЛИД (`tg("crm...")`),
//      ҳеҷ гоҳ ҳамчун сатри сахткодшуда;
//   3. МАЪЛУМОТИ ВОҚЕӢ, ки ҳамин тест аз API гирифт (номи контакт, сарлавҳаи
//      lead, рақами объект, `RES-DEMO-001`).
// Он ҷое ки ин се роҳ кор намекунад (майдони форма, тугмаи амали домен),
// қарордоди `data-testid` истифода мешавад — рӯйхати ПУРРАи он дар
// `implementation-reports/phase-3/frontend-agents/AGENT_QA_TJ.md` аст.
//
// *** ҲИМОЯ АЗ RACE ***
// Ҳеҷ `waitForTimeout`-и тахминӣ. Ҳар интизорӣ ё ба ҷавоби ВОҚЕИИ шабака, ё ба
// аломати `data-hydrated` баста аст, бинобар ин маҷмӯа бо `E2E_CPU_THROTTLE=20`
// низ мегузарад.

import { expect, type APIRequestContext, type Locator, type Page } from "@playwright/test";
import { hasTranslation, translate, type Locale } from "@buildhub/i18n";
import { test as base } from "./fixtures";
import { API, apiLogin, type Session } from "./backend";
import type { Paginated } from "./types";

// --- роҳҳои API --------------------------------------------------------------

/** Решаи API-и CRM (бе `/api/v1`-и такрорӣ — он дар `API` аст). */
export const CRM_API = `${API}/crm`;

/** Бандҳо дар app-и ҷудогонаанд ва префикси `crm` НАДОРАНД. */
export const RESERVATIONS_API = `${API}/reservations`;

/** Инвентар (Phase 2) — барои объектҳои таваҷҷуҳ, намоиш ва банд. */
export const UNITS_API = `${API}/units`;

// --- роҳҳои саҳифа (аз `features/crm/navigation.ts`) --------------------------

export const CRM_ROUTES = {
  root: "/crm",
  dashboard: "/crm/dashboard",
  contacts: "/crm/contacts",
  leads: "/crm/leads",
  opportunities: "/crm/opportunities",
  pipeline: "/crm/pipeline",
  activities: "/crm/activities",
  calendar: "/crm/calendar",
  showings: "/crm/showings",
  reservations: "/crm/reservations",
  analytics: "/crm/analytics",
  import: "/crm/import",
  exports: "/crm/exports",
  settingsSources: "/crm/settings/sources",
  settingsStages: "/crm/settings/stages",
  settingsLostReasons: "/crm/settings/lost-reasons",
  settingsActivityTypes: "/crm/settings/activity-types",
  settingsTeams: "/crm/settings/teams",
} as const;

/** UUID дар охири роҳи тафсилот — барои гирифтани ID аз суроға. */
export const UUID_TAIL = /\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/;

/** ID-и объекти сохташуда аз суроғаи ҷорӣ. */
export function idFromUrl(url: string): string | null {
  return UUID_TAIL.exec(new URL(url).pathname)?.[1] ?? null;
}

// --- матни намоён (ЯГОНА САРЧАШМА — `@buildhub/i18n`) -------------------------
//
// *** ЧАРО НУСХА НЕ, БАЛКИ ХУДИ ПАКЕТ ***
// Пештар матнҳо ин ҷо ҳамчун сатрҳои сахткодшуда НУСХАБАРДОРӢ шуда буданд ва
// нусхаҳо ҳам аз аввал нодуруст буданд, ҳам аз i18n дур мешуданд: маҷмӯа
// `getByText("Натиҷа ёфт нашуд")`-ро мепурсид, дар ҳоле ки саҳифа матни домени
// «Бо ин филтрҳо чизе ёфт нашуд»-ро нишон медод. Акнун ҳар матн бо КАЛИД аз
// ҳамон пакете гирифта мешавад, ки худи барнома истифода мебарад — таҳрири
// тарҷума ҳеҷ гоҳ маҷмӯаро «хомӯшона» намешиканад.
//
// Пакет тавассути symlink-и workspace (`node_modules/@buildhub/i18n` ->
// `packages/i18n`) ҳам барои `tsc -p e2e/tsconfig.json` (аз рӯи `paths`-и
// `tsconfig.base.json`) ва ҳам барои transpiler-и Playwright дастрас аст.

/**
 * Матни намоён аз рӯи калиди i18n — бо ХАТОи баланд ҳангоми калиди номаълум.
 *
 * `translate()`-и пакет барои калиди номавҷуд ХУДИ КАЛИДРО бармегардонад. Дар
 * барнома ин фолбэки дуруст аст, вале дар тест он камбудиро пинҳон мекард:
 * локатор ба сатри `"crm.leads.notFound"` мегашт ва тест бо паёми норавшани
 * «element(s) not found» меафтод. Ин ҷо калиди хато ФАВРАН ва бо номи худаш
 * маълум мешавад.
 */
function message(locale: Locale, key: string): string {
  if (!hasTranslation(locale, key)) {
    throw new Error(
      `Калиди i18n «${key}» дар забони "${locale}" вуҷуд надорад. ` +
        `Калидро дар packages/i18n/src/crm/*.ts тафтиш кунед.`
    );
  }
  return translate(locale, key);
}

/** Матни тоҷикӣ (забони пешфарзи барнома) аз рӯи калид. */
export function tg(key: string): string {
  return message("tg", key);
}

/** Матни русӣ — барои сенарияи ивазкунии забон. */
export function ru(key: string): string {
  return message("ru", key);
}

/**
 * Тоҷикӣ — матнҳои МУШТАРАК, ки дар зиёда аз як spec такрор мешаванд.
 *
 * Ин ҷо ТАНҲО `crm.common.*`, `crm.navigation.*`, `crm.errors.*`,
 * `crm.permissions.*`, `crm.files.*` ва `crm.timeline.*` меистанд. Матни хоси
 * домен дар худи spec бо `tg("crm.<домен>....")` гирифта мешавад — вагарна ин
 * файл ба луғати дуюми тамоми барнома табдил меёфт.
 */
export const TG_CRM = {
  // crm.navigation.*
  crm: tg("crm.navigation.crm"),
  sectionLabel: tg("crm.navigation.sectionLabel"),
  backToCrm: tg("crm.navigation.backToCrm"),
  navDashboard: tg("crm.navigation.dashboard"),
  navContacts: tg("crm.navigation.contacts"),
  navLeads: tg("crm.navigation.leads"),
  navOpportunities: tg("crm.navigation.opportunities"),
  navPipeline: tg("crm.navigation.pipeline"),
  navActivities: tg("crm.navigation.activities"),
  navCalendar: tg("crm.navigation.calendar"),
  navShowings: tg("crm.navigation.showings"),
  navReservations: tg("crm.navigation.reservations"),
  navAnalytics: tg("crm.navigation.analytics"),
  navImport: tg("crm.navigation.import"),
  navExports: tg("crm.navigation.exports"),
  navSettings: tg("crm.navigation.settings"),
  navSettingsSources: tg("crm.navigation.settings.sources"),
  navSettingsStages: tg("crm.navigation.settings.stages"),
  navSettingsLostReasons: tg("crm.navigation.settings.lostReasons"),
  navSettingsActivityTypes: tg("crm.navigation.settings.activityTypes"),
  navSettingsTeams: tg("crm.navigation.settings.teams"),
  groupWork: tg("crm.navigation.group.work"),
  groupInsights: tg("crm.navigation.group.insights"),
  groupSetup: tg("crm.navigation.group.setup"),

  // crm.common.*
  create: tg("crm.common.create"),
  save: tg("crm.common.save"),
  cancel: tg("crm.common.cancel"),
  confirm: tg("crm.common.confirm"),
  apply: tg("crm.common.apply"),
  clear: tg("crm.common.clear"),
  clearFilters: tg("crm.common.clearFilters"),
  filters: tg("crm.common.filters"),
  activeFilters: tg("crm.common.activeFilters"),
  search: tg("crm.common.search"),
  actions: tg("crm.common.actions"),
  retry: tg("crm.common.retry"),
  loading: tg("crm.common.loading"),
  noResults: tg("crm.common.noResults"),
  emptyTitle: tg("crm.common.emptyTitle"),
  errorTitle: tg("crm.common.errorTitle"),
  forbiddenTitle: tg("crm.common.forbiddenTitle"),
  notFoundTitle: tg("crm.common.notFoundTitle"),
  export: tg("crm.common.export"),
  import: tg("crm.common.import"),
  download: tg("crm.common.download"),
  next: tg("crm.common.next"),
  previous: tg("crm.common.previous"),
  perPage: tg("crm.common.perPage"),
  total: tg("crm.common.total"),
  reason: tg("crm.common.reason"),
  unsavedChanges: tg("crm.common.unsavedChanges"),
  leaveWithoutSaving: tg("crm.common.leaveWithoutSaving"),
  stayOnPage: tg("crm.common.stayOnPage"),

  // crm.errors.*
  staleVersion: tg("crm.errors.stale_version"),
  reload: tg("crm.errors.reload"),
  duplicateContact: tg("crm.errors.duplicate_contact"),
  unitAlreadyReserved: tg("crm.errors.unit_already_reserved"),
  invalidDealStageTransition: tg("crm.errors.invalid_deal_stage_transition"),
  leadAlreadyConverted: tg("crm.errors.lead_already_converted"),
  missingStageRequirements: tg("crm.errors.missing_stage_requirements"),
  duplicateUnitInterest: tg("crm.errors.duplicate_unit_interest"),
  validationError: tg("crm.errors.validation_error"),

  // crm.permissions.*
  deniedTitle: tg("crm.permissions.deniedTitle"),
  denied: tg("crm.permissions.denied"),
  deniedHint: tg("crm.permissions.deniedHint"),

  // crm.files.*
  chooseFile: tg("crm.files.chooseFile"),
  filesTitle: tg("crm.files.title"),
  fileDownload: tg("crm.files.download"),

  // crm.timeline.*
  timelineTitle: tg("crm.timeline.title"),
} as const;

/** Русӣ — барои сенарияи ивазкунии забон. */
export const RU_CRM = {
  sectionLabel: ru("crm.navigation.sectionLabel"),
  navDashboard: ru("crm.navigation.dashboard"),
  navContacts: ru("crm.navigation.contacts"),
  navLeads: ru("crm.navigation.leads"),
  navReservations: ru("crm.navigation.reservations"),
  filters: ru("crm.common.filters"),
  actions: ru("crm.common.actions"),
  deniedTitle: ru("crm.permissions.deniedTitle"),
} as const;

/** Номи тарҷумашудаи рӯйдоди timeline (`crm.timeline.event.<event_type>`). */
export function tgTimelineEvent(eventType: string): string {
  return tg(`crm.timeline.event.${eventType}`);
}

// --- маркерҳои детерминистии `seed_sales_crm --demo` --------------------------

/**
 * Маркерҳои устувори маълумоти demo.
 *
 * Ҳамаашон аз `backend/apps/crm/management/commands/seed_sales_crm.py` тасдиқ
 * шудаанд. Рақами индекс аҳамияти МАЪНОӢ дорад (`LEAD_STATUS_PLAN`):
 *   * `DEMO-LEAD-001` … `-035` -> `converted`;
 *   * `-036` … `-040` -> `qualified` (036 ва 037 «гарм»);
 *   * `-041` … `-046` -> `contacted`;
 *   * `-047` … `-051` -> `assigned`;
 *   * `-052` … `-055` -> `new` (052 гарм ва БЕ масъул, 055 БЕ масъул);
 *   * `-056`, `-057` -> `unqualified`; `-058`, `-059` -> `lost`; `-060` -> архив.
 */
export const DEMO = {
  contact: "DEMO-DOC-001",
  contactSecond: "DEMO-DOC-002",
  leadConverted: "DEMO-LEAD-001",
  leadQualified: "DEMO-LEAD-036",
  leadContacted: "DEMO-LEAD-041",
  leadNew: "DEMO-LEAD-052",
  leadNewUnassigned: "DEMO-LEAD-055",
  deal: "DEMO-DEAL-001",
  activity: "DEMO-ACT-001",
  note: "DEMO-NOTE-001",
  showing: "DEMO-SHOWING-001",
  interest: "DEMO-INTEREST-001",
  reservation: "RES-DEMO-001",
  /** Домени санҷишии RFC 6761 — ҳеҷ гоҳ ба почтаи ҳақиқӣ намеравад. */
  emailDomain: "@example.test",
  /** Диапазони телефони demo. */
  phonePrefix: "+99290000",
} as const;

// --- қарордоди `data-testid` --------------------------------------------------

/**
 * Ҳар майдони формаи CRM: `crm-<entity>-<номи майдони API>`.
 *
 * ЧАРО НЕ `getByLabel`. Label-и майдонҳо аз namespace-и ДОМЕН меояд, ки дар
 * лаҳзаи навиштани тест холӣ буд. Ҳамин ки agent-и домен матнро гузорад, тест
 * набояд шиканад — бинобар ин локатор ба чизе баста мешавад, ки МАТН НЕСТ.
 * Ҳамин қарордод дар Phase 2 бо `id`-и `#bh-unit-<field>` кор карда буд.
 */
export function crmField(page: Page, entity: string, field: string): Locator {
  return page.getByTestId(`crm-${entity}-${field}`);
}

/**
 * Идоракунандаи ФИЛТРи рӯйхат: `crm-<entity>-filter-<номи параметри query>`.
 *
 * Аз `crmField` ҷудост, зеро ном ба ПАРАМЕТРи query баста аст, на ба майдони
 * бадан: маҳз ҳамон калид дар URL пайдо мешавад ва тест онро месанҷад.
 */
export function crmFilterField(page: Page, entity: string, param: string): Locator {
  return page.getByTestId(`crm-${entity}-filter-${param}`);
}

/**
 * Тугмаи амале, ки СЕРВЕР иҷозат додааст: `crm-action-<коди backend>`.
 *
 * Код ҳамонест, ки `GET .../allowed-actions/` бармегардонад (`convert`,
 * `assign`, `make-primary`, `confirm` ...), бинобар ин локатор аз тарҷума
 * комилан мустақил аст.
 */
export function crmAction(page: Page, action: string): Locator {
  return page.getByTestId(`crm-action-${action}`);
}

/**
 * Интихоби сатр дар ИНТИХОБКУНАНДАИ ҶУСТУҶӮӢ (`crm-lead-contact`,
 * `crm-hold-unit`, `crm-hold-contact` ...).
 *
 * *** ЧАРО НЕ `selectOption` ***
 * Тамос ва объект `<select>` НЕСТАНД ва ҳеҷ гоҳ намешаванд: ширкат метавонад
 * даҳҳо ҳазор контакт дошта бошад ва `<select>`-и пур ҳам саҳифаро мекушт ва
 * ҳам ёфтани сатрро ғайриимкон мекард. Қарордоди маҳсулот дар ҳамаи чунин
 * майдонҳо ЯКХЕЛА аст: `data-testid` дар худи ГУРӮҲ, майдони ҷустуҷӯ дар дохили
 * он, ва ҳар вариант `<testid>-option-<id>` мегирад — идентификатори ВОҚЕИИ
 * сатр, на матни тарҷумашаванда.
 *
 * Интизорӣ ба ҳодисаи ВОҚЕӢ баста аст: аввал ҷавоби ҷустуҷӯи ҳамон бахши API,
 * баъд пайдо шудани худи тугмаи вариант.
 */
export async function crmPickReference(
  page: Page,
  testId: string,
  options: { search: string; optionId: string }
): Promise<void> {
  const anchor = page.getByTestId(testId);
  await expect(anchor).toBeVisible();

  // Ду шакли интихобкунанда вуҷуд дорад ва ҳарду қарордоди ҳамонро мебаранд:
  //   * `CrmRefPicker` — худи `testId` дар `<input role="combobox">`;
  //   * `ReservationEntityPicker`/`LeadContactPicker` — `testId` дар ГУРӮҲ, ва
  //     дохили он майдони ҷустуҷӯи алоҳида.
  const isInput = await anchor.evaluate((node) => node.tagName === "INPUT");
  const field = isInput ? anchor : anchor.getByRole("searchbox");
  await field.fill(options.search);

  // Интизорӣ ба ҲОЛАТИ ВОҚЕИИ унсур баста аст, на ба вақт: тугмаи вариант
  // танҳо баъди ҷавоби ҷустуҷӯ пайдо мешавад. Ин ҷо ҳеҷ порчаи URL лозим нест —
  // ҳар се интихобкунанда endpoint-и ХУДРО доранд, вале ҳамон қарордоди
  // `<testid>-option-<id>`-ро мебаранд.
  const option = page.getByTestId(`${testId}-option-${options.optionId}`);
  await expect(option).toBeVisible();
  await option.click();
}

/** Панели амалҳои `CrmAllowedActions` — `role="group"` бо номи «Амалҳо». */
export function crmActionGroup(page: Page): Locator {
  return page.getByRole("group", { name: TG_CRM.actions });
}

/**
 * Менюи БАХШҲОи CRM — маҳз он, ки дар сутуни канорӣ аст.
 *
 * *** ЧАРО СКОП, НА ТАНҲО НОМ ***
 * Дар саҳифа якчанд `<nav>` бо ҲАМОН `aria-label="Бахшҳои CRM"` вуҷуд дорад:
 * менюи канорӣ, роҳи ноншикастаи қабат ва роҳи ноншикастаи `CrmPageHeader`
 * (`CrmBreadcrumbs` пешфарзи худро аз ҳамон калид мегирад). Локатори «аз рӯи
 * ном» ба strict mode violation мезад ва тест бо паёме меафтод, ки ба матн
 * умуман алоқа надорад. Меню ягона `<nav>`-и дохили `<aside>` (landmark-и
 * `complementary`) аст — ҳамин ҷо ҳамон скоп гузошта мешавад.
 *
 * Худи такрори `aria-label` камбудии МАҲСУЛОТ аст (ду landmark-и ҳамном) ва
 * дар ҳисобот ҳамчун `issue` қайд шудааст; ин локатор бо ҳарду ҳолат кор
 * мекунад ва ҳеҷ санҷишро суст намекунад.
 */
export function crmSections(page: Page, label: string = TG_CRM.sectionLabel): Locator {
  return page.getByRole("complementary").getByRole("navigation", { name: label });
}

/**
 * Роҳи ноншикастаи қабати CRM (`CrmBreadcrumbs`-и `layout.tsx`).
 *
 * Ягона `<nav>`-е, ки дар дохили `<li>` истиноди АЙНАН «CRM» дорад: менюи
 * канорӣ ба ҷои он «Асосӣ» дорад, роҳи ноншикастаи саҳифа аз номи домен сар
 * мешавад, ва менюи болоии барнома истиноди «CRM» дорад, вале БЕ рӯйхат.
 * Ҳамин тавр локатор на ба тартиби унсурҳо (`.first()`) ва на ба `aria-label`-и
 * такрорӣ вобаста нест.
 */
export function crmTrail(page: Page): Locator {
  return page
    .getByRole("navigation")
    .filter({ has: page.locator("li").getByRole("link", { name: TG_CRM.crm, exact: true }) });
}

/**
 * Ҳолати холии `CrmEmptyState` аз рӯи НАВЪи он.
 *
 * `data-variant` аллакай дар худи компонент ҳаст ва ду ҳолати комилан
 * ГУНОГУНро ҷудо мекунад: `empty` — ҳанӯз ҳеҷ сатр нест; `noResults` — сатр
 * ҳаст, вале филтр ҳеҷ чиз нагузошт. Матни намоён параметри ДОМЕН аст (ҳар
 * саҳифа матни худро медиҳад), бинобар ин барои санҷиши ХУДИ ҲОЛАТ маҳз ҳамин
 * аломат қарордоди устувор аст.
 */
export function crmEmptyState(page: Page, variant: "empty" | "noResults"): Locator {
  return page.locator(`[data-variant="${variant}"]`);
}

/** Диалоги фаъол (`CrmConfirmDialog` -> `<dialog aria-modal="true">`). */
export function crmDialog(page: Page): Locator {
  return page.getByRole("dialog");
}

/**
 * Тугмаи ТАСДИҚи диалог.
 *
 * ЧАРО МАВҚЕЪ, НА МАТН. `CrmConfirmDialog` (компоненти МУШТАРАК) сохти собит
 * дорад: `children` ҳамеша ПЕШ аз сатри тугмаҳо render мешавад ва сатр маҳз ду
 * тугма дорад — «бекор», сипас «тасдиқ». Матни тугма бошад параметри домен аст
 * (`confirmLabel`) ва барои ҳар амал фарқ мекунад. Бинобар ин мавқеъ дар ин ҷо
 * қарордоди УСТУВОРТАР аз матн аст.
 */
export function crmDialogConfirm(page: Page): Locator {
  return crmDialog(page).getByRole("button").last();
}

/**
 * Тугмаи БЕКОРи диалог.
 *
 * Ин ҷо матн истифода мешавад, на мавқеъ: пешфарзи `cancelLabel` калиди
 * УМУМИИ `crm.common.cancel` аст ва он аллакай тарҷума шудааст. Агар домен
 * матни худро диҳад (масалан «Дар саҳифа мондан»-и диалоги ихтилоф), онро
 * ошкоро мегузаронем — ҳеҷ тахмин намемонад.
 */
export function crmDialogCancel(page: Page, label: string = TG_CRM.cancel): Locator {
  return crmDialog(page).getByRole("button", { name: label });
}

/** Ҷадвали асосии саҳифаи рӯйхат. */
export function crmTable(page: Page): Locator {
  return page.getByRole("table");
}

/** Сатри ҷадвал, ки матни додашударо дар бар мегирад. */
export function crmRow(page: Page, text: string): Locator {
  return crmTable(page).getByRole("row").filter({ hasText: text });
}

// --- интизорӣ ва омодагӣ ------------------------------------------------------

/**
 * Қабати CRM зинда шуд.
 *
 * `(protected)/crm/layout.tsx` баъди hydration `data-hydrated="true"` мегузорад
 * — то он лаҳза меню пахшшаванда аст, вале handler надорад.
 */
export async function crmShellReady(page: Page): Promise<void> {
  await expect(page.locator('.crm-shell[data-hydrated="true"]')).toBeVisible();
}

/**
 * Кушодани саҳифаи CRM ва интизори омодагии воқеӣ.
 *
 * Тартиб муҳим аст: аввал қабат (меню ва иҷозат), баъд аломати умумии
 * `pageInteractive`-и саҳифаи домен.
 */
export async function gotoCrm(page: Page, path: string): Promise<void> {
  await page.goto(path);
  await crmShellReady(page);
  const marker = page.locator("[data-hydrated]");
  await expect(marker.first()).toHaveAttribute("data-hydrated", "true");
}

/** Панели филтрҳои `CrmFilters` зинда шуд (`<details data-hydrated>`). */
export async function crmFiltersReady(page: Page): Promise<void> {
  await expect(page.locator('details[data-hydrated="true"]').first()).toBeVisible();
}

/**
 * Панели филтрҳоро мекушояд ва то ҲОЛАТИ ВОҚЕИИ `<details>` интизор мешавад.
 *
 * `CrmFilters` пешфарз ПӮШИДА аст (`defaultOpen = false`), яъне майдонҳои
 * филтр дар DOM ҳастанд, вале НОНАМОЁНанд. Ҳар `fill`/`selectOption`-и
 * бевосита ба онҳо бо timeout меафтод ва сабаб ҳамчун «testid нест» хонда
 * мешуд — дар ҳоле ки унсур ҳаст ва танҳо пинҳон аст.
 *
 * Интизорӣ ба ХОСИЯТИ ВОҚЕИИ `open` баста аст, на ба вақт: то hydration
 * `<summary>` handler надорад ва пахш гум мешавад.
 */
export async function crmOpenFilters(page: Page): Promise<void> {
  await crmFiltersReady(page);
  const details = page.locator('details[data-hydrated="true"]').first();
  const isOpen = (): Promise<boolean> =>
    details.evaluate((node) => (node as HTMLDetailsElement).open);

  if (await isOpen()) return;
  await details.locator("summary").click();
  await expect.poll(isOpen).toBe(true);
}

/** Формаи CRM зинда шуд (`<form data-hydrated="true">`). */
export async function crmFormReady(page: Page): Promise<void> {
  await expect(page.locator('form[data-hydrated="true"]').first()).toBeVisible();
}

/**
 * Филтрро мегузорад ва то ҶАВОБИ ВОҚЕИИ рӯйхат интизор мешавад.
 *
 * Чаро на танҳо `toHaveCount`: гузоштани филтр `router.replace` меорад — дар
 * App Router ин навигатсияи RSC аст. Сатри суроға фавран нав мешавад, вале
 * `useSearchParams` (ва бо он дархости рӯйхат) танҳо баъди анҷоми ҳамон
 * навигатсия. Дар runner-и сербор ин фосила калон мешавад ва санҷиш рӯйхати
 * КӮҲНАРО мебинад.
 */
export async function crmApplyFilter(
  page: Page,
  action: () => Promise<void>,
  apiFragment: string,
  paramFragment: string
): Promise<void> {
  const answered = page.waitForResponse(
    (response) =>
      response.url().includes(apiFragment) &&
      response.url().includes(paramFragment) &&
      response.request().method() === "GET" &&
      response.ok()
  );
  await action();
  await answered;
}

/**
 * «Тоза кардани филтрҳо» ва интизори натиҷаи ВОҚЕИИ он.
 *
 * *** ЧАРО ҶУДО АЗ `crmApplyFilter` ***
 * Ҳангоми ГУЗОШТАНи филтр интизорӣ ба қимати нав дар URL-и дархост баста
 * мешавад — ин дақиқ аст. Ҳангоми ТОЗА кардан чунин қимат вуҷуд надорад ва
 * порчаи умумӣ (`"/analytics/"`) ба ҲАР ҷавоб мутобиқат мекунад. Саҳифаи таҳлил
 * бошад ҳашт endpoint-ро ЯКҶОЯ мепурсад: дар лаҳзаи пахши тугма ҳафттои дигар
 * ҳанӯз дар парвозанд ва ҳамон замон бо филтри КӮҲНА мерасанд — интизорӣ фавран
 * қатъ мешуд ва санҷиш суроғаи ҳанӯз навнашударо мехонд.
 *
 * Ин ҷо ду шарти ВОҚЕӢ интизор мешаванд: суроғаи саҳифа воқеан параметрҳоро гум
 * кард, ва дархости НАВ (яъне бе ҳамон параметрҳо) ҷавоби муваффақ гирифт.
 */
export async function crmClearFilters(
  page: Page,
  action: () => Promise<void>,
  apiFragment: string,
  droppedParams: readonly string[]
): Promise<void> {
  const fresh = page.waitForResponse(
    (response) =>
      response.url().includes(apiFragment) &&
      response.request().method() === "GET" &&
      response.ok() &&
      droppedParams.every((param) => !response.url().includes(`${param}=`))
  );
  await action();
  await page.waitForURL((url) => droppedParams.every((param) => !url.searchParams.has(param)));
  await fresh;
}

/**
 * Амали mutation-ро иҷро мекунад ва ҶАВОБИ ВОҚЕИИ онро бармегардонад.
 *
 * Чаро на танҳо `waitForURL`/`toBeVisible`: ҳангоми нокомӣ ҳамаи роҳҳо ҳамон
 * як хатои «timeout» медиҳанд ва фарқ кардан номумкин мешавад — дархост нарафт,
 * дархост афтод, ё навигатсия дер кашид. Ин ҷо аввал худи ҷавоб дида мешавад.
 */
export async function crmMutation(
  page: Page,
  action: () => Promise<void>,
  apiFragment: string
): Promise<{ status: number; body: string }> {
  const answered = page.waitForResponse(
    (response) =>
      response.url().includes(apiFragment) && response.request().method() !== "GET"
  );
  await action();
  const response = await answered;
  return { status: response.status(), body: await response.text() };
}

/** Ҳамон `crmMutation`, вале ҷавоби ғайри-2xx фавран тестро меафтонад. */
export async function crmMutationOk(
  page: Page,
  action: () => Promise<void>,
  apiFragment: string
): Promise<void> {
  const result = await crmMutation(page, action, apiFragment);
  if (result.status < 200 || result.status >= 300) {
    throw new Error(`Mutation ${apiFragment} бо ${result.status} афтод: ${result.body}`);
  }
}

/**
 * Нигоҳдорӣ + гузариш ба саҳифаи объекти нав.
 *
 * ID-и объекти сохташуда бармегардонад, то тест онро дар backend тафтиш карда
 * тавонад ва барои тозакунӣ қайд кунад.
 */
export async function crmSaveAndOpen(
  page: Page,
  save: () => Promise<void>,
  apiFragment: string,
  targetUrl: RegExp
): Promise<string> {
  await crmMutationOk(page, save, apiFragment);
  await page.waitForURL(targetUrl);
  const id = idFromUrl(page.url());
  if (id === null) throw new Error(`Суроғаи ${page.url()} ID-и объектро надорад`);
  return id;
}

/**
 * Санҷиши он, ки саҳифа МАЪЛУМОТИ ЗИНДА гирифт, на матни сохта.
 *
 * Ҳамин ҷо фарқи «саҳифаи воқеӣ» аз «placeholder» тафтиш мешавад: ҳадди аққал
 * як дархости муваффақи GET ба ҳамон бахши API бояд рафта бошад.
 */
export async function crmExpectLiveData(
  page: Page,
  navigate: () => Promise<void>,
  apiFragment: string
): Promise<void> {
  const answered = page.waitForResponse(
    (response) =>
      response.url().includes(apiFragment) &&
      response.request().method() === "GET" &&
      response.ok()
  );
  await navigate();
  await answered;
}

/** Саҳифа набояд ҳолати хато/рад нишон диҳад (`CrmErrorState` -> `role="alert"`). */
export async function expectNoErrorState(page: Page): Promise<void> {
  await expect(page.getByRole("alert").filter({ hasText: TG_CRM.errorTitle })).toHaveCount(0);
  await expect(page.getByRole("alert").filter({ hasText: TG_CRM.forbiddenTitle })).toHaveCount(0);
}

/**
 * Диалоги ихтилофи версия намоён аст (409 `stale_version`).
 *
 * *** ЧАРО АЗ РӮИ НОМ, НА АЗ РӮИ МАТН ***
 * `CrmVersionConflictDialog` дар дохили диалоги ҲАМОН амал render мешавад
 * (масалан «Таъини масъул»), бинобар ин филтри `hasText` ҲАРДУ-ро мутобиқат
 * мекард — диалоги берунӣ низ ҳамон матнро дар зермаҷмӯи худ дорад — ва санҷиш
 * бо strict mode violation меафтод. Диалоги ихтилоф номи дастраси СОБИТ дорад
 * (`crm.errors.title`), ки аз матни бадан мустақил аст.
 */
export async function expectVersionConflictDialog(page: Page): Promise<Locator> {
  const dialog = page
    .getByRole("dialog", { name: tg("crm.errors.title") })
    .filter({ hasText: TG_CRM.staleVersion });
  await expect(dialog).toBeVisible();
  return dialog;
}

/**
 * Идоракунӣ бо клавиатура: `Tab` то расидан ба унсури интизорӣ.
 *
 * Ҳадди қадамҳо маҳдуд аст, то ҳангоми регрессия тест ба ҳалқаи беохир наафтад.
 */
export async function tabUntilFocused(page: Page, target: Locator, limit = 40): Promise<void> {
  for (let step = 0; step < limit; step += 1) {
    if (await target.evaluate((node) => node === document.activeElement)) return;
    await page.keyboard.press("Tab");
  }
  throw new Error(`Унсур пас аз ${limit} пахши Tab фокус нагирифт`);
}

// --- навъҳои ҲАДДИ АҚАЛ (маҷмӯа қуттии сиёҳ мемонад) -------------------------
//
// ЧАРО ТАКРОР МЕШАВАНД: маҷмӯа стеки ҶОБАҶОШУДАро аз берун месанҷад. Агар ин
// ҷо `@buildhub/types` ворид карда шавад, тестҳо ба сохти дохилии monorepo
// вобаста мешаванд. Танҳо ҳамон майдонҳо тавсиф мешаванд, ки истифода мегарданд.

export interface CrmVersioned {
  id: string;
  row_version: number;
}

export interface CrmContactRow extends CrmVersioned {
  contact_type: string;
  display_name: string;
  first_name: string;
  last_name: string;
  primary_phone: string;
  /**
   * Телефони дуюм.
   *
   * Барои сенарияҳои дубликат ҲАЛКУНАНДА аст: `uq_crm_contact_company_phone`
   * танҳо `primary_phone`-ро ягона нигоҳ медорад, дар ҳоле ки `find_duplicates`
   * ҳам `secondary_phone`-ро месанҷад. Маҳз ҳамин ҷуфт («якум — асосӣ, дуюм —
   * иловагӣ») ягона ҷуфти дубликатест, ки база иҷозат медиҳад.
   */
  secondary_phone: string;
  email: string;
  /**
   * Маркери устувори маълумоти demo — ТАНҲО дар тафсилот.
   *
   * `ContactListSerializer` онро намедиҳад (ва телефон/почтаро НИҚОБ мекунад),
   * бинобар ин ҷустуҷӯи маркер аз рӯи сатри РӮЙХАТ ҳеҷ гоҳ кор намекард.
   * `contactByMarker` барои ҳамин тафсилотро мегирад.
   */
  document_reference?: string;
  is_active: boolean;
  assigned_to: string | null;
  /** `null` = сатр дар бойгонӣ НЕСТ (муттаҳидсозӣ манбаъро бойгонӣ мекунад). */
  archived_at: string | null;
}

export interface CrmLeadRow extends CrmVersioned {
  contact: string;
  title: string;
  status: string;
  priority: string;
  temperature: string;
  assigned_to: string | null;
  source: string | null;
  /**
   * Маркери устувори demo — ТАНҲО дар тафсилот.
   *
   * `LeadListSerializer` онро намедиҳад (сатри ҷадвал маркери маъмуриро нишон
   * намедиҳад), бинобар ин `leadByMarker` тафсилотро мегирад.
   */
  campaign_reference?: string;
  /** Танҳо дар РӮЙХАТ (`LeadListSerializer`). */
  contact_name?: string;
  assigned_to_name?: string;
  source_name?: string;
}

/**
 * Deal.
 *
 * *** ЧАРО ЧАНД МАЙДОН ИХТИЁРӢ АСТ ***
 * Рӯйхат ва тафсилот ДУ маҷмӯи ГУНОГУНи майдон медиҳанд ва ин қасдан аст:
 *   * `OpportunityListSerializer` — `stage_code`, `stage_name`, `contact_name`,
 *     `primary_unit_number` (сатри ҷадвал бояд бе дархости иловагӣ хонда шавад);
 *   * `OpportunitySerializer` (тафсилот, ва ҳамон чизе, ки `convert`
 *     бармегардонад) — `external_reference`, вале НЕ коди марҳила: он ҷо танҳо
 *     `stage`-и ХОМ ҳаст.
 * Тавсифи қаблӣ ҳамаро ҳатмӣ мешумурд, бинобар ин `deal.stage_code` баъди
 * `convert` хомӯшона `undefined` мешуд. Барои коди марҳила `CrmApi.stageCodeOf`
 * истифода мешавад — он ҳамон луғатеро мехонад, ки худи саҳифа мехонад.
 */
export interface CrmOpportunityRow extends CrmVersioned {
  lead: string | null;
  contact: string;
  title: string;
  stage: string;
  status: string;
  primary_unit: string | null;
  /** Танҳо дар РӮЙХАТ. */
  stage_code?: string;
  stage_name?: string;
  contact_name?: string;
  primary_unit_number?: string;
  /** Танҳо дар ТАФСИЛОТ. */
  external_reference?: string;
}

export interface CrmInterestRow extends CrmVersioned {
  contact: string;
  unit: string;
  unit_number: string;
  opportunity: string | null;
  interest_level: string;
  is_primary: boolean;
  is_active: boolean;
}

export interface CrmShowingRow extends CrmVersioned {
  contact: string;
  unit: string;
  unit_number: string;
  status: string;
  scheduled_start: string;
  scheduled_end: string;
  agent_comment: string;
}

export interface CrmActivityRow extends CrmVersioned {
  activity_type: string;
  subject: string;
  status: string;
  /** Танҳо дар тафсилот (`ActivitySerializer`). */
  external_reference?: string;
}

export interface CrmReservationRow extends CrmVersioned {
  reservation_number: string;
  unit: string;
  unit_number: string;
  contact: string;
  contact_name: string;
  status: string;
  hold_expires_at: string | null;
}

export interface CrmDictionaryRow {
  id: string;
  code: string;
  name: string;
  is_active: boolean;
}

export interface CrmTimelineEvent {
  event_type: string;
  occurred_at: string;
  summary: string;
  subject: { type: string; id: string };
  actor: { id: string; display_name: string } | null;
}

export interface CrmAllowedActionsRow {
  status: string;
  row_version: number;
  actions: string[];
}

export interface CrmMatchedUnit {
  unit: { id: string; number: string; status: string };
  score: number;
  can_create_interest: boolean;
  can_create_hold: boolean;
}

export interface CrmMatchResponse {
  count: number;
  page: number;
  page_size: number;
  num_pages: number;
  results: CrmMatchedUnit[];
}

export interface CrmUnitRow extends CrmVersioned {
  project: string;
  building: string;
  number: string;
  status: string;
  base_price: string | null;
}

export interface CrmMembershipRow {
  id: string;
  user: { id: string; email: string; full_name: string };
  status: string;
}

/**
 * Job-и воридот — АЙНАН майдонҳои `CRMImportJobSerializer`.
 *
 * Тавсифи қаблӣ `valid_rows`/`invalid_rows`/`created_rows`-ро эълон мекард, ки
 * дар API УМУМАН нестанд: ҳар се `undefined` мешуданд ва санҷиш бо
 * «received value must be a number» меафтод. Номҳои воқеӣ: `created`,
 * `skipped`, `failed`, `processed_rows`.
 */
export interface CrmImportJobRow {
  id: string;
  status: string;
  target: string;
  total_rows: number;
  processed_rows: number;
  created: number;
  updated: number;
  skipped: number;
  failed: number;
  /** Танҳо дар тафсилот: 10 сатри аввал + харитаи пешниҳодшуда. */
  preview?: {
    headers: string[];
    rows: Record<string, string>[];
    total_rows: number;
    suggested_mapping: { columns: Record<string, string> };
    duplicates: { analyzed: boolean; reason?: string };
  };
}

export interface CrmExportJobRow {
  id: string;
  status: string;
  target: string;
  format: string;
  result_filename: string | null;
}

/**
 * Коди хато аз БАДАНИ хоми ҷавоб (лифофаи `{"error":{code,...}}`).
 *
 * Барои ҷавобҳое лозим аст, ки тест онҳоро аз худи БРАУЗЕР гирифт
 * (`crmMutation`), на аз клиенти API.
 */
export function crmErrorCodeOf(body: string): string | null {
  try {
    const parsed: unknown = JSON.parse(body);
    if (parsed === null || typeof parsed !== "object") return null;
    const envelope = (parsed as Record<string, unknown>)["error"];
    if (envelope === null || typeof envelope !== "object") return null;
    const code = (envelope as Record<string, unknown>)["code"];
    return typeof code === "string" ? code : null;
  } catch {
    return null;
  }
}

/**
 * Як банди `details.missing`-и хатои `missing_stage_requirements`.
 *
 * Айнан ҳамон сохте, ки `services_opportunities._missing_for_*` месозад ва
 * `StageRequirementList` онро ба корбар нишон медиҳад.
 */
export interface CrmStageRequirement {
  requirement: string;
  message: string;
}

/** Ҷавоби хом — барои сенарияҳое, ки маҳз ХАТОи API-ро интизоранд. */
export interface RawResponse {
  status: number;
  ok: boolean;
  text: string;
  json: Record<string, unknown> | null;
}

export type QueryValue = string | number | boolean;

/** Ҳадди кӯшишҳо ҳангоми `rate_limited` — ниг. шарҳи `CrmApi.raw`. */
const THROTTLE_ATTEMPTS = 6;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * Таъхири тавсияшудаи худи сервер (`details.retry_after`, сония).
 *
 * Агар лифофа онро надиҳад, як сония гирифта мешавад — тирезаи throttle дар
 * DRF дақиқавӣ аст ва интизории кӯтоҳ ба навбати нав мебарад.
 */
function retryAfterMs(response: RawResponse): number {
  const envelope = response.json?.["error"];
  const details =
    envelope !== null && typeof envelope === "object"
      ? (envelope as Record<string, unknown>)["details"]
      : null;
  const hinted =
    details !== null && typeof details === "object"
      ? (details as Record<string, unknown>)["retry_after"]
      : null;
  const seconds = typeof hinted === "number" && hinted > 0 ? hinted : 1;
  return seconds * 1000 + 250;
}

function withQuery(path: string, params?: Record<string, QueryValue | undefined>): string {
  if (!params) return path;
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") search.set(key, String(value));
  }
  const qs = search.toString();
  return qs ? `${path}?${qs}` : path;
}

/** Идентификатори кӯтоҳи такрорнашаванда барои маълумоти тестӣ. */
export function e2eSuffix(prefix: string): string {
  const stamp = Date.now().toString(36).toUpperCase();
  const noise = Math.floor(Math.random() * 46656)
    .toString(36)
    .toUpperCase()
    .padStart(3, "0");
  return `${prefix}-${stamp}${noise}`;
}

/** Ҳисобкунаки дохилии рақами телефон — ягонагӣ ДАР ДОХИЛИ як иҷро. */
let phoneSerial = Math.floor(Math.random() * 100);

/**
 * Телефони ягонаи тестӣ дар диапазони demo.
 *
 * Ягонагии телефон дар доираи ширкат ҳатмист (`duplicate_contact`), бинобар ин
 * ҳар даъват рақами дигар медиҳад. Префикс ҳамонест, ки sid истифода мебарад —
 * ҳеҷ рақами воқеӣ сохта намешавад.
 *
 * *** ЧАРО ҲАМИН СОХТ ***
 * Варианти қаблӣ `Date.now() % 100` + 4 рақами тасодуфӣ + `"00"`-и собит буд:
 * ҳамагӣ 10^6 варианти имконпазир ва аз он ҳам камтар, зеро `Date.now() % 100`
 * дар як иҷро амалан якхела мемонад. Контактҳои иҷроҳои ҚАБЛӢ дар пойгоҳ
 * мемонанд (муттаҳидсозӣ сатрро БОЙГОНӢ мекунад, на ҳазф — ва телефони ягона
 * дар сатри бойгонӣ низ банд мемонад), бинобар ин бархӯрд ҷамъ мешуд ва тест
 * бо `409 duplicate_contact` дар ҚАДАМИ ТАЙЁРӢ меафтод — камбудие, ки ба
 * сенария ҳеҷ рабте надорад.
 *
 * Акнун ҳамаи 8 рақами боқимонда кор мекунанд: блоки `10..99` (блоки
 * `0000xxxx`-и худи sid ҳеҷ гоҳ гирифта намешавад), 4 рақами тасодуфӣ ва
 * ҳисобкунак — 9·10^7 варианти имконпазир ва ягонагии КАФОЛАТНОК барои 100
 * даъвати пайдарпайи як иҷро.
 */
export function e2ePhone(): string {
  const block = 10 + Math.floor(Math.random() * 90);
  const noise = String(Math.floor(Math.random() * 10_000)).padStart(4, "0");
  phoneSerial = (phoneSerial + 1) % 100;
  const serial = String(phoneSerial).padStart(2, "0");
  return `+9929${block}${noise}${serial}`;
}

/** Почтаи ягонаи тестӣ дар домени RFC 6761. */
export function e2eEmail(): string {
  return `e2e.${Date.now().toString(36)}.${Math.floor(Math.random() * 4096).toString(36)}${DEMO.emailDomain}`;
}

/** ISO-и вақт бо иловаи соатҳо — барои `scheduled_start`/`scheduled_end`. */
export function isoInHours(hours: number): string {
  return new Date(Date.now() + hours * 3_600_000).toISOString();
}

// --- клиенти API-и CRM --------------------------------------------------------

/**
 * Клиенти CRM бо сессияи ҶУДОГОНА.
 *
 * Он ҳеҷ гоҳ cookie-и браузерро истифода намебарад: ҳамаи дархостҳо бо
 * `Authorization: Bearer` ва `X-Company-ID` мераванд, бинобар ин сессияи
 * саҳифаи тестшаванда даст нахӯрда мемонад (токени `refresh` ГАРДИШ мекунад ва
 * такрор истифода шуданаш тамоми оилаи токенҳоро бекор мекард).
 */
export class CrmApi {
  private readonly createdContacts: string[] = [];
  private readonly createdLeads: string[] = [];
  private readonly createdShowings: string[] = [];
  private readonly createdActivities: string[] = [];
  private readonly createdReservations: string[] = [];
  private readonly createdInterests: string[] = [];
  /** Ваъдаи луғати марҳилаҳо — ниг. `dealStages()`. */
  private dealStagesCache: Promise<CrmDictionaryRow[]> | null = null;

  private constructor(
    private readonly request: APIRequestContext,
    private currentSession: Session
  ) {}

  /** Сессияи ҷорӣ — баъди навсозии токен низ ҳамеша тоза аст. */
  get session(): Session {
    return this.currentSession;
  }

  static async connect(request: APIRequestContext): Promise<CrmApi> {
    return new CrmApi(request, await apiLogin(request));
  }

  private headers(): Record<string, string> {
    return {
      Authorization: `Bearer ${this.currentSession.access}`,
      "X-Company-ID": this.currentSession.companyId,
      "Content-Type": "application/json",
    };
  }

  /**
   * Дархости ХОМ — ҳеҷ гоҳ намеафтад, ҳатто ҳангоми 4xx/5xx.
   *
   * *** ЧАРО 429 ТАКРОР МЕШАВАД ***
   * `THROTTLE_CRM_READ` (пешфарз `240/min`) ба КОРБАР баста аст, ва дар як
   * иҷрои E2E ҳам саҳифаи браузер ва ҳам ин клиент ҳамон корбари demo-ро
   * истифода мебаранд. Дар маҷмӯаи пурра ҷамъи онҳо баъзан аз ҳадди дақиқа
   * мебарояд ва як тести тасодуфӣ бо `rate_limited` меафтад — камбудие, ки ба
   * сенария ҳеҷ рабте надорад ва ҳар бор ҷои дигарро мезанад.
   *
   * Ин ҳамон қоидаест, ки `apiLogin` барои `THROTTLE_LOGIN` аллакай дорад:
   * 429 хатои МАҲСУЛОТ нест, балки дархости РАДШУДА пеш аз коркард — такрори он
   * ҳеҷ чизро дубора намесозад. Таъхир аз худи ҷавоб гирифта мешавад
   * (`details.retry_after`), на тахмин карда мешавад.
   */
  async raw(
    method: "GET" | "POST" | "PATCH" | "DELETE",
    path: string,
    data?: Record<string, unknown>
  ): Promise<RawResponse> {
    let renewed = false;
    for (let attempt = 1; ; attempt += 1) {
      const response = await this.send(method, path, data);
      // *** ЧАРО ТОКЕН АЗ НАВ ГИРИФТА МЕШАВАД ***
      // `crmApi` ба WORKER баста аст ва ЯК бор ворид мешавад, вале токени
      // дастрасӣ ҳамагӣ 15 дақиқа умр дорад. Дар мошини зуд тамоми маҷмӯа ба
      // ин муддат ҷойгир мешавад ва мушкилӣ ҳеҷ гоҳ дида намешавад; дар
      // runner-и суст (CI, `E2E_CPU_THROTTLE=20`) маҷмӯа 25 дақиқа кор
      // мекунад ва дархостҳо аз ним роҳ бо `token_expired` меафтоданд — ҷои
      // афтиш аз СУРЪАТИ мошин вобаста буд, на аз сенария.
      // Ин хатои маҳсулот НЕСТ: сервер комилан дуруст токени кӯҳнаро рад
      // мекунад. Танҳо `token_expired` коркард мешавад ва танҳо ЯК бор — 401-и
      // дигар (масалан дархости бе токен, ки худи spec-ҳо месанҷанд) ба тест
      // бетағйир бармегардад.
      if (response.status === 401 && !renewed && CrmApi.isExpiredToken(response)) {
        renewed = true;
        this.currentSession = await apiLogin(this.request);
        continue;
      }
      if (response.status !== 429 || attempt >= THROTTLE_ATTEMPTS) return response;
      await sleep(retryAfterMs(response));
    }
  }

  /** 401 маҳз аз рӯи мӯҳлати токен (`details.reason === "token_expired"`). */
  private static isExpiredToken(response: RawResponse): boolean {
    const envelope = response.json?.["error"];
    if (envelope === null || typeof envelope !== "object") return false;
    const details = (envelope as Record<string, unknown>)["details"];
    if (details === null || typeof details !== "object") return false;
    return (details as Record<string, unknown>)["reason"] === "token_expired";
  }

  private async send(
    method: "GET" | "POST" | "PATCH" | "DELETE",
    path: string,
    data?: Record<string, unknown>
  ): Promise<RawResponse> {
    const options = { headers: this.headers(), ...(data === undefined ? {} : { data }) };
    const response =
      method === "GET"
        ? await this.request.get(path, options)
        : method === "POST"
          ? await this.request.post(path, options)
          : method === "PATCH"
            ? await this.request.patch(path, options)
            : await this.request.delete(path, options);
    const text = await response.text();
    let json: Record<string, unknown> | null = null;
    try {
      const parsed: unknown = JSON.parse(text);
      if (parsed !== null && typeof parsed === "object") {
        json = parsed as Record<string, unknown>;
      }
    } catch {
      /* ҷавоб JSON нест — матни хом мемонад */
    }
    return { status: response.status(), ok: response.ok(), text, json };
  }

  async get<T>(path: string, params?: Record<string, QueryValue | undefined>): Promise<T> {
    const response = await this.raw("GET", withQuery(path, params));
    if (!response.ok) throw new Error(`GET ${path} -> ${response.status} ${response.text}`);
    return JSON.parse(response.text) as T;
  }

  async post<T>(path: string, data: Record<string, unknown>): Promise<T> {
    const response = await this.raw("POST", path, data);
    if (!response.ok) throw new Error(`POST ${path} -> ${response.status} ${response.text}`);
    return JSON.parse(response.text) as T;
  }

  async patch<T>(path: string, data: Record<string, unknown>): Promise<T> {
    const response = await this.raw("PATCH", path, data);
    if (!response.ok) throw new Error(`PATCH ${path} -> ${response.status} ${response.text}`);
    return JSON.parse(response.text) as T;
  }

  /** Коди хатои лифофаи стандартӣ (`{"error":{code,...}}`). */
  static errorCode(response: RawResponse): string | null {
    const envelope = response.json?.["error"];
    if (envelope === null || typeof envelope !== "object") return null;
    const code = (envelope as Record<string, unknown>)["code"];
    return typeof code === "string" ? code : null;
  }

  /**
   * Як майдони `error.details` ҳамчун сатр.
   *
   * `details` барои ҳар коди хато сохти ХУДРО дорад, бинобар ин ин ҷо ҳеҷ
   * тавсифи умумӣ сохта намешавад: тест маҳз он калидеро мепурсад, ки ба
   * сенария лозим аст, ва набудани он `null` медиҳад — на `undefined`-и хомӯш.
   */
  static errorDetail(response: RawResponse, key: string): string | null {
    const envelope = response.json?.["error"];
    if (envelope === null || typeof envelope !== "object") return null;
    const details = (envelope as Record<string, unknown>)["details"];
    if (details === null || typeof details !== "object") return null;
    const value = (details as Record<string, unknown>)[key];
    return typeof value === "string" ? value : null;
  }

  /**
   * `details.missing`-и хатои `missing_stage_requirements`.
   *
   * Маҳз ин рӯйхат ба корбар мегӯяд, ки чӣ кор бояд кунад; санҷиши танҳо коди
   * статус камбудии «сервер рад кард, вале сабабро нагуфт»-ро намебинад.
   */
  static missingRequirements(response: RawResponse): CrmStageRequirement[] {
    const envelope = response.json?.["error"];
    if (envelope === null || typeof envelope !== "object") return [];
    const details = (envelope as Record<string, unknown>)["details"];
    if (details === null || typeof details !== "object") return [];
    const missing = (details as Record<string, unknown>)["missing"];
    if (!Array.isArray(missing)) return [];
    return missing.flatMap((item): CrmStageRequirement[] => {
      if (item === null || typeof item !== "object") return [];
      const row = item as Record<string, unknown>;
      const requirement = row["requirement"];
      const message = row["message"];
      if (typeof requirement !== "string" || typeof message !== "string") return [];
      return [{ requirement, message }];
    });
  }

  // --- луғатҳо ва мета ------------------------------------------------------

  metaEnums(): Promise<Record<string, unknown>> {
    return this.get<Record<string, unknown>>(`${CRM_API}/meta/enums/`);
  }

  /**
   * Луғати марҳилаҳои deal — ЯК БОР барои тамоми worker.
   *
   * *** ЧАРО КЭШ ***
   * Луғат дар давоми иҷро тағйир НАМЕЁБАД (ҳеҷ spec марҳила намесозад ва
   * намебандад), вале `dealStage()` ва `stageCodeOf()` онро дар ҳар даъват аз
   * нав мепурсиданд — танҳо як тести қубур ҳафт дархости якхела медод. Ин
   * дархостҳо ба ҳамон ҳадди `THROTTLE_CRM_READ` мезананд, ки саҳифаи браузер
   * низ аз он истифода мебарад, ва маҷмӯаро ба `rate_limited`-и тасодуфӣ
   * наздик мекарданд.
   */
  async dealStages(): Promise<CrmDictionaryRow[]> {
    const cached = this.dealStagesCache;
    if (cached !== null) return cached;
    const pending = this.get<Paginated<CrmDictionaryRow>>(`${CRM_API}/deal-stages/`, {
      page_size: 100,
    }).then((page) => page.results);
    this.dealStagesCache = pending;
    return pending;
  }

  async leadSources(): Promise<CrmDictionaryRow[]> {
    const page = await this.get<Paginated<CrmDictionaryRow>>(`${CRM_API}/lead-sources/`, {
      page_size: 100,
    });
    return page.results;
  }

  async activityTypes(): Promise<CrmDictionaryRow[]> {
    const page = await this.get<Paginated<CrmDictionaryRow>>(`${CRM_API}/activity-types/`, {
      page_size: 100,
    });
    return page.results;
  }

  async salesTeams(): Promise<CrmDictionaryRow[]> {
    const page = await this.get<Paginated<CrmDictionaryRow>>(`${CRM_API}/sales-teams/`, {
      page_size: 100,
    });
    return page.results;
  }

  /** Марҳилаи deal аз рӯи коди системавӣ (`unit_selection`, `showing` ...). */
  async dealStage(code: string): Promise<CrmDictionaryRow> {
    const stage = (await this.dealStages()).find((row) => row.code === code);
    if (stage === undefined) throw new Error(`Марҳилаи deal бо коди «${code}» ёфт нашуд`);
    return stage;
  }

  // --- корбарони ширкат -----------------------------------------------------

  /** Аъзои фаъоли ширкат — барои `assigned_to`. */
  async members(): Promise<CrmMembershipRow[]> {
    const page = await this.get<Paginated<CrmMembershipRow>>(`${API}/memberships/`, {
      page_size: 50,
    });
    return page.results.filter((row) => row.status === "active");
  }

  /** Аввалин узви фаъол — иҷрокунандаи детерминистӣ барои таъинот. */
  async firstMemberUserId(): Promise<string> {
    const member = (await this.members())[0];
    if (member === undefined) throw new Error("Ширкати demo узви фаъол надорад");
    return member.user.id;
  }

  // --- инвентар (Phase 2) ---------------------------------------------------

  async units(params?: Record<string, QueryValue | undefined>): Promise<Paginated<CrmUnitRow>> {
    return this.get<Paginated<CrmUnitRow>>(`${UNITS_API}/`, params);
  }

  async unit(id: string): Promise<CrmUnitRow> {
    return this.get<CrmUnitRow>(`${UNITS_API}/${id}/`);
  }

  /**
   * Объекти ДАСТРАС барои банд/таваҷҷуҳ/намоиш.
   *
   * `skip` имкон медиҳад, ки ду тест ду объекти ГУНОГУН гиранд — вагарна
   * инварианти «як объект — як банди фаъол» онҳоро ба ҳам мезад.
   */
  async availableUnit(skip = 0): Promise<CrmUnitRow> {
    const page = await this.units({ status: "available", page_size: 20, ordering: "number" });
    const unit = page.results[skip];
    if (unit === undefined) {
      throw new Error(`Маълумоти demo камтар аз ${skip + 1} объекти «available» дорад`);
    }
    return unit;
  }

  // --- контактҳо ------------------------------------------------------------

  contacts(params?: Record<string, QueryValue | undefined>): Promise<Paginated<CrmContactRow>> {
    return this.get<Paginated<CrmContactRow>>(`${CRM_API}/contacts/`, params);
  }

  contact(id: string): Promise<CrmContactRow> {
    return this.get<CrmContactRow>(`${CRM_API}/contacts/${id}/`);
  }

  /**
   * Контакти demo аз рӯи маркери устувори `document_reference`.
   *
   * *** ЧАРО ДУ ДАРХОСТ ***
   * `ContactListSerializer` `document_reference`-ро УМУМАН намедиҳад (ва
   * телефон/почтаро ниқоб мекунад — `+992•••••0015`), бинобар ин муқоиса аз рӯи
   * сатри рӯйхат ҳамеша `undefined === marker` мешуд ва ҳамаи тестҳои маркер бо
   * «sid иҷро шудааст?» меафтоданд, ҳарчанд маълумот дар ҷояш буд. Маркер маҳз
   * дар ТАФСИЛОТ аст, пас ҷустуҷӯ номзадҳоро медиҳад ва тафсилот тасдиқ мекунад.
   */
  async contactByMarker(marker: string): Promise<CrmContactRow> {
    const page = await this.contacts({ search: marker, page_size: 10 });
    for (const candidate of page.results) {
      const row = await this.contact(candidate.id);
      if (row.document_reference === marker) return row;
    }
    throw new Error(`Контакти demo «${marker}» ёфт нашуд — sid иҷро шудааст?`);
  }

  async createContact(overrides: Record<string, unknown> = {}): Promise<CrmContactRow> {
    const created = await this.post<CrmContactRow>(`${CRM_API}/contacts/`, {
      contact_type: "person",
      first_name: "E2E",
      last_name: e2eSuffix("Тест"),
      primary_phone: e2ePhone(),
      email: e2eEmail(),
      personal_data_consent: true,
      ...overrides,
    });
    this.createdContacts.push(created.id);
    return created;
  }

  /** Контакти тавассути UI сохташударо барои тозакунӣ қайд мекунад. */
  trackContact(id: string): void {
    this.createdContacts.push(id);
  }

  duplicates(id: string): Promise<Paginated<CrmContactRow>> {
    return this.get<Paginated<CrmContactRow>>(`${CRM_API}/contacts/${id}/duplicates/`);
  }

  // --- lead -----------------------------------------------------------------

  leads(params?: Record<string, QueryValue | undefined>): Promise<Paginated<CrmLeadRow>> {
    return this.get<Paginated<CrmLeadRow>>(`${CRM_API}/leads/`, params);
  }

  lead(id: string): Promise<CrmLeadRow> {
    return this.get<CrmLeadRow>(`${CRM_API}/leads/${id}/`);
  }

  /** Lead-и demo аз рӯи маркери устувори `campaign_reference` (ниг. `contactByMarker`). */
  async leadByMarker(marker: string): Promise<CrmLeadRow> {
    const page = await this.leads({ search: marker, page_size: 10 });
    for (const candidate of page.results) {
      const row = await this.lead(candidate.id);
      if (row.campaign_reference === marker) return row;
    }
    throw new Error(`Lead-и demo «${marker}» ёфт нашуд — sid иҷро шудааст?`);
  }

  async createLead(overrides: Record<string, unknown> = {}): Promise<CrmLeadRow> {
    const contactId = overrides["contact"] ?? (await this.createContact()).id;
    const created = await this.post<CrmLeadRow>(`${CRM_API}/leads/`, {
      contact: contactId,
      title: e2eSuffix("E2E lead"),
      priority: "normal",
      temperature: "warm",
      currency: "TJS",
      ...overrides,
    });
    this.createdLeads.push(created.id);
    return created;
  }

  trackLead(id: string): void {
    this.createdLeads.push(id);
  }

  leadAllowedActions(id: string): Promise<CrmAllowedActionsRow> {
    return this.get<CrmAllowedActionsRow>(`${CRM_API}/leads/${id}/allowed-actions/`);
  }

  /**
   * Масъулро таъин мекунад ва `row_version`-ро БОЛО МЕБАРАД.
   *
   * Маҳз ҳамин роҳ барои сохтани ихтилофи воқеии 409 истифода мешавад:
   * `new -> assigned` дар худи service ба таври худкор иҷро мешавад.
   */
  async assignLead(id: string, userId: string, expectedVersion: number): Promise<CrmLeadRow> {
    return this.post<CrmLeadRow>(`${CRM_API}/leads/${id}/assign/`, {
      assigned_to: userId,
      reason: "e2e: assign",
      expected_version: expectedVersion,
    });
  }

  changeLeadStatus(
    id: string,
    toStatus: string,
    expectedVersion: number,
    reason = "e2e: status"
  ): Promise<CrmLeadRow> {
    return this.post<CrmLeadRow>(`${CRM_API}/leads/${id}/change-status/`, {
      to_status: toStatus,
      reason,
      expected_version: expectedVersion,
    });
  }

  /**
   * Lead -> deal.
   *
   * *** ЧАРО ЛИФОФА КУШОДА МЕШАВАД ***
   * `POST /leads/{id}/convert/` НЕ сатри deal, балки
   * `{created, lead, opportunity}` бармегардонад (ниг. `views_leads.convert`).
   * Пештар ҳамон лифофа ҳамчун deal бармегашт: `deal.id` `undefined` буд ва аз
   * он се spec якбора меафтоданд — `?opportunity=undefined` филтрро хомӯшона
   * гум мекард (89 сатр ба ҷои 0), `/opportunities/undefined/change-stage/`
   * 404 медод ва `deal.stage_code` ҳеҷ гоҳ вуҷуд надошт.
   */
  async convertLead(
    id: string,
    expectedVersion: number,
    body: Record<string, unknown> = {}
  ): Promise<CrmOpportunityRow> {
    const envelope = await this.post<{ opportunity: CrmOpportunityRow }>(
      `${CRM_API}/leads/${id}/convert/`,
      { expected_version: expectedVersion, ...body }
    );
    return envelope.opportunity;
  }

  matchUnits(id: string, body: Record<string, unknown> = {}): Promise<CrmMatchResponse> {
    return this.post<CrmMatchResponse>(`${CRM_API}/leads/${id}/match-units/`, body);
  }

  /**
   * Lead-и ТОЗА то ҳолати `qualified` мебарад.
   *
   * Роҳи гузариш аз худи backend меояд (`new -> assigned -> contacted ->
   * qualified`) ва ҳеҷ ҷо дар frontend такрор намешавад.
   */
  async createQualifiedLead(): Promise<CrmLeadRow> {
    const userId = await this.firstMemberUserId();
    let lead = await this.createLead();
    lead = await this.assignLead(lead.id, userId, lead.row_version);
    lead = await this.changeLeadStatus(lead.id, "contacted", lead.row_version);
    lead = await this.changeLeadStatus(lead.id, "qualified", lead.row_version);
    return lead;
  }

  // --- deal -----------------------------------------------------------------

  opportunities(
    params?: Record<string, QueryValue | undefined>
  ): Promise<Paginated<CrmOpportunityRow>> {
    return this.get<Paginated<CrmOpportunityRow>>(`${CRM_API}/opportunities/`, params);
  }

  opportunity(id: string): Promise<CrmOpportunityRow> {
    return this.get<CrmOpportunityRow>(`${CRM_API}/opportunities/${id}/`);
  }

  /** Deal-и demo аз рӯи `external_reference` (ниг. `contactByMarker`). */
  async opportunityByMarker(marker: string): Promise<CrmOpportunityRow> {
    const page = await this.opportunities({ search: marker, page_size: 10 });
    for (const candidate of page.results) {
      const row = await this.opportunity(candidate.id);
      if (row.external_reference === marker) return row;
    }
    throw new Error(`Deal-и demo «${marker}» ёфт нашуд — sid иҷро шудааст?`);
  }

  /**
   * Коди марҳилаи deal (`new`, `qualified` ...) аз ID-и он.
   *
   * `OpportunitySerializer` танҳо `stage`-и хом медиҳад — код дар луғат аст,
   * маҳз ҳамон тавре ки худи саҳифа онро мехонад.
   */
  async stageCodeOf(opportunity: CrmOpportunityRow): Promise<string> {
    const stage = (await this.dealStages()).find((row) => row.id === opportunity.stage);
    if (stage === undefined) {
      throw new Error(`Марҳилаи «${opportunity.stage}» дар луғати deal-stages нест`);
    }
    return stage.code;
  }

  changeStage(
    id: string,
    stageId: string,
    expectedVersion: number,
    reason = "e2e: stage"
  ): Promise<CrmOpportunityRow> {
    return this.post<CrmOpportunityRow>(`${CRM_API}/opportunities/${id}/change-stage/`, {
      to_stage: stageId,
      reason,
      expected_version: expectedVersion,
    });
  }

  opportunityAllowedActions(id: string): Promise<CrmAllowedActionsRow> {
    return this.get<CrmAllowedActionsRow>(`${CRM_API}/opportunities/${id}/allowed-actions/`);
  }

  // --- таваҷҷуҳ ба объект ---------------------------------------------------

  interests(params?: Record<string, QueryValue | undefined>): Promise<Paginated<CrmInterestRow>> {
    return this.get<Paginated<CrmInterestRow>>(`${CRM_API}/unit-interests/`, params);
  }

  async createInterest(body: Record<string, unknown>): Promise<CrmInterestRow> {
    // Ҷавоби `POST` сатр + огоҳиҳо аст; худи сатр дар калиди ҳамном меистад.
    const created = await this.post<CrmInterestRow & { unit_interest?: CrmInterestRow }>(
      `${CRM_API}/unit-interests/`,
      body
    );
    const row = created.unit_interest ?? created;
    this.createdInterests.push(row.id);
    return row;
  }

  trackInterest(id: string): void {
    this.createdInterests.push(id);
  }

  makeInterestPrimary(id: string, expectedVersion: number): Promise<CrmInterestRow> {
    return this.post<CrmInterestRow>(`${CRM_API}/unit-interests/${id}/make-primary/`, {
      reason: "e2e: primary",
      expected_version: expectedVersion,
    });
  }

  // --- намоиш ---------------------------------------------------------------

  showings(params?: Record<string, QueryValue | undefined>): Promise<Paginated<CrmShowingRow>> {
    return this.get<Paginated<CrmShowingRow>>(`${CRM_API}/showings/`, params);
  }

  showing(id: string): Promise<CrmShowingRow> {
    return this.get<CrmShowingRow>(`${CRM_API}/showings/${id}/`);
  }

  async createShowing(body: Record<string, unknown>): Promise<CrmShowingRow> {
    const created = await this.post<CrmShowingRow>(`${CRM_API}/showings/`, {
      scheduled_start: isoInHours(24),
      scheduled_end: isoInHours(25),
      ...body,
    });
    this.createdShowings.push(created.id);
    return created;
  }

  trackShowing(id: string): void {
    this.createdShowings.push(id);
  }

  confirmShowing(id: string, expectedVersion: number): Promise<CrmShowingRow> {
    return this.post<CrmShowingRow>(`${CRM_API}/showings/${id}/confirm/`, {
      reason: "e2e: confirm",
      expected_version: expectedVersion,
    });
  }

  completeShowing(id: string, expectedVersion: number, outcome: string): Promise<CrmShowingRow> {
    return this.post<CrmShowingRow>(`${CRM_API}/showings/${id}/complete/`, {
      outcome,
      expected_version: expectedVersion,
    });
  }

  // --- фаъолият -------------------------------------------------------------

  activities(params?: Record<string, QueryValue | undefined>): Promise<Paginated<CrmActivityRow>> {
    return this.get<Paginated<CrmActivityRow>>(`${CRM_API}/activities/`, params);
  }

  activity(id: string): Promise<CrmActivityRow> {
    return this.get<CrmActivityRow>(`${CRM_API}/activities/${id}/`);
  }

  async createActivity(body: Record<string, unknown>): Promise<CrmActivityRow> {
    const created = await this.post<CrmActivityRow>(`${CRM_API}/activities/`, body);
    this.createdActivities.push(created.id);
    return created;
  }

  trackActivity(id: string): void {
    this.createdActivities.push(id);
  }

  completeActivity(id: string, expectedVersion: number, outcome: string): Promise<CrmActivityRow> {
    return this.post<CrmActivityRow>(`${CRM_API}/activities/${id}/complete/`, {
      outcome,
      expected_version: expectedVersion,
    });
  }

  // --- банд -----------------------------------------------------------------

  reservations(
    params?: Record<string, QueryValue | undefined>
  ): Promise<Paginated<CrmReservationRow>> {
    return this.get<Paginated<CrmReservationRow>>(`${RESERVATIONS_API}/`, params);
  }

  reservation(id: string): Promise<CrmReservationRow> {
    return this.get<CrmReservationRow>(`${RESERVATIONS_API}/${id}/`);
  }

  async reservationByNumber(number: string): Promise<CrmReservationRow> {
    const page = await this.reservations({ search: number, page_size: 5 });
    const row = page.results.find((item) => item.reservation_number === number);
    if (row === undefined) {
      throw new Error(`Банди demo «${number}» ёфт нашуд — sid иҷро шудааст?`);
    }
    return row;
  }

  /**
   * Банди муваққатӣ (hold).
   *
   * `expected_version` ин ҷо версияи ОБЪЕКТ аст, на банд: банд ҳанӯз вуҷуд
   * надорад, вале объект метавонист дар зери пои клиент тағйир ёбад.
   */
  async createHold(body: {
    unit: string;
    contact: string;
    expected_version: number;
    [key: string]: unknown;
  }): Promise<CrmReservationRow> {
    const created = await this.post<CrmReservationRow>(`${RESERVATIONS_API}/holds/`, body);
    this.createdReservations.push(created.id);
    return created;
  }

  /** Кӯшиши ХОМИ hold — барои санҷиши ихтилофи банди дуюм (409). */
  rawHold(body: Record<string, unknown>): Promise<RawResponse> {
    return this.raw("POST", `${RESERVATIONS_API}/holds/`, body);
  }

  trackReservation(id: string): void {
    this.createdReservations.push(id);
  }

  confirmReservation(id: string, expectedVersion: number): Promise<CrmReservationRow> {
    return this.post<CrmReservationRow>(`${RESERVATIONS_API}/${id}/confirm/`, {
      reason: "e2e: confirm",
      expected_version: expectedVersion,
    });
  }

  reservationAllowedActions(id: string): Promise<CrmAllowedActionsRow> {
    return this.get<CrmAllowedActionsRow>(`${RESERVATIONS_API}/${id}/allowed-actions/`);
  }

  // --- лента ва таҳлил ------------------------------------------------------

  timeline(params?: Record<string, QueryValue | undefined>): Promise<Paginated<CrmTimelineEvent>> {
    return this.get<Paginated<CrmTimelineEvent>>(`${CRM_API}/timeline/`, params);
  }

  analyticsSummary(
    params?: Record<string, QueryValue | undefined>
  ): Promise<Record<string, unknown>> {
    return this.get<Record<string, unknown>>(`${CRM_API}/analytics/summary/`, params);
  }

  analyticsFunnel(
    params?: Record<string, QueryValue | undefined>
  ): Promise<Record<string, unknown>> {
    return this.get<Record<string, unknown>>(`${CRM_API}/analytics/funnel/`, params);
  }

  // --- воридот ва содирот ---------------------------------------------------

  importJob(id: string): Promise<CrmImportJobRow> {
    return this.get<CrmImportJobRow>(`${CRM_API}/imports/${id}/`);
  }

  exportJob(id: string): Promise<CrmExportJobRow> {
    return this.get<CrmExportJobRow>(`${CRM_API}/exports/${id}/`);
  }

  /**
   * Job-и export-ро то ҳолати ниҳоӣ интизор мешавад.
   *
   * `confirm`/`create` танҳо вазифаи Celery-ро ба навбат мегузорад, бинобар ин
   * poll лозим аст. Ҳеҷ `waitForTimeout`-и тахминӣ нест: ҳар давр ҲОЛАТИ
   * ВОҚЕИРО мепурсад ва ҳамин ки он ниҳоӣ шуд, интизорӣ қатъ мегардад.
   */
  async waitForExport(id: string, attempts = 40): Promise<CrmExportJobRow> {
    let last = await this.exportJob(id);
    for (let attempt = 0; attempt < attempts; attempt += 1) {
      if (["completed", "failed", "cancelled"].includes(last.status)) return last;
      await new Promise((resolve) => setTimeout(resolve, 500));
      last = await this.exportJob(id);
    }
    return last;
  }

  /**
   * Ҳамон poll барои job-и воридот.
   *
   * `completed_with_errors` низ ҳолати НИҲОӢ аст: як сатри нодуруст набояд
   * тамоми файлро «дар ҳоли коркард» нигоҳ дорад.
   */
  async waitForImport(id: string, attempts = 40): Promise<CrmImportJobRow> {
    const done = ["completed", "completed_with_errors", "failed", "cancelled", "expired"];
    let last = await this.importJob(id);
    for (let attempt = 0; attempt < attempts; attempt += 1) {
      if (done.includes(last.status)) return last;
      await new Promise((resolve) => setTimeout(resolve, 500));
      last = await this.importJob(id);
    }
    return last;
  }

  // --- тозакунӣ -------------------------------------------------------------

  /**
   * Ҳамаи объектҳои сохташуда пӯшида/бойгонӣ мешаванд.
   *
   * Тартиб муҳим аст: аввал банд озод мешавад (вагарна объект дар ҳолати
   * `reserved` мемонад ва тестҳои дигар объекти дастрас намеёбанд), баъд
   * намоиш ва фаъолият, ва дар охир lead ва контакт.
   *
   * Ҳар хато фурӯ бурда мешавад — тозакунӣ ҳеҷ гоҳ набояд тестро аз кор андозад.
   */
  async cleanup(): Promise<void> {
    for (const id of this.createdReservations) {
      await this.quiet(async () => {
        const row = await this.reservation(id);
        if (row.status === "cancelled" || row.status === "released") return;
        await this.raw("POST", `${RESERVATIONS_API}/${id}/release/`, {
          reason: "e2e cleanup",
          expected_version: row.row_version,
        });
      });
    }
    for (const id of this.createdShowings) {
      await this.quiet(async () => {
        const row = await this.showing(id);
        if (row.status !== "scheduled" && row.status !== "confirmed") return;
        await this.raw("POST", `${CRM_API}/showings/${id}/cancel/`, {
          reason: "e2e cleanup",
          expected_version: row.row_version,
        });
      });
    }
    for (const id of this.createdActivities) {
      await this.quiet(async () => {
        const row = await this.activity(id);
        if (row.status !== "planned" && row.status !== "in_progress") return;
        await this.raw("POST", `${CRM_API}/activities/${id}/cancel/`, {
          reason: "e2e cleanup",
          expected_version: row.row_version,
        });
      });
    }
    for (const id of this.createdInterests) {
      await this.quiet(async () => {
        const row = await this.get<CrmInterestRow>(`${CRM_API}/unit-interests/${id}/`);
        if (!row.is_active) return;
        await this.raw("POST", `${CRM_API}/unit-interests/${id}/reject/`, {
          reason: "e2e cleanup",
          expected_version: row.row_version,
        });
      });
    }
    for (const id of this.createdContacts) {
      await this.quiet(async () => {
        const row = await this.contact(id);
        if (!row.is_active) return;
        await this.raw("POST", `${CRM_API}/contacts/${id}/archive/`, {
          reason: "e2e cleanup",
          expected_version: row.row_version,
        });
      });
    }
  }

  private async quiet(action: () => Promise<unknown>): Promise<void> {
    try {
      await action();
    } catch {
      /* тозакунӣ ҳеҷ гоҳ набояд тестро аз кор андозад */
    }
  }
}

// --- фикстураҳо ---------------------------------------------------------------

export interface CrmWorkerFixtures {
  /** Клиенти CRM бо сессияи ҷудогона (маълумоти тестӣ, ихтилофи версия). */
  crmApi: CrmApi;
}

/**
 * `test`-и тамдидшуда.
 *
 * Ҳамаи фикстураҳои мавҷуда (`authedPage`, `session`, `backend`) кор мекунанд;
 * `crmApi` илова мешавад. Файли `fixtures.ts` ДАСТ НАХӮРДА мемонад.
 *
 * `crmApi` ба worker баста аст: як сессия барои ҳамаи тестҳои worker кифоя аст
 * ва ин ба маҳдудияти суръати `/auth/login/` (`THROTTLE_LOGIN`) фишор намеорад.
 */
export const test = base.extend<Record<never, never>, CrmWorkerFixtures>({
  crmApi: [
    async ({ playwright }, use, workerInfo) => {
      const request = await playwright.request.newContext({
        baseURL: workerInfo.project.use.baseURL,
      });
      const api = await CrmApi.connect(request);
      await use(api);
      await api.cleanup();
      await request.dispose();
    },
    { scope: "worker" },
  ],
});

export { expect } from "@playwright/test";
