// Маълумоти намунавӣ барои тестҳои matching ва unit-interests.
//
// ҚОИДА: ҳар намуна МАҲЗ шакли ҷавоби воқеии backend-ро такрор мекунад
// (`UnitListSerializer`, `MatchedUnitSerializer`, `UnitInterestListSerializer`,
// `UnitInterestSerializer`). Намунаи «сабуккардашуда» тестро сабз мекард, дар
// ҳоле ки саҳифа дар истеҳсол ба майдони набуда меафтод.
//
// Ин файл ТЕСТ нест: шакли `*.test.ts` надорад, бинобар ин vitest онро иҷро
// намекунад ва танҳо ҳамчун модули ёрирасон ворид мешавад.

import { ApiClientError } from "@buildhub/api-client";
import type {
  ApiError,
  CrmMatchLeadPreferences,
  CrmMatchReason,
  CrmMatchedUnit,
  CrmUnitInterest,
  CrmUnitInterestListItem,
  Paginated,
  UnitListItem,
} from "@buildhub/types";

/** `ApiClientError`-и воқеӣ бо envelope-и ҳамон шакле, ки backend медиҳад. */
export function apiError(
  status: number,
  code: string,
  details: ApiError["details"] = null,
  message = ""
): ApiClientError {
  return new ApiClientError(status, {
    code,
    message,
    details,
    request_id: "req-test",
  });
}

/** Ҷавоби саҳифабандишудаи DRF. */
export function paginated<T>(results: T[], count = results.length): Paginated<T> {
  return { count, next: null, previous: null, results };
}

/** Сатри `UnitListSerializer` — ҳамаи 32 майдон, бе истисно. */
export function makeUnit(overrides: Partial<UnitListItem> = {}): UnitListItem {
  return {
    id: "unit-1",
    project: "project-1",
    building: "building-1",
    block: null,
    entrance: null,
    floor: null,
    unit_type: null,
    number: "101",
    label: "Хонаи 101",
    internal_code: "INT-101",
    status: "available",
    rooms: 3,
    bedrooms: 2,
    floor_number: 5,
    total_area: "72.50",
    finishing_type: "turnkey",
    view_type: "park",
    currency: "TJS",
    price_per_m2: "9000.00",
    base_price: "650000.00",
    discount_amount: null,
    final_price: "652500.00",
    current_price: "652500.00",
    is_featured: false,
    is_public: true,
    availability_date: null,
    reservation_expires_at: null,
    is_active: true,
    archived_at: null,
    position: 1,
    sort_order: 1,
    row_version: 1,
    ...overrides,
  };
}

/** Сабаб бо коди устувор ва матни тайёри сервер. */
export function makeReason(
  code: string,
  params: Record<string, unknown> = {},
  message = "матни сервер"
): CrmMatchReason {
  return { code, params, message };
}

/** Як сатри натиҷаи `match-units`. */
export function makeMatch(overrides: Partial<CrmMatchedUnit> = {}): CrmMatchedUnit {
  return {
    unit: makeUnit(),
    score: 82,
    matched_reasons: [makeReason("price_in_range", { price: "652500.00", currency: "TJS" })],
    mismatched_reasons: [makeReason("floor_above", { delta: 2, floor: 5 })],
    can_create_interest: true,
    can_create_hold: true,
    ...overrides,
  };
}

/** Хоҳишҳои lead — проектсияи `GET /crm/leads/{id}/`. */
export function makeLeadPreferences(
  overrides: Partial<CrmMatchLeadPreferences> = {}
): CrmMatchLeadPreferences {
  return {
    id: "lead-1",
    title: "Оилаи Раҳимов",
    status: "qualified",
    currency: "TJS",
    estimated_budget_min: "500000.00",
    estimated_budget_max: "700000.00",
    preferred_price_min: null,
    preferred_price_max: null,
    preferred_area_min: "60.00",
    preferred_area_max: "80.00",
    preferred_rooms_min: 3,
    preferred_rooms_max: 4,
    preferred_floor_min: 2,
    preferred_floor_max: 4,
    preferred_project: "project-1",
    preferred_unit_type: null,
    preferred_location: "Сомонӣ",
    preferred_features: ["balcony"],
    contact: "contact-1",
    updated_at: "2026-07-01T10:00:00Z",
    row_version: 3,
    ...overrides,
  };
}

/** Сатри `UnitInterestListSerializer`. */
export function makeInterestListItem(
  overrides: Partial<CrmUnitInterestListItem> = {}
): CrmUnitInterestListItem {
  return {
    id: "interest-1",
    lead: "lead-1",
    lead_title: "Оилаи Раҳимов",
    opportunity: null,
    opportunity_title: "",
    contact: "contact-1",
    contact_name: "Раҳимов Алишер",
    unit: "unit-1",
    unit_number: "101",
    project: "project-1",
    project_name: "Лоиҳаи Сомонӣ",
    interest_level: "interested",
    source: "manual",
    quoted_price: "640000.00",
    quoted_currency: "TJS",
    is_primary: false,
    is_active: true,
    created_at: "2026-07-02T08:00:00Z",
    row_version: 1,
    ...overrides,
  };
}

/** Сатри пурраи `UnitInterestSerializer` бо snapshot-ҳои воқеӣ. */
export function makeInterestDetail(overrides: Partial<CrmUnitInterest> = {}): CrmUnitInterest {
  return {
    id: "interest-1",
    lead: "lead-1",
    opportunity: null,
    contact: "contact-1",
    unit: "unit-1",
    interest_level: "interested",
    source: "manual",
    note: "Муштарӣ ошёнаи баландтарро мехост.",
    quoted_price: "640000.00",
    quoted_currency: "TJS",
    price_snapshot: {
      currency: "TJS",
      base_price: "650000.00",
      discount_type: "",
      discount_value: null,
      discount_amount: null,
      final_price: "652500.00",
      price_per_m2: "9000.00",
      pricing_area_type: "total",
      captured_at: "2026-07-02T08:00:00Z",
    },
    unit_snapshot: {
      number: "101",
      internal_code: "INT-101",
      project_id: "project-1",
      building_id: "building-1",
      floor_number: 5,
      rooms: 3,
      bedrooms: 2,
      total_area: "72.50",
      finishing_type: "turnkey",
      view_type: "park",
      status: "available",
      captured_at: "2026-07-02T08:00:00Z",
    },
    is_primary: false,
    is_active: true,
    rejected_at: null,
    rejection_reason: "",
    created_by: "user-1",
    created_at: "2026-07-02T08:00:00Z",
    updated_at: "2026-07-02T08:00:00Z",
    row_version: 1,
    ...overrides,
  };
}
