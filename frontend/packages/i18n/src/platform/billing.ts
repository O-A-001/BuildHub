// Биллинги ПЛАТФОРМА (11.19) — обунаҳо, ҳисобномаҳо, пардохтҳо ва ҷамъбаст.
//
// *** ЧАРО ҲЕҶ КАЛИДИ «БЕКОР КАРДАН»/«ПАРДОХТШУДА КАРДАН» ИН ҶО НЕСТ ***
// Дар сарҳади платформа ҳеҷ endpoint-и мутатсия вуҷуд НАДОРАД: ҳар чор роҳ
// (`subscriptions/`, `invoices/`, `payments/`, `billing/summary/`) ТАНҲО
// ХОНИШ мебошанд ва `ReadOnlyPlatformPermission` ҳар методи ғайри-SAFE-ро
// рад мекунад. Матни тугмае, ки endpoint надорад, аз набудани тугма БАДТАР
// аст — оператор онро мезад ва 405 мегирифт. Ба ҷои он ҳама ҷо «Кушодани
// ширкат» ҳаст.
//
// Ин файл се гурӯҳи enum-ро соҳибӣ мекунад:
//   `platform.invoiceStatus.*`   <- `InvoiceStatus`  (шаш ҳолат);
//   `platform.paymentStatus.*`   <- `PaymentStatus`  (чор ҳолат);
//   `platform.paymentProvider.*` <- калидҳои `PROVIDERS` (ҳозир танҳо
//                                   `manual`).
//
// *** ЧАРО `manual` НИШОНАИ ОШКОР ДОРАД ***
// `ManualProvider` ягона татбиқи ҷорист ва он маънои «пардохт ДАСТӢ сабт
// шуд»-ро дорад, на тасдиқи бонк. Бе нишонаи ошкор оператор рақами дастӣ
// воридшударо ҳамчун ҳуҷҷати расмӣ мехонд.

import type { PlatformNamespace } from "./types";

