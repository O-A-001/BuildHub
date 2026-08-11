// «Объектҳои ман» дар портали муштарӣ (Phase 9.2).
//
// *** САРЧАШМАИ ҲАҚИҚАТ ***
// `backend/apps/portal/serializers_portal.py` (`PortalPropertyListSerializer`,
// `PortalPropertyDetailSerializer` ва чор serializer-и истинодӣ) ва
// `backend/apps/portal/models_property.py` (`PropertyRole`,
// `PropertyLinkStatus`).
//
// *** ПУЛ ВА МАСОҲАТ — ҲАМЕША `DecimalString` ***
// DRF бо `COERCE_DECIMAL_TO_STRING=true` кор мекунад, бинобар ин
// `total_area`, `living_area` ва `share_percent` САТРанд. Ҳеҷ гоҳ бо
// `parseFloat` ҳисоб накунед — танҳо барои НАМОИШ формат кунед.
//
// *** ЧАРО `id` -и алоқа, на `id` -и квартира ***
// Роҳи `/portal/properties/{id}/` UUID-и АЛОҚАи муштарӣ ↔ объектро мегирад
// (`CustomerProperty.id`). Ҳамхаридорон ба ЯК квартира ду алоқаи ҷудогона
// доранд, бинобар ин UUID-и квартира калиди ягона намебуд.

import type { DecimalString, ISODateTime, UUID } from "../index";

/**
 * Нақши муштарӣ нисбат ба объект — `PropertyRole`-и `models_property.py`.
 * ТАРТИБ ҳамон тартиби Python аст (тести contract).
 */
export const PROPERTY_ROLES = [
  "buyer",
  "co_buyer",
  "authorized_person",
  "future_owner",
] as const;

export type PropertyRole = (typeof PROPERTY_ROLES)[number];

/**
 * Ҳолати алоқа — аз банд то супоридан (`PropertyLinkStatus`).
 *
 * `cancelled` дар ПОРТАЛ ҳеҷ гоҳ намеояд: `PortalPropertyViewSet.get_queryset`
 * онро мебарорад (таърихи ДОХИЛӢ аст). Вале тип онро нигоҳ медорад, зеро
 * мизи кории корманд ҳамон enum-ро мебинад.
 */
export const PROPERTY_LINK_STATUSES = [
  "reserved",
  "contract_pending",
  "contracted",
  "active",
  "handover_pending",
  "handed_over",
  "cancelled",
] as const;

export type PropertyLinkStatus = (typeof PROPERTY_LINK_STATUSES)[number];

/** Сатри рӯйхати «объектҳои ман» — `PortalPropertyListSerializer`. */
export interface CustomerPropertyListItem {
  id: UUID;
  role: PropertyRole;
  status: PropertyLinkStatus;
  /** Ҳиссаи моликият барои ҳамхаридорон (0..100); `null` = 100% ё номуайян. */
  share_percent: DecimalString | null;
  /** Матни тайёр аст, на UUID: рӯйхат ҳеҷ ID-и лоиҳа/бино намебарорад. */
  project_name: string;
  building_name: string;
  unit_number: string;
  rooms: number;
  total_area: DecimalString | null;
  floor_number: number | null;
}

/** Лоиҳа дар тафсилот — `PortalProjectRefSerializer`. */
export interface PortalProjectRef {
  id: UUID | null;
  name: string;
}

/** Бино — `PortalBuildingRefSerializer`. */
export interface PortalBuildingRef {
  id: UUID | null;
  name: string;
  address: string;
}

/**
 * Ошёна — `PortalFloorRefSerializer`.
 *
 * Калид `name` аст, на `label`: `label` номи ЗАХИРАШУДАИ `serializers.Field`
 * мебошад ва backend қасдан онро иваз кардааст.
 */
export interface PortalFloorRef {
  id: UUID | null;
  number: number | null;
  name: string;
}

/**
 * Квартира — `PortalUnitRefSerializer`. БЕ нарх: нарх ва маржа маълумоти
 * дохилии фурӯшанд ва аз сарҳади муштарӣ намебароянд.
 */
export interface PortalUnitRef {
  id: UUID;
  number: string;
  rooms: number;
  total_area: DecimalString | null;
  living_area: DecimalString | null;
  floor_number: number | null;
  finishing_type: string;
  /** Ҳолати ФУРӮШИ квартира — маълумоти дохилӣ; UI онро НАМЕНАМОЯД. */
  status: string;
}

/**
 * Ҷои ҲИФЗШУДА барои мавҷҳои 9.3+ (шартнома, қистҳо, тавозун, пешрафт,
 * қабул).
 *
 * Backend ҳоло ҲАМЕША `null` бармегардонад, вале майдонҳо аллакай дар ҷавоб
 * ҳастанд — сохтори ҷавоб ҳозир қатъӣ мешавад, то клиент баъдтар шакли онро
 * иваз накунад. UI бояд `null`-ро ҳамчун «ҳанӯз дастрас нест» нишон диҳад,
 * на ҳамчун хато ё сифр.
 */
export type PortalPendingSection = Record<string, unknown> | null;

/** Тафсилоти объект — `PortalPropertyDetailSerializer` (§19). */
export interface CustomerPropertyDetail {
  id: UUID;
  role: PropertyRole;
  status: PropertyLinkStatus;
  share_percent: DecimalString | null;
  started_at: ISODateTime | null;
  ended_at: ISODateTime | null;
  project: PortalProjectRef;
  building: PortalBuildingRef;
  floor: PortalFloorRef;
  unit: PortalUnitRef;
  /** Планировкаи квартира (акс) ё `null`, агар боргузорӣ нашуда бошад. */
  floor_plan_url: string | null;
  contract: PortalPendingSection;
  installment_plan: PortalPendingSection;
  balance: PortalPendingSection;
  construction_progress: PortalPendingSection;
  handover: PortalPendingSection;
}

/**
 * Филтрҳои `GET /portal/properties/`.
 *
 * ТАНҲО `status` ва `project` — `filterset_fields`-и backend қасдан маҳдуд
 * аст: ҳар майдони филтршаванда роҳи хондани маълумот мебуд.
 */
export interface CustomerPropertyFilters {
  status?: PropertyLinkStatus;
  project?: UUID;
  /** `created_at` ё `status` (бо `-` барои тартиби баръакс). */
  ordering?: string;
  page?: number;
  page_size?: number;
}
