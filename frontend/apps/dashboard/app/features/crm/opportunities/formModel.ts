// Модели формаи deal: қиматҳо, валидатсия ва табдил ба бадани API.
//
// Модул ПУРРА СОФ аст (ҳеҷ React, ҳеҷ i18n, ҳеҷ дархост) — маҳз барои он ки
// қоидаҳои табдил бе render санҷида шаванд.
//
// *** ЧАРО ҲАМАИ МАЙДОНҲО САТРАНД ***
// Дар DOM қимати ҳар `<input>` сатр аст. Агар модел `number | null` медошт, ҳар
// зарбаи клавиатура табдил ва баргардонидан талаб мекард, ва майдони нимкора
// («12.») ҳангоми таҳрир ба «12» табдил меёфт — курсор мепарид. Бинобар ин
// модел ҲАМОН чизеро нигоҳ медорад, ки корбар навиштааст, ва табдил ТАНҲО як
// маротиба ҳангоми фиристодан мешавад.
//
// *** ВАЛИДАТСИЯ ТАНҲО ФОРМАТ АСТ, НА ҚОИДАИ БИЗНЕС ***
// Ҳар шарти ин ҷо аз худи схема гирифта шудааст (`OpportunityWriteRequest`):
// шакли UUID, шакли Decimal (`^-?\d{0,14}(\.\d{0,2})?$`), дарозии сатр, бутун
// будани фоиз. Ҳеҷ қоидаи гузариш, ҳеҷ талаботи марҳила ва ҳеҷ ҳадди «мантиқӣ»
// ин ҷо санҷида НАМЕШАВАД — онҳо танҳо дар backend зиндагӣ мекунанд.

import type { OpportunityCreateBody, OpportunityDetail } from "@buildhub/types";

/** Ҳамаи майдонҳои форма ҳамчун матн. */
export interface OpportunityFormValues {
  contact: string;
  lead: string;
  title: string;
  priority: string;
  sales_team: string;
  estimated_value: string;
  currency: string;
  probability_percent: string;
  expected_close_date: string;
  primary_project: string;
  primary_unit: string;
  offered_price: string;
  discount_type: string;
  discount_value: string;
  final_offered_price: string;
  next_action: string;
  /** Формати `datetime-local` (`YYYY-MM-DDTHH:mm`), на ISO. */
  next_action_at: string;
}

export const EMPTY_OPPORTUNITY_FORM: OpportunityFormValues = {
  contact: "",
  lead: "",
  title: "",
  priority: "",
  sales_team: "",
  estimated_value: "",
  currency: "",
  probability_percent: "",
  expected_close_date: "",
  primary_project: "",
  primary_unit: "",
  offered_price: "",
  discount_type: "",
  discount_value: "",
  final_offered_price: "",
  next_action: "",
  next_action_at: "",
};

/** Номи майдон -> калиди i18n-и хато. */
export type OpportunityFormErrors = Partial<Record<keyof OpportunityFormValues, string>>;

const UUID_RE = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
/** Айнан шакли `estimated_value`/`offered_price`/`final_offered_price`. */
const DECIMAL_14_RE = /^-?\d{0,14}(?:\.\d{0,2})?$/;
/** Айнан шакли `discount_value` (се рақам камтар дар қисми бутун). */
const DECIMAL_12_RE = /^-?\d{0,12}(?:\.\d{0,2})?$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const INTEGER_RE = /^\d+$/;

function isBlank(value: string): boolean {
  return value.trim() === "";
}

/**
 * Хатоҳои ФОРМАТ.
 *
 * Калидҳои i18n бармегардонад, на матн — ҳамин тавр функсия аз забон вобаста
 * нест ва дар тест бе provider санҷида мешавад.
 */
