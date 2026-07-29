// Ҳолати рӯйхати фаъолиятҳо: намудҳо, пешфарзҳо ва сохтани параметрҳои API.
//
// Ин файл ҲЕҶ React надорад — функсияҳои соф ва константаҳо. Сабаб: маҳз ҳамин
// ҷо мантиқи «намуд -> филтр» аст, ва он бояд бе render санҷида шавад.
//
// *** ЧАРО НАМУДҲО ҲОЛАТРО НОМБАР МЕКУНАНД ***
// Ду намуд («Анҷомёфта» ва «Бекоршуда») ба коди ҳолат такя мекунанд. Ин ягона
// ҷоест, ки коди ҳолат дар frontend навишта мешавад, ва он ҳамчун ФИЛТРи
// пешфарз кор мекунад, на ҳамчун қоидаи бизнес: ҳеҷ тугма ва ҳеҷ гузариш аз он
// вобаста нест (онҳо танҳо аз `allowed-actions` меоянд).
//
// Барои он ки ин ҷо нусхаи кӯҳнашавандаи enum пайдо нашавад, намуд танҳо он
// гоҳ намоён мешавад, ки коди он дар `/crm/meta/statuses/` (домени `activity`)
// воқеан вуҷуд дошта бошад. Агар backend номро иваз кунад, намуд хомӯшона
// нопадид мешавад — на он ки рӯйхати холии норавшан диҳад.

import type { ActivityType, CrmActivityFilters, CrmEnumItem, UUID } from "@buildhub/types";
import { dayEndIso, dayStartIso, endOfDay, startOfDay, dayKeyOf } from "../calendar/model";

/** Рӯйхати фаъолиятҳо — ҳамон роҳе, ки дар реестри навигатсия сабт аст. */
export const ACTIVITIES_HREF = "/crm/activities";

/** Саҳифаи як фаъолият — роҳи хом дар саҳифаҳо набошад. */
export function activityHref(id: string): string {
  return `${ACTIVITIES_HREF}/${id}`;
}

/** Намуди рӯйхат — танҳо пешфарзи филтр, на қоидаи бизнес. */
export type ActivityView =
  | "all"
  | "mine"
  | "today"
  | "upcoming"
  | "overdue"
  | "completed"
  | "cancelled";

export const ACTIVITY_VIEWS: readonly ActivityView[] = [
  "all",
  "mine",
  "today",
  "upcoming",
  "overdue",
  "completed",
  "cancelled",
];

export function isActivityView(value: string): value is ActivityView {
  return (ACTIVITY_VIEWS as readonly string[]).includes(value);
}

/** Калиди i18n-и номи намуд. */
export function activityViewLabelKey(view: ActivityView): string {
  return `crm.activities.view.${view}`;
}

/**
 * Коди ҳолате, ки намуд талаб мекунад; `null` — намуд ба ҳолат вобаста нест.
 *
 * Маҳз ин функсия ба саҳифа мегӯяд, ки оё намудро нишон додан мумкин аст:
 * агар код дар `/crm/meta/statuses/` набошад, намуд пинҳон мешавад.
 */
export function activityViewStatus(view: ActivityView): string | null {
  if (view === "completed") return "completed";
  if (view === "cancelled") return "cancelled";
  return null;
}

/**
 * Пешфарзҳои филтр — ҲАМАИ калидҳо дар URL зиндагӣ мекунанд.
 *
 * Ҳама сатранд (ҳатто парчамҳо), зеро `useQueryState` танҳо қиматҳои ҳамворро
 * рамзгузорӣ мекунад ва сатри холӣ маънои «филтр гузошта нашуд»-ро дорад — маҳз
 * ҳамин фарқи «холӣ» ва `false`-ро boolean дода наметавонист.
 */
export const ACTIVITY_FILTER_DEFAULTS = {
  view: "all",
  search: "",
  ordering: "",
  activity_type: "",
  status: "",
  priority: "",
  assigned_to: "",
  contact: "",
  lead: "",
  opportunity: "",
  is_private: "",
  date_from: "",
  date_to: "",
};

export type ActivityFilterValues = typeof ACTIVITY_FILTER_DEFAULTS;

/** `""` -> `undefined`; ҳар чизи дигар ҳамон тавр мемонад. */
function text(value: string): string | undefined {
  return value === "" ? undefined : value;
}

/** `"true"`/`"false"` -> boolean; ҳар чизи дигар = филтр гузошта нашуд. */
function flag(value: string): boolean | undefined {
  if (value === "true") return true;
  if (value === "false") return false;
  return undefined;
}

export interface ActivityParamsContext {
  /** Минтақаи вақти ШИРКАТ — марзи рӯз маҳз дар он ҳисоб мешавад. */
  timeZone: string;
  /** ID-и корбари ҷорӣ барои намуди «Вазифаҳои ман»; `null` = ҳанӯз маълум нест. */
  currentUserId: UUID | null;
  /** Лаҳзаи «ҳозир» — дар тест ошкоро дода мешавад. */
  now: Date | number;
}

