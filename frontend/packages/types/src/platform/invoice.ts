// Ҳисобномаҳои ПЛАТФОРМА (BuildHub → ширкат) —
// `GET /api/v1/platform/invoices/` (`PlatformInvoiceRowSerializer`).
//
// *** ТАНҲО ХОНИШ ***
// `views_platform_billing._BillingReadView` аз `ReadOnlyPlatformPermission`
// мерос мегирад ва ҳар методи ғайри-SAFE фавран рад мешавад. «Пардохтшуда
// кардан» ва «бекор кардан» дар `apps/subscriptions/services_billing`
// зиндагӣ мекунанд (панҷ инварианти молиявӣ дар ЯК ҷо) ва сарҳади tenant-ӣ
// доранд. Аз ин рӯ ин файл ҳеҷ типи бадан надорад.
//
// *** ЧАРО `PlatformInvoiceRow`, НА `BillingInvoice` ***
// `packages/types/src/saas/billing.ts` типи МУШТАРӢ дорад ва он `company_id`/
// `company_name` надорад ва набояд дошта бошад. Ҳамон ҷудоии
// `serializers_platform_billing.py`-и Python.

import type { DecimalString, ISODateTime, UUID } from "../index";

/**
 * Шаш ҳолати `InvoiceStatus`-и `apps/subscriptions/models_billing.py` бо
 * ҳамон тартиб.
 *
 * `open` ва `past_due` ҶУДОанд: ҳарду «пул наомад»-ро мегӯянд, вале `open`
 * ҳанӯз дар мӯҳлат аст. `void` ва `refunded` низ: якум «ҳуҷҷат хато буд»
 * (пул умуман наомада буд), дуюм «пул омад ва баргардонида шуд».
 */
export const PLATFORM_INVOICE_STATUSES = [
  "draft",
  "open",
  "paid",
  "past_due",
  "void",
  "refunded",
] as const;

export type PlatformInvoiceStatus = (typeof PLATFORM_INVOICE_STATUSES)[number];

/**
 * Сатри рӯйхати ҳисобномаҳо.
 *
 * ҲАМАИ ШАШ майдони пулӣ сатри `Decimal(16, 2)` мебошанд. `amount_due`
 * `property`-и модел аст (`total − amount_paid`) ва дар база сутун НЕСТ —
 * бинобар ин ҳеҷ ҷо аз нав ҳисоб карда намешавад: ҳисоби клиентӣ дар
 * ҳисобномаи қисман пардохтшуда рақами дигар медод.
 *
 * `due_date` `DateField` аст (сана бе вақт), боқимонда `DateTimeField` —
 * форматкунӣ дар UI маҳз ҳамин фарқро риоя мекунад.
 */
export interface PlatformInvoiceRow {
  id: UUID;
  number: string;
  company_id: UUID;
  company_name: string;
  plan_code: string;
  period_start: ISODateTime;
  period_end: ISODateTime;
  subtotal: DecimalString;
  discount: DecimalString;
  tax: DecimalString;
  total: DecimalString;
  amount_paid: DecimalString;
  /** `total − amount_paid` — дар СЕРВЕР ҳисоб мешавад, ҳеҷ гоҳ дар мизоҷ. */
  amount_due: DecimalString;
  currency: string;
  status: PlatformInvoiceStatus;
  issued_at: ISODateTime | null;
  /** `DateField` — санаи мӯҳлат, бе вақт. */
  due_date: string | null;
  paid_at: ISODateTime | null;
  created_at: ISODateTime;
}

/**
 * Филтрҳои `GET /platform/invoices/` — `invoice_queryset`.
 *
 * `overdue` ТАЪРИФИ ЯГОНАИ backend-ро истифода мебарад
 * (`overdue_invoice_condition`): ё `status == past_due`, ё `status == open`
 * бо `due_date < имрӯз`. Шарти дуюм ҳатмист, зеро гузариши `open → past_due`
 * задачаи ШАБОНА мекунад — бе он ҳисобномаи дирӯз то субҳи оянда
 * «муқаррарӣ» менамуд.
 *
 * `issued_from`/`issued_to` санаанд (`YYYY-MM-DD`); backend `issued_to`-ро
 * то ОХИРИ рӯз мебарад (`end_of_day=True`), пас рӯзи интихобшуда дохил аст.
 */
export interface PlatformInvoiceFilters {
  status?: PlatformInvoiceStatus | "";
  currency?: string;
  company?: UUID | "";
  issued_from?: string;
  issued_to?: string;
  overdue?: boolean;
  search?: string;
  q?: string;
  page?: number;
  page_size?: number;
}
