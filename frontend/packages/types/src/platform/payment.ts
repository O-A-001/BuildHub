// Пардохтҳои ПЛАТФОРМА — `GET /api/v1/platform/payments/`
// (`PlatformPaymentRowSerializer`). ТАНҲО ХОНИШ.
//
// *** `external_id` МАЪЛУМОТИ ҲАССОС АСТ ***
// Он идентификатори дафтари provider мебошад ва барои таҳқиқи replay лозим
// аст, вале дар ҷадвали умумӣ ПУРРА чоп кардани он маънои паҳн кардани
// рақами амалиёти муштариро дар экрани муштараки утоқи дастгирӣ дошт. Тип
// онро АЙНАН нигоҳ медорад (қарордоди сервер иваз намешавад), вале UI
// маскшуда нишон медиҳад — ниг. `apps/super-admin/app/features/billing`.

import type { DecimalString, ISODateTime, UUID } from "../index";

/** Чор ҳолати `PaymentStatus`-и `models_billing.py` бо ҳамон тартиб. */
export const PLATFORM_PAYMENT_STATUSES = [
  "pending",
  "succeeded",
  "failed",
  "refunded",
] as const;

export type PlatformPaymentStatus = (typeof PLATFORM_PAYMENT_STATUSES)[number];

/**
 * Provider-ҳои сабтшуда — калидҳои `PROVIDERS`-и
 * `apps/subscriptions/billing_providers.py`.
 *
 * Ҳозир ЯГОНА `manual` ҳаст ва ин қасдан: provider-и «истеҳсолии» қалбакӣ
 * сохта НАШУД (ниг. docstring-и модули Python). `manual` маънои «пардохт
 * дастӣ сабт шуд» дорад ва UI онро бо нишонаи ошкор нишон медиҳад — вагарна
 * оператор рақами дастӣ воридшударо ҳамчун тасдиқи бонк мехонд.
 *
 * Тип `PlatformPaymentProviderLike` сатри дилхоҳро низ қабул мекунад:
 * provider-и нави backend набояд ҷадвалро вайрон кунад.
 */
export const PLATFORM_PAYMENT_PROVIDERS = ["manual"] as const;

export type PlatformPaymentProvider = (typeof PLATFORM_PAYMENT_PROVIDERS)[number];

export type PlatformPaymentProviderLike = PlatformPaymentProvider | (string & {});

/** Сатри рӯйхати пардохтҳо. */
export interface PlatformPaymentRow {
  id: UUID;
  company_id: UUID;
  company_name: string;
  /** `null` — пардохти бе ҳисобнома (пешпардохт ё сабти дастии ҷудо). */
  invoice_id: UUID | null;
  /** `""` — ҳамон ҳолат: рақам аз худи ҳисобнома меояд. */
  invoice_number: string;
  provider: PlatformPaymentProviderLike;
  /** Идентификатори дафтари provider — дар UI МАСКШУДА чоп мешавад. */
  external_id: string;
  amount: DecimalString;
  currency: string;
  status: PlatformPaymentStatus;
  received_at: ISODateTime | null;
  reference: string;
  /** Танҳо барои `failed` пур мешавад; барои боқимонда `""`. */
  failure_reason: string;
  created_at: ISODateTime;
}

/**
 * Филтрҳои `GET /platform/payments/` — `payment_queryset`.
 *
 * Ин ягона рӯйхати биллинг аст, ки филтри `q` НАДОРАД: backend барои пардохт
 * ҳеҷ ҷустуҷӯи матнӣ эълон намекунад. Гузоштани майдони ҷустуҷӯ дар UI
 * тугмаи «мурда» месохт — параметр хомӯшона партофта мешуд.
 */
export interface PlatformPaymentFilters {
  status?: PlatformPaymentStatus | "";
  provider?: PlatformPaymentProviderLike | "";
  company?: UUID | "";
  currency?: string;
  received_from?: string;
  received_to?: string;
  page?: number;
  page_size?: number;
}
