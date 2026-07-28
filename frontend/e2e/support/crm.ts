// Ёридиҳандаҳои E2E-и бахши CRM (Phase 3).
//
// ЧАРО ФАЙЛИ ҶУДОГОНА. `helpers.ts`, `backend.ts`, `fixtures.ts` ва `text.ts`
// қарордоди Phase 2-ро мебаранд ва даҳҳо тести мавҷуда ба онҳо такя мекунанд.
// Ҳар чизи нави CRM маҳз ин ҷо меистад: ҳамон фикстураҳо ТАМДИД мешаванд
// (`base.extend`), на тағйир дода мешаванд.
//
// *** СЕ ҚОИДАИ ЛОКАТОР ***
// Дар лаҳзаи навиштани ин маҷмӯа namespace-ҳои i18n-и ДОМЕН (`crm.contacts.*`,
// `crm.leads.*` ва ғ.) ҳанӯз ХОЛӢ буданд — онҳоро agent-ҳои домен пур
// мекунанд. Бинобар ин ҳеҷ локатор ба матни домен такя НАМЕКУНАД. Танҳо се
// сарчашмаи устувор истифода мешавад:
//   1. РОҲ (`/crm/leads/<id>`) — аз реестри `features/crm/navigation.ts`;
//   2. МАТНИ УМУМӢ — `crm.common.*`, `crm.navigation.*`, `crm.errors.*`,
//      `crm.permissions.*`, `crm.files.*`, `crm.timeline.*` (ҳамаашон ПУРанд);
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

// --- матни намоён (ТАНҲО аз namespace-ҳои ПУРшуда) ---------------------------

/**
 * Тоҷикӣ — забони пешфарзи барнома.
 *
 * Ҳар сатр АЙНАН аз `packages/i18n/src/crm/*.ts` гирифта шудааст. Матни домен
 * (`crm.contacts.*` ва ғ.) ин ҷо ҚАСДАН нест: он вақти навиштани маҷмӯа ҳанӯз
 * вуҷуд надошт ва тахмин кардани он тестро сохта мекард.
 */
export const TG_CRM = {
  // crm.navigation.*
  crm: "CRM",
  sectionLabel: "Бахшҳои CRM",
  backToCrm: "Бозгашт ба CRM",
  navDashboard: "Асосӣ",
  navContacts: "Тамосҳо",
  navLeads: "Lead-ҳо",
  navOpportunities: "Deal-ҳо",
  navPipeline: "Ҷараёни фурӯш",
  navActivities: "Фаъолиятҳо",
  navCalendar: "Тақвим",
  navShowings: "Намоишҳо",
  navReservations: "Бандҳо",
  navAnalytics: "Таҳлил",
  navImport: "Воридот",
  navExports: "Содирот",
  navSettings: "Танзимоти CRM",
  navSettingsSources: "Сарчашмаҳои lead",
  navSettingsStages: "Марҳилаҳои deal",
  navSettingsTeams: "Дастаҳои фурӯш",
  groupWork: "Кор",
  groupInsights: "Таҳлил ва маълумот",
  groupSetup: "Танзим",

  // crm.common.*
  create: "Сохтан",
  save: "Нигоҳ доштан",
  cancel: "Бекор кардан",
  confirm: "Тасдиқ",
  apply: "Татбиқ",
  clear: "Тоза кардан",
  clearFilters: "Филтрҳоро тоза кардан",
  filters: "Филтрҳо",
  activeFilters: "Филтрҳои фаъол",
  search: "Ҷустуҷӯ",
  actions: "Амалҳо",
  loading: "Боркунӣ...",
  noResults: "Натиҷа ёфт нашуд",
  emptyTitle: "Ҳанӯз маълумот нест",
  errorTitle: "Маълумот бор нашуд",
  forbiddenTitle: "Дастрасӣ нест",
  notFoundTitle: "Ёфт нашуд",
  export: "Содирот",
  import: "Воридот",
  download: "Боргирӣ",
  next: "Баъдӣ",
  previous: "Қаблӣ",
  perPage: "Дар саҳифа",
  total: "Ҳамагӣ",
  reason: "Сабаб",
  unsavedChanges: "Дар ин саҳифа тағйироти нигоҳ надошта ҳаст.",
  leaveWithoutSaving: "Бе нигоҳ доштан баромадан",
  stayOnPage: "Дар саҳифа мондан",

  // crm.errors.*
  staleVersion:
    "Маълумот аз ҷониби корбари дигар тағйир ёфт. Саҳифаро нав кунед ва аз нав кӯшиш кунед.",
  reload: "Саҳифаро нав кардан",
  duplicateContact:
    "Контакт бо ҳамин телефон ё почта аллакай вуҷуд дорад. Контакти мавҷударо кушоед ё сохтанро маҷбуран тасдиқ кунед.",
  unitAlreadyReserved:
    "Объект аллакай банд шудааст. Банди фаъолро кушоед ё объекти дигарро интихоб кунед.",
  invalidDealStageTransition:
    "Ин ҳаракати марҳилаи deal иҷозат дода намешавад — эҳтимол deal аллакай хотима ёфтааст.",
  leadAlreadyConverted: "Lead аллакай ба deal табдил ёфтааст. Deal-и мавҷударо кушоед.",
  validationError: "Маълумот нодуруст аст. Майдонҳои нишондодашударо ислоҳ кунед.",

  // crm.permissions.*
  deniedTitle: "Иҷозат нест",
  denied: "Барои ин амал иҷозат надоред.",
  deniedHint: "Барои гирифтани дастрасӣ ба маъмури ширкат муроҷиат кунед.",

  // crm.files.*
  chooseFile: "Файлро интихоб кунед",
  filesTitle: "Файлҳо",
  fileDownload: "Боргирӣ",

  // crm.timeline.*
  timelineTitle: "Таърихи муошират",
} as const;

