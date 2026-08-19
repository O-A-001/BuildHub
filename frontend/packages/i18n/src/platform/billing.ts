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
    // *** КАЛИДИ КӮҲНАИ `platform.billing.readOnly` БАРТАРАФ ШУД (17.2) ***
    // Матни он мегуфт: «ин бахш ТАНҲО ХОНИШ аст: тағйири обуна ва ҳисобнома
    // аз мизи кории худи ширкат мегузарад». Ин дигар рост нест ва бадтараш —
    // он ҳеҷ гоҳ пурра рост набуд: мизи кории ширкат сабти боҷи бонкиро
    // умуман надорад ва оператор ҳеҷ роҳи расидан ба он надошт.
    "platform.billing.mutationNotice":
      "Амалҳои ин саҳифа ВОҚЕИАНД ва фавран ба муштарӣ таъсир мерасонанд. Ҳисоби пул ҳамоно дар сервер мемонад — консол танҳо онро даъват мекунад ва ҳар амал дар журнали аудит бо номи шумо сабт мешавад.",
    "platform.billing.serverDecides":
      "Кадом амал иҷозат аст, СЕРВЕР қарор мегирад. Агар амал рад шавад, сабаби дақиқ дар ҳамин саҳифа нишон дода мешавад.",
    "platform.billing.idempotency":
      "Такрори тасодуфии дархост ҳуҷҷати дуюм намесозад: ҳар фиристодан калиди ягона мебарад.",
    "platform.billing.action.submit": "Тасдиқ",
    "platform.billing.action.close": "Пӯшидан",
    "platform.billing.saving": "Иҷро шуда истодааст…",
    "platform.billing.field.reason": "Сабаб",
    "platform.billing.field.reasonOptional": "Сабаб (ихтиёрӣ, ба журнал меравад)",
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

    // --- амалҳои обуна (17.2) ---
    "platform.subscriptions.action.changePlan": "Ивази план",
    "platform.subscriptions.action.cancel": "Бекор кардани обуна",
    "platform.subscriptions.action.reactivate": "Барқарор кардан",
    "platform.subscriptions.dialog.changePlan": "Ивази плани обуна",
    "platform.subscriptions.dialog.cancel": "Бекор кардани обуна",
    "platform.subscriptions.dialog.reactivate": "Барқарор кардани обуна",
    "platform.subscriptions.field.planCode": "Коди плани нав",
    "platform.subscriptions.field.planCodeHint":
      "Коди дақиқи каталог, масалан professional. Плани ношинос рад мешавад.",
    "platform.subscriptions.field.force": "Ҳатто ҳангоми зиёдатии ҳудуд иҷро шавад",
    "platform.subscriptions.field.forceHint":
      "Танҳо баъд аз дидани рӯйхати ҳудудҳои вайроншуда истифода баред: ширкат аз ҳудуди плани нав берун мемонад.",
    "platform.subscriptions.field.atPeriodEnd": "Дар охири давра бекор шавад",
    "platform.subscriptions.field.atPeriodEndHint":
      "Хомӯш кардани ин байрақ хидматро ФАВРАН мебандад — муштарӣ ҳамон лаҳза дастрасиро гум мекунад.",
    "platform.subscriptions.overLimits.title": "Ҳудудҳои вайроншудаи плани нав",
    "platform.subscriptions.overLimits.resource": "Ҳудуд",
    "platform.subscriptions.overLimits.current": "Истифодаи ҷорӣ",
    "platform.subscriptions.overLimits.limit": "Ҳадди плани нав",
    "platform.subscriptions.staleVersion":
      "Сатр аз ҷониби каси дигар тағйир ёфт. Саҳифаро нав кунед — версияи кӯҳна кори ҳамкорро пӯшонида наметавонад.",
    "platform.subscriptions.done": "Обуна нав шуд.",
    "platform.subscriptions.column.rowVersion": "Версия",

    // --- амалҳои ҳисобнома (17.2) ---
    "platform.invoices.action.create": "Ҳисобномаи дастӣ",
    "platform.invoices.action.issue": "Баровардан",
    "platform.invoices.action.void": "Бекор кардан",
    "platform.invoices.dialog.create": "Ҳисобномаи дастӣ",
    "platform.invoices.dialog.void": "Бекор кардани ҳисобнома",
    "platform.invoices.field.companyId": "ID-и ширкат",
    "platform.invoices.field.companyIdHint":
      "UUID-и ширкат. Онро аз саҳифаи «Ширкатҳо» нусхабардорӣ кунед.",
    "platform.invoices.field.periodStart": "Оғози давра",
    "platform.invoices.field.periodEnd": "Анҷоми давра",
    "platform.invoices.field.dueDate": "Мӯҳлати пардохт",
    "platform.invoices.field.currency": "Асъор",
    "platform.invoices.field.discount": "Тахфиф",
    "platform.invoices.field.tax": "Андоз",
    "platform.invoices.field.planCode": "Коди план (ихтиёрӣ)",
    "platform.invoices.field.issueNow": "Фавран бароварда шавад",
    "platform.invoices.field.issueNowHint":
      "Хомӯш бошад, ҳуҷҷат ҳамчун лоиҳа мемонад ва баъд бо тугмаи «Баровардан» мебарояд.",
    "platform.invoices.lines.title": "Сатрҳои ҳисобнома",
    "platform.invoices.lines.description": "Тавсиф",
    "platform.invoices.lines.quantity": "Миқдор",
    "platform.invoices.lines.unitPrice": "Нархи воҳид",
    "platform.invoices.lines.add": "Илова кардани сатр",
    "platform.invoices.lines.remove": "Хориҷ кардани сатр",
    "platform.invoices.lines.hint":
      "Ҷамъ дар СЕРВЕР ҳисоб мешавад — консол ҳеҷ рақами пулро зарб намекунад.",
    "platform.invoices.issueOnlyDraft": "Танҳо ҳуҷҷати лоиҳа бароварда мешавад.",
    "platform.invoices.voidReasonRequired": "Барои бекор кардан сабаб ҲАТМИСТ.",
    "platform.invoices.done": "Ҳисобнома нав шуд.",

    // --- сабти пардохт (17.2) ---
    "platform.payments.action.record": "Сабти пардохт",
    "platform.payments.dialog.record": "Сабти боҷи бонкӣ",
    "platform.payments.field.companyId": "ID-и ширкат",
    "platform.payments.field.invoiceId": "ID-и ҳисобнома (ихтиёрӣ)",
    "platform.payments.field.invoiceIdHint":
      "Холӣ монад, пардохт ҳамчун пешпардохти бе ҳисобнома сабт мешавад.",
    "platform.payments.field.amount": "Маблағ",
    "platform.payments.field.currency": "Асъор",
    "platform.payments.field.externalId": "Рақами амалиёти бонкӣ",
    "platform.payments.field.externalIdHint":
      "Тавсия мешавад: маҳз ҳамин рақам дар база ягона аст ва такрори ҳамон варақаро мебандад.",
    "platform.payments.field.reference": "Истинод (тикет, ҳуҷҷат)",
    "platform.payments.field.status": "Ҳолати пардохт",
    "platform.payments.field.failureReason": "Сабаби нокомӣ",
    "platform.payments.done": "Пардохт сабт шуд.",

    // --- амалҳои сатри пардохт (P0-2) ---
    //
    // Матни диалоги ТАСДИҚ ошкоро мегӯяд, ки ҳисобнома пардохтшуда мешавад:
    // «ОК»-и бемаъно операторро водор мекард худаш тахмин кунад, ки пас аз
    // зеркунӣ бо ҳисобномаи муштарӣ чӣ мешавад.
    "platform.payments.action.confirm": "Тасдиқ кардан",
    "platform.payments.action.reject": "Рад кардан",
    "platform.payments.action.refund": "Баргардонидани пул",
    "platform.payments.dialog.confirm": "Тасдиқи пардохт",
    "platform.payments.dialog.reject": "Рад кардани пардохт",
    "platform.payments.dialog.refund": "Баргардонидани пул",
    "platform.payments.confirmEffect":
      "Пардохт «гирифташуда» мешавад ва ҳисобномаи вобаста аз нав ҳисоб шуда, пардохтшуда қайд мегардад.",
    "platform.payments.rejectReasonRequired":
      "Барои рад кардан сабаб ҲАТМИСТ. Сатри радшуда ҳазф намешавад — он изи эъломияи бардурӯғро нигоҳ медорад.",
    "platform.payments.refundReasonRequired":
      "Барои баргардонидан сабаб ҲАТМИСТ. Танҳо баргардонидани ПУРРА — маблағи қисман дар сервер вуҷуд надорад.",
    "platform.payments.confirmDone": "Пардохт тасдиқ шуд.",
    "platform.payments.rejectDone": "Пардохт рад шуд.",
    "platform.payments.refundDone": "Пул баргардонида шуд.",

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
    "platform.billing.mutationNotice":
      "Действия на этой странице РЕАЛЬНЫЕ и сразу влияют на клиента. Расчёт денег по-прежнему остаётся на сервере — консоль лишь вызывает его, и каждое действие попадает в журнал аудита под вашим именем.",
    "platform.billing.serverDecides":
      "Какое действие разрешено, решает СЕРВЕР. Если действие отклонено, точная причина показывается на этой же странице.",
    "platform.billing.idempotency":
      "Случайный повтор запроса не создаёт второй документ: каждая отправка несёт уникальный ключ.",
    "platform.billing.action.submit": "Подтвердить",
    "platform.billing.action.close": "Закрыть",
    "platform.billing.saving": "Выполняется…",
    "platform.billing.field.reason": "Причина",
    "platform.billing.field.reasonOptional": "Причина (необязательно, попадёт в журнал)",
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

    "platform.subscriptions.action.changePlan": "Смена плана",
    "platform.subscriptions.action.cancel": "Отменить подписку",
    "platform.subscriptions.action.reactivate": "Восстановить",
    "platform.subscriptions.dialog.changePlan": "Смена плана подписки",
    "platform.subscriptions.dialog.cancel": "Отмена подписки",
    "platform.subscriptions.dialog.reactivate": "Восстановление подписки",
    "platform.subscriptions.field.planCode": "Код нового плана",
    "platform.subscriptions.field.planCodeHint":
      "Точный код из каталога, например professional. Неизвестный план будет отклонён.",
    "platform.subscriptions.field.force": "Выполнить даже при превышении лимитов",
    "platform.subscriptions.field.forceHint":
      "Используйте только после просмотра списка нарушенных лимитов: компания останется за пределами нового плана.",
    "platform.subscriptions.field.atPeriodEnd": "Отменить в конце периода",
    "platform.subscriptions.field.atPeriodEndHint":
      "Снятый флажок закрывает сервис НЕМЕДЛЕННО — клиент теряет доступ в тот же момент.",
    "platform.subscriptions.overLimits.title": "Нарушенные лимиты нового плана",
    "platform.subscriptions.overLimits.resource": "Лимит",
    "platform.subscriptions.overLimits.current": "Текущее потребление",
    "platform.subscriptions.overLimits.limit": "Предел нового плана",
    "platform.subscriptions.staleVersion":
      "Запись изменил другой пользователь. Обновите страницу — устаревшая версия не может перезаписать чужую правку.",
    "platform.subscriptions.done": "Подписка обновлена.",
    "platform.subscriptions.column.rowVersion": "Версия",

    "platform.invoices.action.create": "Ручной счёт",
    "platform.invoices.action.issue": "Выставить",
    "platform.invoices.action.void": "Аннулировать",
    "platform.invoices.dialog.create": "Ручной счёт",
    "platform.invoices.dialog.void": "Аннулирование счёта",
    "platform.invoices.field.companyId": "ID компании",
    "platform.invoices.field.companyIdHint":
      "UUID компании. Скопируйте его со страницы «Компании».",
    "platform.invoices.field.periodStart": "Начало периода",
    "platform.invoices.field.periodEnd": "Конец периода",
    "platform.invoices.field.dueDate": "Срок оплаты",
    "platform.invoices.field.currency": "Валюта",
    "platform.invoices.field.discount": "Скидка",
    "platform.invoices.field.tax": "Налог",
    "platform.invoices.field.planCode": "Код плана (необязательно)",
    "platform.invoices.field.issueNow": "Выставить сразу",
    "platform.invoices.field.issueNowHint":
      "Если флажок снят, документ останется черновиком и выйдет позже кнопкой «Выставить».",
    "platform.invoices.lines.title": "Строки счёта",
    "platform.invoices.lines.description": "Описание",
    "platform.invoices.lines.quantity": "Количество",
    "platform.invoices.lines.unitPrice": "Цена за единицу",
    "platform.invoices.lines.add": "Добавить строку",
    "platform.invoices.lines.remove": "Удалить строку",
    "platform.invoices.lines.hint":
      "Итог считается на СЕРВЕРЕ — консоль не умножает денежные значения.",
    "platform.invoices.issueOnlyDraft": "Выставляется только черновик.",
    "platform.invoices.voidReasonRequired": "Для аннулирования причина ОБЯЗАТЕЛЬНА.",
    "platform.invoices.done": "Счёт обновлён.",

    "platform.payments.action.record": "Записать платёж",
    "platform.payments.dialog.record": "Запись банковского платежа",
    "platform.payments.field.companyId": "ID компании",
    "platform.payments.field.invoiceId": "ID счёта (необязательно)",
    "platform.payments.field.invoiceIdHint":
      "Если оставить пустым, платёж записывается как предоплата без счёта.",
    "platform.payments.field.amount": "Сумма",
    "platform.payments.field.currency": "Валюта",
    "platform.payments.field.externalId": "Номер банковской операции",
    "platform.payments.field.externalIdHint":
      "Рекомендуется: именно этот номер уникален в базе и блокирует повтор той же выписки.",
    "platform.payments.field.reference": "Ссылка (тикет, документ)",
    "platform.payments.field.status": "Статус платежа",
    "platform.payments.field.failureReason": "Причина отказа",
    "platform.payments.done": "Платёж записан.",

    "platform.payments.action.confirm": "Подтвердить",
    "platform.payments.action.reject": "Отклонить",
    "platform.payments.action.refund": "Вернуть деньги",
    "platform.payments.dialog.confirm": "Подтверждение платежа",
    "platform.payments.dialog.reject": "Отклонение платежа",
    "platform.payments.dialog.refund": "Возврат денег",
    "platform.payments.confirmEffect":
      "Платёж станет «получен», связанный счёт будет пересчитан и отмечен оплаченным.",
    "platform.payments.rejectReasonRequired":
      "Для отклонения причина ОБЯЗАТЕЛЬНА. Отклонённая запись не удаляется — она хранит след ложного заявления.",
    "platform.payments.refundReasonRequired":
      "Для возврата причина ОБЯЗАТЕЛЬНА. Возврат только ПОЛНЫЙ — частичной суммы на сервере нет.",
    "platform.payments.confirmDone": "Платёж подтверждён.",
    "platform.payments.rejectDone": "Платёж отклонён.",
    "platform.payments.refundDone": "Деньги возвращены.",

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
    "platform.billing.mutationNotice":
      "The actions on this page are REAL and affect the customer immediately. Money is still computed on the server — the console only calls it, and every action is written to the audit log under your name.",
    "platform.billing.serverDecides":
      "The SERVER decides which action is allowed. If an action is refused, the exact reason is shown on this page.",
    "platform.billing.idempotency":
      "An accidental retry never creates a second document: every submission carries a unique key.",
    "platform.billing.action.submit": "Confirm",
    "platform.billing.action.close": "Close",
    "platform.billing.saving": "Working…",
    "platform.billing.field.reason": "Reason",
    "platform.billing.field.reasonOptional": "Reason (optional, goes to the audit log)",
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

    "platform.subscriptions.action.changePlan": "Change plan",
    "platform.subscriptions.action.cancel": "Cancel subscription",
    "platform.subscriptions.action.reactivate": "Reactivate",
    "platform.subscriptions.dialog.changePlan": "Change the subscription plan",
    "platform.subscriptions.dialog.cancel": "Cancel the subscription",
    "platform.subscriptions.dialog.reactivate": "Reactivate the subscription",
    "platform.subscriptions.field.planCode": "New plan code",
    "platform.subscriptions.field.planCodeHint":
      "The exact catalogue code, for example professional. An unknown plan is refused.",
    "platform.subscriptions.field.force": "Proceed even when limits are exceeded",
    "platform.subscriptions.field.forceHint":
      "Use only after reading the list of breached limits: the company will stay outside the new plan's limits.",
    "platform.subscriptions.field.atPeriodEnd": "Cancel at the end of the period",
    "platform.subscriptions.field.atPeriodEndHint":
      "Clearing this flag closes the service IMMEDIATELY — the customer loses access at that moment.",
    "platform.subscriptions.overLimits.title": "Limits breached by the new plan",
    "platform.subscriptions.overLimits.resource": "Limit",
    "platform.subscriptions.overLimits.current": "Current usage",
    "platform.subscriptions.overLimits.limit": "New plan cap",
    "platform.subscriptions.staleVersion":
      "Another user changed this row. Reload the page — a stale version cannot overwrite someone else's edit.",
    "platform.subscriptions.done": "The subscription was updated.",
    "platform.subscriptions.column.rowVersion": "Version",

    "platform.invoices.action.create": "Manual invoice",
    "platform.invoices.action.issue": "Issue",
    "platform.invoices.action.void": "Void",
    "platform.invoices.dialog.create": "Manual invoice",
    "platform.invoices.dialog.void": "Void the invoice",
    "platform.invoices.field.companyId": "Company ID",
    "platform.invoices.field.companyIdHint":
      "The company UUID. Copy it from the Companies page.",
    "platform.invoices.field.periodStart": "Period start",
    "platform.invoices.field.periodEnd": "Period end",
    "platform.invoices.field.dueDate": "Due date",
    "platform.invoices.field.currency": "Currency",
    "platform.invoices.field.discount": "Discount",
    "platform.invoices.field.tax": "Tax",
    "platform.invoices.field.planCode": "Plan code (optional)",
    "platform.invoices.field.issueNow": "Issue immediately",
    "platform.invoices.field.issueNowHint":
      "When cleared, the document stays a draft and is released later with the Issue button.",
    "platform.invoices.lines.title": "Invoice lines",
    "platform.invoices.lines.description": "Description",
    "platform.invoices.lines.quantity": "Quantity",
    "platform.invoices.lines.unitPrice": "Unit price",
    "platform.invoices.lines.add": "Add a line",
    "platform.invoices.lines.remove": "Remove the line",
    "platform.invoices.lines.hint":
      "The total is computed on the SERVER — the console never multiplies money.",
    "platform.invoices.issueOnlyDraft": "Only a draft document can be issued.",
    "platform.invoices.voidReasonRequired": "Voiding REQUIRES a reason.",
    "platform.invoices.done": "The invoice was updated.",

    "platform.payments.action.record": "Record a payment",
    "platform.payments.dialog.record": "Record a bank payment",
    "platform.payments.field.companyId": "Company ID",
    "platform.payments.field.invoiceId": "Invoice ID (optional)",
    "platform.payments.field.invoiceIdHint":
      "Left empty, the payment is recorded as a prepayment without an invoice.",
    "platform.payments.field.amount": "Amount",
    "platform.payments.field.currency": "Currency",
    "platform.payments.field.externalId": "Bank transaction id",
    "platform.payments.field.externalIdHint":
      "Recommended: this id is unique in the database and blocks a repeat of the same statement.",
    "platform.payments.field.reference": "Reference (ticket, document)",
    "platform.payments.field.status": "Payment status",
    "platform.payments.field.failureReason": "Failure reason",
    "platform.payments.done": "The payment was recorded.",

    "platform.payments.action.confirm": "Confirm",
    "platform.payments.action.reject": "Reject",
    "platform.payments.action.refund": "Refund",
    "platform.payments.dialog.confirm": "Confirm the payment",
    "platform.payments.dialog.reject": "Reject the payment",
    "platform.payments.dialog.refund": "Refund the payment",
    "platform.payments.confirmEffect":
      "The payment becomes «succeeded», and the linked invoice is recalculated and marked paid.",
    "platform.payments.rejectReasonRequired":
      "Rejecting REQUIRES a reason. The rejected row is not deleted — it keeps the trace of the false claim.",
    "platform.payments.refundReasonRequired":
      "Refunding REQUIRES a reason. The refund is always FULL — a partial amount does not exist on the server.",
    "platform.payments.confirmDone": "The payment was confirmed.",
    "platform.payments.rejectDone": "The payment was rejected.",
    "platform.payments.refundDone": "The payment was refunded.",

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
