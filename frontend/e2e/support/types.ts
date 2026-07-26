// Навъҳои ҲАДДИ АҚАЛ барои дархостҳои мустақим ба backend.
//
// ЧАРО такрор мешаванд: маҷмӯи E2E стеки ҶОБАҶОШУДАро аз берун месанҷад, на
// коди сарчашмаро. Агар ин ҷо `@buildhub/types` ворид карда шавад, тестҳо ба
// сохти дохилии monorepo вобаста мешаванд ва дигар «қуттии сиёҳ» намемонанд.
// Бинобар ин танҳо ҳамон майдонҳо тавсиф мешаванд, ки тестҳо истифода мебаранд.

/** Ҷавоби стандартии саҳифабандии DRF. */
export interface Paginated<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface CompanyRef {
  id: string;
  name: string;
  slug: string;
}

export interface LoginResponse {
  access: string;
  csrf_token?: string;
  user: { id: string; email: string };
  companies: CompanyRef[];
}

export interface ProjectRow {
  id: string;
  name: string;
  code: string;
  status: string;
  row_version: number;
}

export interface UnitRow {
  id: string;
  project: string;
  building: string;
  number: string;
  status: string;
  base_price: string | null;
  currency: string;
  row_version: number;
}

/**
 * Ҷавоби `UnitSerializer` (detail) — майдонҳои иловагии Phase 2.
 *
 * Аз `UnitRow` ҷудо аст, зеро рӯйхат (`UnitListSerializer`) ин майдонҳоро
 * бармегардонад: тестҳо набояд онҳоро дар сатри рӯйхат интизор шаванд.
 */
export interface UnitDetailRow extends UnitRow {
  label: string;
  internal_code: string;
  cadastral_number: string;
  external_reference: string;
  rooms: number;
  bedrooms: number;
  total_area: string | null;
  living_area: string | null;
  terrace_area: string | null;
  finishing_type: string;
  condition: string;
  view_type: string;
  is_featured: boolean;
  is_public: boolean;
  sales_note: string;
  price_note: string;
  availability_date: string | null;
  pricing_area_type: string;
  price_per_m2: string | null;
  discount_type: string;
  discount_value: string;
  discount_amount: string | null;
  final_price: string | null;
}

export interface StatusTransition {
  to_status: string;
  requires_reason: boolean;
  required_permission: string | null;
}

/** Ҷавоби `GET /units/{id}/allowed-actions/` — манбаи ягонаи ҳақиқат. */
export interface AllowedActions {
  unit_id: string;
  status: string;
  row_version: number;
  price_locked: boolean;
  actions: string[];
  allowed_status_transitions: StatusTransition[];
}

/** Лифофаи ягонаи хатоҳои backend. */
export interface ApiErrorEnvelope {
  error: {
    code: string;
    message: string;
    details: Record<string, unknown> | null;
    request_id: string;
  };
}