/** Русӣ — барои сенарияи ивазкунии забон. */
export const RU_CRM = {
  navDashboard: "Обзор",
  navContacts: "Контакты",
  navLeads: "Лиды",
  navReservations: "Брони",
  sectionLabel: "Разделы CRM",
  filters: "Фильтры",
  actions: "Действия",
  deniedTitle: "Нет прав",
} as const;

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

/** Панели амалҳои `CrmAllowedActions` — `role="group"` бо номи «Амалҳо». */
export function crmActionGroup(page: Page): Locator {
  return page.getByRole("group", { name: TG_CRM.actions });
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

/** Диалоги ихтилофи версия намоён аст (409 `stale_version`). */
export async function expectVersionConflictDialog(page: Page): Promise<Locator> {
  const dialog = crmDialog(page).filter({ hasText: TG_CRM.staleVersion });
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
  email: string;
  document_reference: string;
  is_active: boolean;
  assigned_to: string | null;
  /** `null` = сатр дар бойгонӣ НЕСТ (муттаҳидсозӣ манбаъро бойгонӣ мекунад). */
  archived_at: string | null;
}

export interface CrmLeadRow extends CrmVersioned {
  contact: string;
  contact_name: string;
  title: string;
  status: string;
  campaign_reference: string;
  priority: string;
  temperature: string;
  assigned_to: string | null;
  assigned_to_name: string;
  source: string | null;
  source_name: string;
}

export interface CrmOpportunityRow extends CrmVersioned {
  lead: string | null;
  contact: string;
  contact_name: string;
  title: string;
  stage: string;
  stage_code: string;
  stage_name: string;
  status: string;
  external_reference: string;
  primary_unit: string | null;
  primary_unit_number: string;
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
  external_reference: string;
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

export interface CrmImportJobRow {
  id: string;
  status: string;
  target: string;
  total_rows: number;
  valid_rows: number;
  invalid_rows: number;
  created_rows: number;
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

/** Ҷавоби хом — барои сенарияҳое, ки маҳз ХАТОи API-ро интизоранд. */
export interface RawResponse {
  status: number;
  ok: boolean;
  text: string;
  json: Record<string, unknown> | null;
}

export type QueryValue = string | number | boolean;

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

/**
 * Телефони ягонаи тестӣ дар диапазони demo.
 *
 * Ягонагии телефон дар доираи ширкат ҳатмист (`duplicate_contact`), бинобар ин
 * ҳар даъват рақами дигар медиҳад. Префикс ҳамонест, ки sid истифода мебарад —
 * ҳеҷ рақами воқеӣ сохта намешавад.
 */
export function e2ePhone(): string {
  const tail = String(Math.floor(Math.random() * 10000)).padStart(4, "0");
  const stamp = String(Date.now() % 100).padStart(2, "0");
  return `+9929${stamp}${tail}00`.slice(0, 13);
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

  private constructor(
    private readonly request: APIRequestContext,
    readonly session: Session
  ) {}

  static async connect(request: APIRequestContext): Promise<CrmApi> {
    return new CrmApi(request, await apiLogin(request));
  }

  private headers(): Record<string, string> {
    return {
      Authorization: `Bearer ${this.session.access}`,
      "X-Company-ID": this.session.companyId,
      "Content-Type": "application/json",
    };
  }

  /** Дархости ХОМ — ҳеҷ гоҳ намеафтад, ҳатто ҳангоми 4xx/5xx. */
  async raw(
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

  // --- луғатҳо ва мета ------------------------------------------------------

  metaEnums(): Promise<Record<string, unknown>> {
    return this.get<Record<string, unknown>>(`${CRM_API}/meta/enums/`);
  }

  async dealStages(): Promise<CrmDictionaryRow[]> {
    const page = await this.get<Paginated<CrmDictionaryRow>>(`${CRM_API}/deal-stages/`, {
      page_size: 100,
    });
    return page.results;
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

  /** Контакти demo аз рӯи маркери устувори `document_reference`. */
  async contactByMarker(marker: string): Promise<CrmContactRow> {
    const page = await this.contacts({ search: marker, page_size: 5 });
    const row = page.results.find((item) => item.document_reference === marker);
    if (row === undefined) {
      throw new Error(`Контакти demo «${marker}» ёфт нашуд — sid иҷро шудааст?`);
    }
    return row;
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

  /** Lead-и demo аз рӯи маркери устувори `campaign_reference`. */
  async leadByMarker(marker: string): Promise<CrmLeadRow> {
    const page = await this.leads({ search: marker, page_size: 5 });
    const row = page.results.find((item) => item.campaign_reference === marker);
    if (row === undefined) {
      throw new Error(`Lead-и demo «${marker}» ёфт нашуд — sid иҷро шудааст?`);
    }
    return row;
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

  convertLead(
    id: string,
    expectedVersion: number,
    body: Record<string, unknown> = {}
  ): Promise<CrmOpportunityRow> {
    return this.post<CrmOpportunityRow>(`${CRM_API}/leads/${id}/convert/`, {
      expected_version: expectedVersion,
      ...body,
    });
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

  async opportunityByMarker(marker: string): Promise<CrmOpportunityRow> {
    const page = await this.opportunities({ search: marker, page_size: 5 });
    const row = page.results.find((item) => item.external_reference === marker);
    if (row === undefined) {
      throw new Error(`Deal-и demo «${marker}» ёфт нашуд — sid иҷро шудааст?`);
    }
    return row;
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
