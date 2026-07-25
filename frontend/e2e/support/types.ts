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