/**
 * Филтрҳои URL + намуд -> параметрҳои ВОҚЕИИ `GET /crm/activities/`.
 *
 * Калиди `view` ба сервер НАМЕРАВАД: он танҳо ҳолати UI аст. Ҳар филтри намуд
 * филтри ошкорои корбарро ПАҲЛӮ намезанад — филтри ошкоро авлотар аст, вагарна
 * корбар мебинад, ки интихоби ӯ бесадо нест мешавад.
 */
export function buildActivityParams(
  values: ActivityFilterValues,
  page: number,
  pageSize: number,
  context: ActivityParamsContext
): CrmActivityFilters {
  const view = isActivityView(values.view) ? values.view : "all";
  const params: CrmActivityFilters = {
    page,
    page_size: pageSize,
    search: text(values.search),
    ordering: text(values.ordering),
    activity_type: text(values.activity_type),
    status: text(values.status),
    priority: text(values.priority),
    assigned_to: text(values.assigned_to),
    contact: text(values.contact),
    lead: text(values.lead),
    opportunity: text(values.opportunity),
    is_private: flag(values.is_private),
    scheduled_after: dayStartIso(values.date_from, context.timeZone) ?? undefined,
    scheduled_before: dayEndIso(values.date_to, context.timeZone) ?? undefined,
  };

  const today = dayKeyOf(new Date(context.now), context.timeZone);

  switch (view) {
    case "mine":
      if (params.assigned_to === undefined && context.currentUserId !== null) {
        params.assigned_to = context.currentUserId;
      }
      break;
    case "today":
      if (params.scheduled_after === undefined) {
        params.scheduled_after = startOfDay(today, context.timeZone).toISOString();
      }
      if (params.scheduled_before === undefined) {
        params.scheduled_before = endOfDay(today, context.timeZone).toISOString();
      }
      break;
    case "upcoming":
      if (params.scheduled_after === undefined) {
        params.scheduled_after = new Date(context.now).toISOString();
      }
      if (params.ordering === undefined) params.ordering = "scheduled_start";
      break;
    case "overdue":
      params.overdue = true;
      break;
    case "completed":
    case "cancelled": {
      const status = activityViewStatus(view);
      if (params.status === undefined && status !== null) params.status = status;
      break;
    }
    case "all":
      break;
  }

  return params;
}

/**
 * Оё намуди «Вазифаҳои ман» ҳоло дархост фиристода метавонад?
 *
 * То маълум шудани `me` ID-и корбар нест, ва дархости бе `assigned_to` тамоми
 * рӯйхатро медод — яъне корбар «вазифаҳои ман»-ро мехонд ва вазифаи каси
 * дигарро медид. Барои ҳамин дар ин ҳолат дархост умуман НАМЕРАВАД.
 */
export function activityQueryEnabled(
  values: ActivityFilterValues,
  context: Pick<ActivityParamsContext, "currentUserId">
): boolean {
  if (values.view !== "mine") return true;
  if (values.assigned_to !== "") return true;
  return context.currentUserId !== null;
}

/**
 * Вариантҳои `<select>`-и НАВЪИ фаъолият.
 *
 * *** ЧАРО НЕ `useCrmDictionaries().options("activityType")` ***
 * Он ёрдамчии умумӣ КОДи сатрро ҳамчун қимат бармегардонад
 * (`resolveCrmOptions` -> `row.code`), зеро барои аксари луғатҳо маҳз код ба
 * API меравад. Вале навъи фаъолият истисно аст: ҳам
 * `POST /crm/activities/` (`PrimaryKeyRelatedField`) ва ҳам филтри
 * `activity_type` (`filterset_fields`) UUID-и САТРРО интизоранд. Бо код сервер
 * 400 медод — камбудие, ки танҳо ҳангоми сохтани фаъолияти воқеӣ маълум мешуд.
 *
 * Матни намоиш аз ном меояд; агар ном холӣ бошад, код нишон дода мешавад — то
 * рӯйхат ҳеҷ гоҳ сатри бе матн надошта бошад.
 */
export function activityTypeOptions(rows: readonly ActivityType[]): CrmEnumItem[] {
  return rows
    .filter((row) => row.is_active)
    .slice()
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((row) => ({ value: row.id, label: row.name === "" ? row.code : row.name }));
}

/**
 * `ordering_fields`-и ВОҚЕИИ `CRMActivityViewSet`.
 *
 * Рӯйхат айнан аз view гирифта шудааст: `subject` дар он НЕСТ, бинобар ин
 * сутуни «Мавзӯъ» тартибшаванда нест — вагарна тугмаи сортировка дархостеро
 * мефиристод, ки сервер онро хомӯшона нодида мегирад.
 */
export const ACTIVITY_SORT_FIELDS = {
  status: "status",
  priority: "priority",
  scheduledStart: "scheduled_start",
  scheduledEnd: "scheduled_end",
  createdAt: "created_at",
} as const;
