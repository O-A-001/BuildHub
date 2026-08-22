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

    // --- чоп ва боргирӣ (P0-3) ---
    // *** ЧАРО ИН ҶО «PDF» НЕСТ ***
    // Дар лоиҳа рендери PDF ҚАСДАН вуҷуд надорад (`views_billing`-и backend
    // ва `executive/services_reports` ҳарду ҳамин қарорро сабт кардаанд):
    // `GET /billing/invoices/{id}/download/` HTML-и барои чоп омода медиҳад.
    // Калиди пешина `saas.billing.download` дар ҳар се забон «Боргирии PDF»
    // мегуфт ва тугма танҳо `window.print()`-ро даъват мекард — дурӯғи
    // мустақим. Ҳамон намунаи `executive.review.print`/`printHint`.
    "saas.billing.view": "Дидан",
    "saas.billing.print": "Чоп",
    "saas.billing.printHint":
      "Чоп дар браузер иҷро мешавад — аз ҳамон ҷо ҳуҷҷатро ҳамчун PDF нигоҳ доштан мумкин аст. Худи система файли PDF намесозад.",

    // --- пардохт ва маълумоти ҳисоб ---
    "saas.billing.paymentMethod": "Тарзи пардохт",
    "saas.billing.nextCharge": "Пардохти навбатӣ",
    "saas.billing.contactEmail": "Почтаи ҳисоббаробаркунӣ",
    "saas.billing.legalName": "Номи ҳуқуқӣ",
    "saas.billing.taxId": "РМА (рақами мушаххаси андозсупоранда)",
    "saas.billing.address": "Суроғаи ҳуқуқӣ",
    "saas.billing.city": "Шаҳр",
    "saas.billing.country": "Кишвар",
    "saas.billing.notes": "Эзоҳ",

    // --- формаи реквизитҳо (P0-2) ---
    // Backend хатои МАХСУСИ `422 billing_profile_required` мебарорад маҳз
    // барои он ки UI ҳамин формаро кушояд (`views_billing.BillingProfileView`).
    // Бе форма он хато корбарро ба ҷои холӣ мебурд ва гардиши ҳисобнома баста
    // мемонд: `services_billing.require_profile` ҳисобномаро намебарорад.
    "saas.billing.profile": "Реквизитҳои ҳисоббаробаркунӣ",
    "saas.billing.profileHint":
      "Ҳамин маълумот ба ҳар ҳисобномаи обуна дохил мешавад ва аз профили намоишии ширкат ҶУДОст.",
    "saas.billing.profileMissing": "Реквизитҳо ҳанӯз пур нашудаанд",
    "saas.billing.profileMissingHint":
      "То пур кардани онҳо ҳисобномаи обуна барорида намешавад.",
    "saas.billing.profileEdit": "Тағйир додани реквизитҳо",
    "saas.billing.profileFill": "Пур кардани реквизитҳо",
    "saas.billing.profileSaved": "Реквизитҳо нигоҳ дошта шуданд.",
    "saas.billing.legalNameHint":
      "Ном маҳз ҳамон тавре, ки дар ҳуҷҷати бақайдгирӣ навишта шудааст.",
    "saas.billing.contactEmailHint":
      "Ҳисобнома ва огоҳии пардохт ба ҳамин суроға мераванд — он метавонад почтаи муҳосиб бошад, на почтаи соҳиб.",
    "saas.billing.currencyHint":
      "Коди сеҳарфаи асъор. Рӯйхати иҷозатдодашударо сервер месанҷад.",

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
    // `stripe` provider-и ВОҚЕИСТ (`BillingPayment.Provider.STRIPE`) ва
    // `paymentMethodKey` онро ба ҳеҷ калиди дигар намебарад — бе ин сатр
    // корбар коди хоми `saas.paymentMethod.stripe`-ро дар экран медид.
    "saas.paymentMethod.stripe": "Корти бонкӣ (Stripe)",

    // --- пардохти ҳисобнома (P0-1) ---
    // Ду ЯГОНА сарҳади пули муштарӣ: `checkout` ва `declare-payment`.
    // Матн ошкоро мегӯяд, ки эъломия ТАСДИҚ НЕСТ — вагарна муштарӣ
    // ҳисобномаро баста мешумурд ва боздошти минбаъда ғайричашмдошт мешуд.
    "saas.billing.pay": "Пардохт",
    "saas.billing.payTitle": "Пардохти ҳисобнома",
    "saas.billing.payHint": "Боҷро гузаронед ва рақами онро дар поён нависед. Оператор онро бо дафтари бонк муқоиса карда, тасдиқ мекунад.",
    "saas.billing.demoProvider": "Сандуқи НАМОИШӢ — пули ҳақиқӣ гирифта намешавад.",
    "saas.billing.checkoutOpen": "Гузаштан ба саҳифаи пардохт",
    "saas.billing.paymentInstructions": "Дастури пардохт",
    "saas.billing.declareTitle": "Эъломияи боҷи бонкӣ",
    "saas.billing.declareAmount": "Маблағи гузаронидашуда",
    "saas.billing.declareReference": "Рақами боҷи бонкӣ",
    "saas.billing.declareReferenceHint": "Оператор эъломияро маҳз бо ин рақам ба сатри дафтари бонк мебандад — бе он тасдиқ ба тахмин табдил меёфт.",
    "saas.billing.declareSubmit": "Эълони пардохт",
    "saas.billing.declarePending": "Эъломия қабул шуд. Ҳисобнома то тасдиқи оператор КУШОДА мемонад.",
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

    "saas.billing.view": "Просмотр",
    "saas.billing.print": "Печать",
    "saas.billing.printHint":
      "Печать выполняется браузером — оттуда же документ можно сохранить в PDF. Сама система файл PDF не формирует.",

    "saas.billing.paymentMethod": "Способ оплаты",
    "saas.billing.nextCharge": "Следующее списание",
    "saas.billing.contactEmail": "Почта для счетов",
    "saas.billing.legalName": "Юридическое наименование",
    "saas.billing.taxId": "ИНН (налоговый номер)",
    "saas.billing.address": "Юридический адрес",
    "saas.billing.city": "Город",
    "saas.billing.country": "Страна",
    "saas.billing.notes": "Примечание",

    "saas.billing.profile": "Платёжные реквизиты",
    "saas.billing.profileHint":
      "Эти данные попадают в каждый счёт по подписке и хранятся ОТДЕЛЬНО от карточки компании.",
    "saas.billing.profileMissing": "Реквизиты ещё не заполнены",
    "saas.billing.profileMissingHint":
      "Пока они пустые, счёт по подписке не выставляется.",
    "saas.billing.profileEdit": "Изменить реквизиты",
    "saas.billing.profileFill": "Заполнить реквизиты",
    "saas.billing.profileSaved": "Реквизиты сохранены.",
    "saas.billing.legalNameHint":
      "Название ровно так, как оно записано в регистрационных документах.",
    "saas.billing.contactEmailHint":
      "Счета и уведомления об оплате уходят на этот адрес — это может быть почта бухгалтера, а не владельца.",
    "saas.billing.currencyHint":
      "Трёхбуквенный код валюты. Список допустимых проверяет сервер.",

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
    "saas.paymentMethod.stripe": "Банковская карта (Stripe)",

    "saas.billing.pay": "Оплатить",
    "saas.billing.payTitle": "Оплата счёта",
    "saas.billing.payHint": "Переведите деньги и укажите номер платёжного поручения ниже. Оператор сверит его с банковской выпиской и подтвердит оплату.",
    "saas.billing.demoProvider": "ДЕМО-режим — реальные деньги не списываются.",
    "saas.billing.checkoutOpen": "Перейти к оплате",
    "saas.billing.paymentInstructions": "Инструкция по оплате",
    "saas.billing.declareTitle": "Заявление о банковском платеже",
    "saas.billing.declareAmount": "Перечисленная сумма",
    "saas.billing.declareReference": "Номер платёжного поручения",
    "saas.billing.declareReferenceHint": "Оператор сверяет заявление с банковской выпиской именно по этому номеру — без него подтверждение стало бы догадкой.",
    "saas.billing.declareSubmit": "Заявить об оплате",
    "saas.billing.declarePending": "Заявление принято. Счёт остаётся ОТКРЫТЫМ до подтверждения оператором.",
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

    "saas.billing.view": "View",
    "saas.billing.print": "Print",
    "saas.billing.printHint":
      "Printing happens in the browser — from there the document can be saved as a PDF. The system itself does not build a PDF file.",

    "saas.billing.paymentMethod": "Payment method",
    "saas.billing.nextCharge": "Next charge",
    "saas.billing.contactEmail": "Billing email",
    "saas.billing.legalName": "Legal name",
    "saas.billing.taxId": "Tax id",
    "saas.billing.address": "Legal address",
    "saas.billing.city": "City",
    "saas.billing.country": "Country",
    "saas.billing.notes": "Note",

    "saas.billing.profile": "Billing details",
    "saas.billing.profileHint":
      "These details go into every subscription invoice and are kept SEPARATE from the company card.",
    "saas.billing.profileMissing": "Billing details are not filled in yet",
    "saas.billing.profileMissingHint":
      "While they are empty, no subscription invoice is issued.",
    "saas.billing.profileEdit": "Edit billing details",
    "saas.billing.profileFill": "Fill in billing details",
    "saas.billing.profileSaved": "Billing details saved.",
    "saas.billing.legalNameHint":
      "The name exactly as it is written in the registration documents.",
    "saas.billing.contactEmailHint":
      "Invoices and payment notices go to this address — it can be the accountant's inbox rather than the owner's.",
    "saas.billing.currencyHint":
      "Three-letter currency code. The server checks the allowed list.",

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
    "saas.paymentMethod.stripe": "Bank card (Stripe)",

    "saas.billing.pay": "Pay",
    "saas.billing.payTitle": "Pay invoice",
    "saas.billing.payHint": "Send the transfer, then enter its reference below. An operator matches it against the bank statement and confirms the payment.",
    "saas.billing.demoProvider": "DEMO sandbox — no real money is charged.",
    "saas.billing.checkoutOpen": "Go to the payment page",
    "saas.billing.paymentInstructions": "Payment instructions",
    "saas.billing.declareTitle": "Bank payment declaration",
    "saas.billing.declareAmount": "Transferred amount",
    "saas.billing.declareReference": "Bank payment reference",
    "saas.billing.declareReferenceHint": "The operator matches the declaration to the bank statement by this reference — without it confirmation would be guesswork.",
    "saas.billing.declareSubmit": "Declare payment",
    "saas.billing.declarePending": "Declaration received. The invoice stays OPEN until an operator confirms it.",
  },
};
