// Матни ҲИСОББАРОБАРКУНӢ (Phase 11): ҳисобнома, ҳолатҳои он ва пардохт.
//
// *** ЧАРО «ҲИСОБНОМА» ИН ҶО БО ҲИСОБНОМАИ МОЛИЯИ ЛОИҲА ОМЕХТА НАМЕШАВАД ***
// Домени `finance` ҳисобномаи МУШТАРӢ дорад (пули лоиҳа), ин ҷо ҳисобномаи
// ХУДИ платформа аст (пули обуна). Ду луғати ҷудо маҳз барои ҳамин лозиманд:
// як калиди муштарак зуд ё дер яке аз ду маъноро мекушт.
//
// *** ҲОЛАТИ `void` ЧАРО «БЕКОРШУДА» НЕСТ ***
// `void` маънои «ҳисобнома хато буд ва бекор карда шуд» дорад — пул умуман
// талаб намешавад. `refunded` бошад «пул гирифта шуд ва баргардонида шуд».
// Дар ҳисоботи даромад ин ду ҳолат тамоман ҷудоянд.

import type { SaasNamespace } from "./types";

export const billing: SaasNamespace = {
  tg: {
    // --- саҳифа ---
    "saas.billing.title": "Ҳисоббаробаркунӣ",
    "saas.billing.subtitle": "Ҳисобномаҳо, тарзи пардохт ва маълумоти ҳисоб.",
    "saas.billing.invoices": "Ҳисобномаҳо",
    "saas.billing.invoicesCaption": "Рӯйхати ҳисобномаҳои обуна",
    "saas.billing.noInvoices": "Ҳоло ягон ҳисобнома нест",
    "saas.billing.noInvoicesHint": "Аввалин ҳисобнома пас аз анҷоми давраи санҷишӣ сохта мешавад.",

    // --- майдонҳои ҳисобнома ---
    "saas.billing.number": "Рақами ҳисобнома",
    "saas.billing.issuedAt": "Санаи барориш",
    "saas.billing.dueAt": "Мӯҳлати пардохт",
    "saas.billing.paidAt": "Санаи пардохт",
    "saas.billing.period": "Давра",
    "saas.billing.amount": "Маблағ",
    "saas.billing.tax": "Андоз",
    "saas.billing.total": "Ҳамагӣ",
    "saas.billing.currency": "Асъор",
    "saas.billing.download": "Боргирии PDF",

    // --- пардохт ва маълумоти ҳисоб ---
    "saas.billing.paymentMethod": "Тарзи пардохт",
    "saas.billing.nextCharge": "Пардохти навбатӣ",
    "saas.billing.contactEmail": "Почтаи ҳисоббаробаркунӣ",
    "saas.billing.legalName": "Номи ҳуқуқӣ",
    "saas.billing.taxId": "РМА (рақами мушаххаси андозсупоранда)",
    "saas.billing.address": "Суроғаи ҳуқуқӣ",
    "saas.billing.overdue": "Мӯҳлати пардохт гузашт",
    "saas.billing.overdueHint": "Барои пешгирии боздошт ҳисобномаро пардохт кунед.",

    // --- ҳолати ҳисобнома ---
    "saas.invoiceStatus.draft": "Лоиҳа",
    "saas.invoiceStatus.open": "Кушода",
    "saas.invoiceStatus.paid": "Пардохта шуд",
    "saas.invoiceStatus.past_due": "Мӯҳлат гузашт",
    "saas.invoiceStatus.void": "Бекор карда шуд",
    "saas.invoiceStatus.refunded": "Баргардонида шуд",

    // --- ҳолати пардохт ---
    "saas.paymentStatus.pending": "Дар интизор",
    "saas.paymentStatus.succeeded": "Муваффақ",
    "saas.paymentStatus.failed": "Ноком",
    "saas.paymentStatus.refunded": "Баргардонида шуд",

    // --- тарзи пардохт ---
    "saas.paymentMethod.card": "Корти бонкӣ",
    "saas.paymentMethod.bank_transfer": "Интиқоли бонкӣ",
    "saas.paymentMethod.cash": "Нақдӣ",
    "saas.paymentMethod.invoice": "Бо ҳисобномаи ҳуқуқӣ",
  },

  ru: {
    "saas.billing.title": "Оплата",
    "saas.billing.subtitle": "Счета, способ оплаты и платёжные реквизиты.",
    "saas.billing.invoices": "Счета",
    "saas.billing.invoicesCaption": "Список счетов по подписке",
    "saas.billing.noInvoices": "Счетов пока нет",
    "saas.billing.noInvoicesHint": "Первый счёт формируется после окончания пробного периода.",

    "saas.billing.number": "Номер счёта",
    "saas.billing.issuedAt": "Дата выставления",
    "saas.billing.dueAt": "Срок оплаты",
    "saas.billing.paidAt": "Дата оплаты",
    "saas.billing.period": "Период",
    "saas.billing.amount": "Сумма",
    "saas.billing.tax": "Налог",
    "saas.billing.total": "Итого",
    "saas.billing.currency": "Валюта",
    "saas.billing.download": "Скачать PDF",

    "saas.billing.paymentMethod": "Способ оплаты",
    "saas.billing.nextCharge": "Следующее списание",
    "saas.billing.contactEmail": "Почта для счетов",
    "saas.billing.legalName": "Юридическое наименование",
    "saas.billing.taxId": "ИНН (налоговый номер)",
    "saas.billing.address": "Юридический адрес",
    "saas.billing.overdue": "Срок оплаты истёк",
    "saas.billing.overdueHint": "Оплатите счёт, чтобы избежать приостановки.",

    "saas.invoiceStatus.draft": "Черновик",
    "saas.invoiceStatus.open": "Открыт",
    "saas.invoiceStatus.paid": "Оплачен",
    "saas.invoiceStatus.past_due": "Просрочен",
    "saas.invoiceStatus.void": "Аннулирован",
    "saas.invoiceStatus.refunded": "Возвращён",

    "saas.paymentStatus.pending": "В ожидании",
    "saas.paymentStatus.succeeded": "Успешно",
    "saas.paymentStatus.failed": "Неуспешно",
    "saas.paymentStatus.refunded": "Возврат",

    "saas.paymentMethod.card": "Банковская карта",
    "saas.paymentMethod.bank_transfer": "Банковский перевод",
    "saas.paymentMethod.cash": "Наличные",
    "saas.paymentMethod.invoice": "По счёту для юрлица",
  },

  en: {
    "saas.billing.title": "Billing",
    "saas.billing.subtitle": "Invoices, payment method and billing details.",
    "saas.billing.invoices": "Invoices",
    "saas.billing.invoicesCaption": "List of subscription invoices",
    "saas.billing.noInvoices": "No invoices yet",
    "saas.billing.noInvoicesHint": "The first invoice is issued after the trial ends.",

    "saas.billing.number": "Invoice number",
    "saas.billing.issuedAt": "Issued at",
    "saas.billing.dueAt": "Due at",
    "saas.billing.paidAt": "Paid at",
    "saas.billing.period": "Period",
    "saas.billing.amount": "Amount",
    "saas.billing.tax": "Tax",
    "saas.billing.total": "Total",
    "saas.billing.currency": "Currency",
    "saas.billing.download": "Download PDF",

    "saas.billing.paymentMethod": "Payment method",
    "saas.billing.nextCharge": "Next charge",
    "saas.billing.contactEmail": "Billing email",
    "saas.billing.legalName": "Legal name",
    "saas.billing.taxId": "Tax id",
    "saas.billing.address": "Legal address",
    "saas.billing.overdue": "Payment is overdue",
    "saas.billing.overdueHint": "Pay the invoice to avoid suspension.",

    "saas.invoiceStatus.draft": "Draft",
    "saas.invoiceStatus.open": "Open",
    "saas.invoiceStatus.paid": "Paid",
    "saas.invoiceStatus.past_due": "Past due",
    "saas.invoiceStatus.void": "Void",
    "saas.invoiceStatus.refunded": "Refunded",

    "saas.paymentStatus.pending": "Pending",
    "saas.paymentStatus.succeeded": "Succeeded",
    "saas.paymentStatus.failed": "Failed",
    "saas.paymentStatus.refunded": "Refunded",

    "saas.paymentMethod.card": "Bank card",
    "saas.paymentMethod.bank_transfer": "Bank transfer",
    "saas.paymentMethod.cash": "Cash",
    "saas.paymentMethod.invoice": "Corporate invoice",
  },
};