export const billing: PlatformNamespace = {
  tg: {
    // --- ҷамъбасти биллинг (дар саҳифаи асосӣ) ---
    "platform.billing.title": "Биллинг",
    "platform.billing.summary.mrr": "MRR",
    "platform.billing.summary.arr": "ARR",
    "platform.billing.summary.activeSubscriptions": "Обунаҳои фаъол",
    "platform.billing.summary.trialsEnding": "Trial-ҳои тамомшаванда",
    "platform.billing.summary.trialsEndingHint":
      "Trial-ҳое, ки мӯҳлаташон дар тирезаи наздик тамом мешавад — рӯйхати «занг задан лозим».",
    "platform.billing.summary.overdueInvoices": "Ҳисобномаҳои мӯҳлатгузашта",
    "platform.billing.summary.paidThisMonth": "Дар ин моҳ гирифта шуд",
    "platform.billing.summary.churn": "Рафтани муштарӣ",
    "platform.billing.summary.serverComputed":
      "Ҳамаи рақамҳо дар сервер ҳисоб мешаванд ва айнан нишон дода мешаванд.",
    "platform.billing.summary.count": "Шумора",
    "platform.billing.summary.amount": "Маблағ",
    "platform.billing.summary.period": "Давра",
    "platform.billing.readOnly":
      "Ин бахш ТАНҲО ХОНИШ аст: тағйири обуна ва ҳисобнома аз мизи кории худи ширкат мегузарад.",
    "platform.billing.openCompany": "Кушодани ширкат",

    // --- обунаҳо ---
    "platform.subscriptions.title": "Обунаҳо",
    "platform.subscriptions.subtitle": "Ҳамаи обунаҳои платформа",
    "platform.subscriptions.searchLabel": "Ҷустуҷӯ",
    "platform.subscriptions.searchPlaceholder": "Ном ё slug-и ширкат",
    "platform.subscriptions.filter.status": "Ҳолат",
    "platform.subscriptions.filter.planCode": "Коди план",
    "platform.subscriptions.filter.trial": "Танҳо санҷишӣ",
    "platform.subscriptions.filter.pastDue": "Танҳо қарздор",
    "platform.subscriptions.filter.pastDueHint":
      "«Қарздор» ҳам «Пул наомад» ва ҳам «Давраи имтиёз»-ро мегирад.",
    "platform.subscriptions.column.company": "Ширкат",
    "platform.subscriptions.column.plan": "План",
    "platform.subscriptions.column.status": "Ҳолат",
    "platform.subscriptions.column.billingPeriod": "Давра",
    "platform.subscriptions.column.trialEndsAt": "Санҷишӣ то",
    "platform.subscriptions.column.currentPeriodEnd": "Охири давра",
    "platform.subscriptions.column.renewal": "Навсозӣ",
    "platform.subscriptions.column.graceUntil": "Имтиёз то",
    "platform.subscriptions.column.mrr": "MRR",
    "platform.subscriptions.renewal.auto": "Худкор",
    "platform.subscriptions.renewal.cancels": "Дар охири давра қатъ мешавад",
    "platform.subscriptions.noPlan": "План нест",

    // --- ҳисобномаҳо ---
    "platform.invoices.title": "Ҳисобномаҳо",
    "platform.invoices.subtitle": "Ҳисобномаҳои платформа ба ширкатҳо",
    "platform.invoices.searchLabel": "Ҷустуҷӯ",
    "platform.invoices.searchPlaceholder": "Рақами ҳисобнома ё номи ширкат",
    "platform.invoices.filter.status": "Ҳолат",
    "platform.invoices.filter.issuedFrom": "Содир шуд аз",
    "platform.invoices.filter.issuedTo": "Содир шуд то",
    "platform.invoices.filter.overdue": "Танҳо мӯҳлатгузашта",
    "platform.invoices.filter.currency": "Асъор",
    "platform.invoices.column.number": "Рақам",
    "platform.invoices.column.company": "Ширкат",
    "platform.invoices.column.period": "Давра",
    "platform.invoices.column.subtotal": "Ҷамъи пеш аз андоз",
    "platform.invoices.column.discount": "Тахфиф",
    "platform.invoices.column.tax": "Андоз",
    "platform.invoices.column.total": "Ҷамъ",
    "platform.invoices.column.amountPaid": "Пардохтшуда",
    "platform.invoices.column.amountDue": "Қарз",
    "platform.invoices.column.status": "Ҳолат",
    "platform.invoices.column.dueDate": "Мӯҳлат",
    "platform.invoices.column.issuedAt": "Содир шуд",

    // --- пардохтҳо ---
    "platform.payments.title": "Пардохтҳо",
    "platform.payments.subtitle": "Дафтари пардохтҳои платформа",
    "platform.payments.filter.status": "Ҳолат",
    "platform.payments.filter.provider": "Provider",
    "platform.payments.filter.currency": "Асъор",
    "platform.payments.filter.receivedFrom": "Гирифта шуд аз",
    "platform.payments.filter.receivedTo": "Гирифта шуд то",
    "platform.payments.column.company": "Ширкат",
    "platform.payments.column.invoice": "Ҳисобнома",
    "platform.payments.column.provider": "Provider",
    "platform.payments.column.amount": "Маблағ",
    "platform.payments.column.status": "Ҳолат",
    "platform.payments.column.externalId": "Рамзи provider",
    "platform.payments.column.receivedAt": "Гирифта шуд",
    "platform.payments.column.failureReason": "Сабаби нокомӣ",
    "platform.payments.manualBadge": "Сабти дастӣ",
    "platform.payments.manualHint":
      "Пардохт ДАСТӢ сабт шудааст — ин тасдиқи худкори provider нест.",
    "platform.payments.externalIdMasked":
      "Рамзи provider кӯтоҳ карда шудааст: танҳо аломатҳои охир нишон дода мешаванд.",
    "platform.payments.noInvoice": "Бе ҳисобнома",

    // --- enum: ҳолати ҳисобнома ---
    "platform.invoiceStatus.draft": "Лоиҳа",
    "platform.invoiceStatus.open": "Кушода",
    "platform.invoiceStatus.paid": "Пардохтшуда",
    "platform.invoiceStatus.past_due": "Мӯҳлатгузашта",
    "platform.invoiceStatus.void": "Бекоршуда",
    "platform.invoiceStatus.refunded": "Баргардонидашуда",

    // --- enum: ҳолати пардохт ---
    "platform.paymentStatus.pending": "Дар интизор",
    "platform.paymentStatus.succeeded": "Муваффақ",
    "platform.paymentStatus.failed": "Ноком",
    "platform.paymentStatus.refunded": "Баргардонидашуда",

    // --- enum: provider ---
    "platform.paymentProvider.manual": "Дастӣ",
  },

  ru: {
    "platform.billing.title": "Биллинг",
    "platform.billing.summary.mrr": "MRR",
    "platform.billing.summary.arr": "ARR",
    "platform.billing.summary.activeSubscriptions": "Активные подписки",
    "platform.billing.summary.trialsEnding": "Пробные периоды на исходе",
    "platform.billing.summary.trialsEndingHint":
      "Пробные периоды, истекающие в ближайшем окне, — список «нужно позвонить».",
    "platform.billing.summary.overdueInvoices": "Просроченные счета",
    "platform.billing.summary.paidThisMonth": "Получено в этом месяце",
    "platform.billing.summary.churn": "Отток клиентов",
    "platform.billing.summary.serverComputed":
      "Все числа считаются на сервере и показываются как есть.",
    "platform.billing.summary.count": "Количество",
    "platform.billing.summary.amount": "Сумма",
    "platform.billing.summary.period": "Период",
    "platform.billing.readOnly":
      "Раздел ТОЛЬКО ДЛЯ ЧТЕНИЯ: изменение подписки и счёта идёт через рабочий стол самой компании.",
    "platform.billing.openCompany": "Открыть компанию",

    "platform.subscriptions.title": "Подписки",
    "platform.subscriptions.subtitle": "Все подписки платформы",
    "platform.subscriptions.searchLabel": "Поиск",
    "platform.subscriptions.searchPlaceholder": "Название или slug компании",
    "platform.subscriptions.filter.status": "Статус",
    "platform.subscriptions.filter.planCode": "Код плана",
    "platform.subscriptions.filter.trial": "Только пробные",
    "platform.subscriptions.filter.pastDue": "Только должники",
    "platform.subscriptions.filter.pastDueHint":
      "«Должники» включают и «Просрочена», и «Льготный период».",
    "platform.subscriptions.column.company": "Компания",
    "platform.subscriptions.column.plan": "План",
    "platform.subscriptions.column.status": "Статус",
    "platform.subscriptions.column.billingPeriod": "Период",
    "platform.subscriptions.column.trialEndsAt": "Пробный до",
    "platform.subscriptions.column.currentPeriodEnd": "Конец периода",
    "platform.subscriptions.column.renewal": "Продление",
    "platform.subscriptions.column.graceUntil": "Льгота до",
    "platform.subscriptions.column.mrr": "MRR",
    "platform.subscriptions.renewal.auto": "Автоматически",
    "platform.subscriptions.renewal.cancels": "Прекратится в конце периода",
    "platform.subscriptions.noPlan": "Нет плана",

    "platform.invoices.title": "Счета",
    "platform.invoices.subtitle": "Счета платформы компаниям",
    "platform.invoices.searchLabel": "Поиск",
    "platform.invoices.searchPlaceholder": "Номер счёта или название компании",
    "platform.invoices.filter.status": "Статус",
    "platform.invoices.filter.issuedFrom": "Выставлен с",
    "platform.invoices.filter.issuedTo": "Выставлен по",
    "platform.invoices.filter.overdue": "Только просроченные",
    "platform.invoices.filter.currency": "Валюта",
    "platform.invoices.column.number": "Номер",
    "platform.invoices.column.company": "Компания",
    "platform.invoices.column.period": "Период",
    "platform.invoices.column.subtotal": "Сумма без налога",
    "platform.invoices.column.discount": "Скидка",
    "platform.invoices.column.tax": "Налог",
    "platform.invoices.column.total": "Итого",
    "platform.invoices.column.amountPaid": "Оплачено",
    "platform.invoices.column.amountDue": "Долг",
    "platform.invoices.column.status": "Статус",
    "platform.invoices.column.dueDate": "Срок",
    "platform.invoices.column.issuedAt": "Выставлен",

    "platform.payments.title": "Платежи",
    "platform.payments.subtitle": "Журнал платежей платформы",
    "platform.payments.filter.status": "Статус",
    "platform.payments.filter.provider": "Provider",
    "platform.payments.filter.currency": "Валюта",
    "platform.payments.filter.receivedFrom": "Получен с",
    "platform.payments.filter.receivedTo": "Получен по",
    "platform.payments.column.company": "Компания",
    "platform.payments.column.invoice": "Счёт",
    "platform.payments.column.provider": "Provider",
    "platform.payments.column.amount": "Сумма",
    "platform.payments.column.status": "Статус",
    "platform.payments.column.externalId": "Код provider",
    "platform.payments.column.receivedAt": "Получен",
    "platform.payments.column.failureReason": "Причина отказа",
    "platform.payments.manualBadge": "Запись вручную",
    "platform.payments.manualHint":
      "Платёж записан ВРУЧНУЮ — это не автоматическое подтверждение provider.",
    "platform.payments.externalIdMasked":
      "Код provider сокращён: показаны только последние символы.",
    "platform.payments.noInvoice": "Без счёта",

    "platform.invoiceStatus.draft": "Черновик",
    "platform.invoiceStatus.open": "Открыт",
    "platform.invoiceStatus.paid": "Оплачен",
    "platform.invoiceStatus.past_due": "Просрочен",
    "platform.invoiceStatus.void": "Аннулирован",
    "platform.invoiceStatus.refunded": "Возвращён",

    "platform.paymentStatus.pending": "В ожидании",
    "platform.paymentStatus.succeeded": "Успешно",
    "platform.paymentStatus.failed": "Не прошёл",
    "platform.paymentStatus.refunded": "Возвращён",

    "platform.paymentProvider.manual": "Вручную",
  },

  en: {
    "platform.billing.title": "Billing",
    "platform.billing.summary.mrr": "MRR",
    "platform.billing.summary.arr": "ARR",
    "platform.billing.summary.activeSubscriptions": "Active subscriptions",
    "platform.billing.summary.trialsEnding": "Trials ending",
    "platform.billing.summary.trialsEndingHint":
      "Trials expiring inside the upcoming window — the «call them» list.",
    "platform.billing.summary.overdueInvoices": "Overdue invoices",
    "platform.billing.summary.paidThisMonth": "Collected this month",
    "platform.billing.summary.churn": "Customer churn",
    "platform.billing.summary.serverComputed":
      "Every number is computed on the server and shown verbatim.",
    "platform.billing.summary.count": "Count",
    "platform.billing.summary.amount": "Amount",
    "platform.billing.summary.period": "Period",
    "platform.billing.readOnly":
      "This area is READ-ONLY: subscription and invoice changes go through the company workspace.",
    "platform.billing.openCompany": "Open company",

    "platform.subscriptions.title": "Subscriptions",
    "platform.subscriptions.subtitle": "Every subscription on the platform",
    "platform.subscriptions.searchLabel": "Search",
    "platform.subscriptions.searchPlaceholder": "Company name or slug",
    "platform.subscriptions.filter.status": "Status",
    "platform.subscriptions.filter.planCode": "Plan code",
    "platform.subscriptions.filter.trial": "Trial only",
    "platform.subscriptions.filter.pastDue": "Behind on payment only",
    "platform.subscriptions.filter.pastDueHint":
      "«Behind on payment» covers both «Past due» and «Grace period».",
    "platform.subscriptions.column.company": "Company",
    "platform.subscriptions.column.plan": "Plan",
    "platform.subscriptions.column.status": "Status",
    "platform.subscriptions.column.billingPeriod": "Period",
    "platform.subscriptions.column.trialEndsAt": "Trial ends",
    "platform.subscriptions.column.currentPeriodEnd": "Period ends",
    "platform.subscriptions.column.renewal": "Renewal",
    "platform.subscriptions.column.graceUntil": "Grace until",
    "platform.subscriptions.column.mrr": "MRR",
    "platform.subscriptions.renewal.auto": "Automatic",
    "platform.subscriptions.renewal.cancels": "Stops at period end",
    "platform.subscriptions.noPlan": "No plan",

    "platform.invoices.title": "Invoices",
    "platform.invoices.subtitle": "Platform invoices issued to companies",
    "platform.invoices.searchLabel": "Search",
    "platform.invoices.searchPlaceholder": "Invoice number or company name",
    "platform.invoices.filter.status": "Status",
    "platform.invoices.filter.issuedFrom": "Issued from",
    "platform.invoices.filter.issuedTo": "Issued to",
    "platform.invoices.filter.overdue": "Overdue only",
    "platform.invoices.filter.currency": "Currency",
    "platform.invoices.column.number": "Number",
    "platform.invoices.column.company": "Company",
    "platform.invoices.column.period": "Period",
    "platform.invoices.column.subtotal": "Subtotal",
    "platform.invoices.column.discount": "Discount",
    "platform.invoices.column.tax": "Tax",
    "platform.invoices.column.total": "Total",
    "platform.invoices.column.amountPaid": "Paid",
    "platform.invoices.column.amountDue": "Due",
    "platform.invoices.column.status": "Status",
    "platform.invoices.column.dueDate": "Due date",
    "platform.invoices.column.issuedAt": "Issued",

    "platform.payments.title": "Payments",
    "platform.payments.subtitle": "The platform payment ledger",
    "platform.payments.filter.status": "Status",
    "platform.payments.filter.provider": "Provider",
    "platform.payments.filter.currency": "Currency",
    "platform.payments.filter.receivedFrom": "Received from",
    "platform.payments.filter.receivedTo": "Received to",
    "platform.payments.column.company": "Company",
    "platform.payments.column.invoice": "Invoice",
    "platform.payments.column.provider": "Provider",
    "platform.payments.column.amount": "Amount",
    "platform.payments.column.status": "Status",
    "platform.payments.column.externalId": "Provider reference",
    "platform.payments.column.receivedAt": "Received",
    "platform.payments.column.failureReason": "Failure reason",
    "platform.payments.manualBadge": "Recorded by hand",
    "platform.payments.manualHint":
      "This payment was recorded MANUALLY — it is not an automatic provider confirmation.",
    "platform.payments.externalIdMasked":
      "The provider reference is shortened: only the trailing characters are shown.",
    "platform.payments.noInvoice": "No invoice",

    "platform.invoiceStatus.draft": "Draft",
    "platform.invoiceStatus.open": "Open",
    "platform.invoiceStatus.paid": "Paid",
    "platform.invoiceStatus.past_due": "Past due",
    "platform.invoiceStatus.void": "Void",
    "platform.invoiceStatus.refunded": "Refunded",

    "platform.paymentStatus.pending": "Pending",
    "platform.paymentStatus.succeeded": "Succeeded",
    "platform.paymentStatus.failed": "Failed",
    "platform.paymentStatus.refunded": "Refunded",

    "platform.paymentProvider.manual": "Manual",
  },
};