export function validateOpportunityForm(values: OpportunityFormValues): OpportunityFormErrors {
  const errors: OpportunityFormErrors = {};

  if (isBlank(values.contact)) errors.contact = "crm.validation.required";
  else if (!UUID_RE.test(values.contact.trim())) errors.contact = "crm.validation.invalid";

  for (const field of ["lead", "sales_team", "primary_project", "primary_unit"] as const) {
    const raw = values[field];
    if (!isBlank(raw) && !UUID_RE.test(raw.trim())) errors[field] = "crm.validation.invalid";
  }

  if (values.title.length > 255) errors.title = "crm.validation.tooLong";
  if (values.next_action.length > 255) errors.next_action = "crm.validation.tooLong";

  if (!isBlank(values.currency) && values.currency.trim().length > 3) {
    errors.currency = "crm.validation.tooLong";
  }

  for (const field of ["estimated_value", "offered_price", "final_offered_price"] as const) {
    const raw = values[field].trim();
    if (raw === "") continue;
    if (!DECIMAL_14_RE.test(raw)) errors[field] = "crm.validation.invalidDecimal";
  }
  if (!isBlank(values.discount_value) && !DECIMAL_12_RE.test(values.discount_value.trim())) {
    errors.discount_value = "crm.validation.invalidDecimal";
  }

  const probability = values.probability_percent.trim();
  if (probability !== "" && !INTEGER_RE.test(probability)) {
    // Ҳам рақами манфӣ ва ҳам касрӣ ба ҳамин ҷо меафтанд: схема `integer`-и
    // ғайриманфиро талаб мекунад (`minimum: 0`).
    errors.probability_percent = "crm.validation.notANumber";
  }

  if (!isBlank(values.expected_close_date) && !DATE_RE.test(values.expected_close_date.trim())) {
    errors.expected_close_date = "crm.validation.invalidDate";
  }

  if (!isBlank(values.next_action_at) && Number.isNaN(Date.parse(values.next_action_at))) {
    errors.next_action_at = "crm.validation.invalidDate";
  }

  return errors;
}

/** `datetime-local` -> ISO-и UTC; сатри холӣ -> `null`. */
export function localInputToIso(value: string): string | null {
  if (isBlank(value)) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
}

/**
 * ISO -> қимати `datetime-local`.
 *
 * `toISOString()` ин ҷо кор намекунад: он ба UTC мегузарад ва корбар вақти
 * дигарро мебинад. Бинобар ин ҷузъҳои МАҲАЛЛӢ дастӣ ҷамъ карда мешаванд.
 */
