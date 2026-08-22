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

// =============================================================================
// Бадани мутатсия (Phase 17.2)
// =============================================================================
//
// Сарлавҳаи ин файл «ТАНҲО ХОНИШ» мегӯяд ва он то Phase 17.2 рост буд.
// `PlatformPaymentListView.post` ҳоло вуҷуд дорад ва он сӯрохии амалии №1-ро
// мебандад: пардохти ДАСТӢ (боҷи бонкӣ) ягона модели пардохти ВОҚЕИИ система
// аст ва то ин мавҷ оператор ҳеҷ роҳи сабти он надошт — пул ба ҳисоб меомад
// ва ҳисобномаи муштарӣ то абад `open` мемонад.

/**
 * `POST /platform/payments/` — сабти боҷи бонкии ВОҚЕӢ.
 *
 * *** `external_id` ТАВСИЯ МЕШАВАД, ГАРЧАНДЕ ИХТИЁРИСТ ***
 * Ҷуфти `(provider, external_id)` дар база ЯГОНА аст, яъне ду бор
 * фиристодани ҳамон варақаи бонкӣ 409 `billing_payment_already_processed`
 * мегирад — на пардохти дукарата. Агар он холӣ монад, сервер UUID месозад ва
 * ягона ҳимоя сарлавҳаи `Idempotency-Key` мемонад.
 *
 * `amount` САТРИ `Decimal` аст. `number` дар роҳи `JSON.stringify` 0.1+0.2-и
 * машҳурро меовард ва он ба ҳисоби муштарӣ мерафт.
 *
 * `invoice_id` метавонад набошад: пешпардохти бе ҳисобнома ҳолати воқеист.
 * `status: "failed"` низ иҷозат аст — боҷи баргардонидашуда огоҳиномаи
 * `payment_failed`-и муштариро ба кор меандозад.
 */
export interface PlatformPaymentCreateBody {
  company_id: UUID;
  amount: DecimalString;
  currency?: string;
  invoice_id?: UUID | null;
  external_id?: string;
  reference?: string;
  status?: Extract<PlatformPaymentStatus, "pending" | "succeeded" | "failed">;
  failure_reason?: string;
}

/**
 * `POST /platform/payments/{id}/reject/` ва `…/refund/` — сабаб ҲАТМИСТ.
 *
 * *** ЧАРО ИН ТИПИ ҶУДОСТ, НА ТАКРОРИ `PlatformVoidInvoiceBody` ***
 * Ду шакл ҳозир АЙНАН якхелаанд ва маҳз ҳамин ҳилаи хатарнок аст: якхелии
 * ШАКЛ якхелии САРҲАД нест. Он ҷо `PlatformVoidInvoiceSerializer` ҳисобномаро
 * бекор мекунад, ин ҷо `PlatformPaymentReasonSerializer` пардохтро рад ё
 * баргардонида. Ду serializer-и ҶУДО дар backend мебошанд ва ҳар кадом
 * метавонад мустақилона тағйир ёбад (масалан, рӯзе рад кардани пардохт коди
 * бонкии сохторӣ талаб кунад). Агар як тип ба ҳарду хизмат мекард, ҳамон рӯз
 * тағйири як сарҳад сарҳади дигарро хомӯшона мешикаст ва `tsc` ҳеҷ чиз
 * намегуфт.
 *
 * Сабаб дар сервер `allow_blank=False` ва `max_length=255` аст — сатри холӣ
 * 400-и валидатсия мегирад, на 422-и қоидаи домен. UI аз ҳамин сабаб тугмаро
 * то пур шудани сабаб қулф нигоҳ медорад.
 */
export interface PlatformPaymentReasonBody {
  reason: string;
}