export function isoToLocalInput(value: string | null | undefined): string {
  if (value === null || value === undefined || value === "") return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (part: number): string => `${part}`.padStart(2, "0");
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}`
  );
}

/** Форма аз объекти мавҷуда (саҳифаи таҳрир). */
export function opportunityFormFromDetail(detail: OpportunityDetail): OpportunityFormValues {
  return {
    contact: detail.contact,
    lead: detail.lead ?? "",
    title: detail.title,
    priority: detail.priority,
    sales_team: detail.sales_team ?? "",
    estimated_value: detail.estimated_value ?? "",
    currency: detail.currency,
    probability_percent: `${detail.probability_percent}`,
    expected_close_date: detail.expected_close_date ?? "",
    primary_project: detail.primary_project ?? "",
    primary_unit: detail.primary_unit ?? "",
    offered_price: detail.offered_price ?? "",
    discount_type: detail.discount_type,
    discount_value: detail.discount_value,
    final_offered_price: detail.final_offered_price ?? "",
    next_action: detail.next_action,
    next_action_at: isoToLocalInput(detail.next_action_at),
  };
}

/**
 * Бадани ПУРРА барои `POST`.
 *
 * Майдони холӣ УМУМАН фиристода намешавад (ба ҷои фиристодани `""`): serializer
 * барои `""` дар майдони UUID хатои валидатсия медиҳад, ва барои `title`
 * набудани калид ва сатри холӣ як маъно доранд — вале калиди камтар бадани
 * тозатар медиҳад ва дар log хондан осонтар аст.
 */
export function opportunityFormToCreateBody(values: OpportunityFormValues): OpportunityCreateBody {
  const body: OpportunityCreateBody = { contact: values.contact.trim() };

  const text = (value: string): string | undefined => {
    const trimmed = value.trim();
    return trimmed === "" ? undefined : trimmed;
  };

  const lead = text(values.lead);
  if (lead !== undefined) body.lead = lead;
  const title = text(values.title);
  if (title !== undefined) body.title = title;
  const priority = text(values.priority);
  if (priority !== undefined) body.priority = priority;
  const team = text(values.sales_team);
  if (team !== undefined) body.sales_team = team;
  const estimated = text(values.estimated_value);
  if (estimated !== undefined) body.estimated_value = estimated;
  const currency = text(values.currency);
  if (currency !== undefined) body.currency = currency.toUpperCase();
  const probability = text(values.probability_percent);
  if (probability !== undefined) body.probability_percent = Number(probability);
  const closeDate = text(values.expected_close_date);
  if (closeDate !== undefined) body.expected_close_date = closeDate;
  const project = text(values.primary_project);
  if (project !== undefined) body.primary_project = project;
  const unit = text(values.primary_unit);
  if (unit !== undefined) body.primary_unit = unit;
  const offered = text(values.offered_price);
  if (offered !== undefined) body.offered_price = offered;
  const discountType = text(values.discount_type);
  if (discountType !== undefined) body.discount_type = discountType;
  const discountValue = text(values.discount_value);
  if (discountValue !== undefined) body.discount_value = discountValue;
  const finalPrice = text(values.final_offered_price);
  if (finalPrice !== undefined) body.final_offered_price = finalPrice;
  const nextAction = text(values.next_action);
  if (nextAction !== undefined) body.next_action = nextAction;
  const nextActionAt = localInputToIso(values.next_action_at);
  if (nextActionAt !== null) body.next_action_at = nextActionAt;

  return body;
}

/**
 * Танҳо майдонҳои ТАҒЙИРЁФТА барои `PATCH`.
 *
 * ЧАРО НЕ БАДАНИ ПУРРА: `PATCH`-и пурра ҳар майдонро аз нав менависад, ва агар
 * дар ҳамон лаҳза корбари дигар як майдонро иваз карда бошад, тағйири ӯ
 * хомӯшона нест мешуд. Ҳатто бо `expected_version` (ки ҳамин ҳолатро мебандад)
 * бадани хурд беҳтар аст: он дар audit-log дақиқан мегӯяд, ки чӣ иваз шуд.
 *
 * Майдони ТОЗАШУДА (буд, шуд холӣ) `null` мегирад — маҳз ҳамин тавр FK-и
 * ихтиёрӣ дар DRF пок мешавад.
 */
export function opportunityFormChanges(
  initial: OpportunityFormValues,
  current: OpportunityFormValues
): Partial<OpportunityCreateBody> {
  const patch: Partial<OpportunityCreateBody> = {};

  const nullableId = (key: "lead" | "sales_team" | "primary_project" | "primary_unit"): void => {
    if (initial[key] === current[key]) return;
    const value = current[key].trim();
    patch[key] = value === "" ? null : value;
  };
  const nullableDecimal = (
    key: "estimated_value" | "offered_price" | "final_offered_price"
  ): void => {
    if (initial[key] === current[key]) return;
    const value = current[key].trim();
    patch[key] = value === "" ? null : value;
  };

  if (initial.contact !== current.contact) patch.contact = current.contact.trim();
  nullableId("lead");
  nullableId("sales_team");
  nullableId("primary_project");
  nullableId("primary_unit");
  nullableDecimal("estimated_value");
  nullableDecimal("offered_price");
  nullableDecimal("final_offered_price");

  if (initial.title !== current.title) patch.title = current.title.trim();
  if (initial.priority !== current.priority) patch.priority = current.priority;
  if (initial.currency !== current.currency) patch.currency = current.currency.trim().toUpperCase();
  if (initial.probability_percent !== current.probability_percent) {
    const raw = current.probability_percent.trim();
    patch.probability_percent = raw === "" ? 0 : Number(raw);
  }
  if (initial.expected_close_date !== current.expected_close_date) {
    const raw = current.expected_close_date.trim();
    patch.expected_close_date = raw === "" ? null : raw;
  }
  if (initial.discount_type !== current.discount_type) patch.discount_type = current.discount_type;
  if (initial.discount_value !== current.discount_value) {
    const raw = current.discount_value.trim();
    // `discount_value` дар модел `null` намегирад (пешфарзи он `0`), бинобар
    // ин тозакунӣ ба сифр табдил мешавад, на ба `null`.
    patch.discount_value = raw === "" ? "0" : raw;
  }
  if (initial.next_action !== current.next_action) patch.next_action = current.next_action.trim();
  if (initial.next_action_at !== current.next_action_at) {
    patch.next_action_at = localInputToIso(current.next_action_at);
  }

  return patch;
}

/** Оё форма тағйирот дорад (барои огоҳии «нигоҳ надошта»)? */
export function isOpportunityFormDirty(
  initial: OpportunityFormValues,
  current: OpportunityFormValues
): boolean {
  return (Object.keys(initial) as Array<keyof OpportunityFormValues>).some(
    (key) => initial[key] !== current[key]
  );
}
