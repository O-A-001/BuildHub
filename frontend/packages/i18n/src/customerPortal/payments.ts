// Матни «Пардохтҳо», расид ва далели пардохт (Phase 9.5).
//
// *** СЕ ПРЕФИКС ДАР ЯК NAMESPACE ***
// `customerPortal.payments.` (таърих), `customerPortal.receipts.` (саҳифаи
// чоп) ва `customerPortal.proofs.` (боркунии далел). Онҳо як ҷараёни
// корбарро тавсиф мекунанд ва дар як файл мемонанд; соҳибият дар
// `__tests__/parity.test.ts` ошкоро сабт шудааст (ҳамон қоидаи `common`).
//
// *** «ПАРДОХТ ШУД» ≠ «ГИРИФТЕМ» (§96) ***
// `pending` маънои «мо гирифтем, вале ҳанӯз тасдиқ накардем»-ро дорад ва
// матни он маҳз ҳаминро мегӯяд. Агар он «пардохт шуд» мебуд, харидор
// қарзашро баста меҳисобид, дар ҳоле ки тавозун ҳанӯз тағйир наёфтааст.
//
// *** РАСИД ФИСКАЛӢ НЕСТ ***
// `receipts.notFiscal` матни ҲАТМИСТ: backend `is_fiscal: false` медиҳад ва
// экран бояд инро ошкоро нависад, вагарна харидор онро ба ҳисоботи андоз
// мебурд.

import type { CustomerPortalNamespace } from "./types";

export const payments: CustomerPortalNamespace = {
  tg: {
    // --- таърихи пардохт ---
    "customerPortal.payments.title": "Пардохтҳои ман",
    "customerPortal.payments.subtitle": "Ҳамаи пардохтҳое, ки аз шумо гирифта шудаанд.",
    "customerPortal.payments.empty": "Ҳоло ягон пардохт сабт нашудааст.",
    "customerPortal.payments.error": "Таърихи пардохтро гирифта нашуд.",
    "customerPortal.payments.field.number": "Рақами пардохт",
    "customerPortal.payments.field.date": "Санаи пардохт",
    "customerPortal.payments.field.amount": "Маблағ",
    "customerPortal.payments.field.method": "Усул",
    "customerPortal.payments.field.status": "Ҳолат",
    "customerPortal.payments.field.confirmedAt": "Санаи тасдиқ",

    // --- ҳолати пардохт (`CustomerPaymentStatus`) ---
    "customerPortal.payments.status.pending": "Дар интизори тасдиқ",
    "customerPortal.payments.status.confirmed": "Тасдиқ шуд",
    "customerPortal.payments.status.rejected": "Рад карда шуд",
    "customerPortal.payments.status.reversed": "Сторно карда шуд",

    // --- усули пардохт (`CustomerPaymentMethod`) ---
    "customerPortal.payments.method.bank_transfer": "Гузаронидани бонкӣ",
    "customerPortal.payments.method.cash": "Нақд",
    "customerPortal.payments.method.card_manual": "Корти бонкӣ",
    "customerPortal.payments.method.other": "Дигар",

    // --- расид ---
    "customerPortal.receipts.action": "Расид",
    "customerPortal.receipts.title": "Расиди пардохт",
    "customerPortal.receipts.subtitle": "Ҳуҷҷати тасдиқи пардохти шумо.",
    "customerPortal.receipts.print": "Чоп",
    "customerPortal.receipts.error": "Расидро гирифта нашуд.",
    "customerPortal.receipts.number": "Рақами расид",
    "customerPortal.receipts.issuedAt": "Санаи додан",
    "customerPortal.receipts.paymentNumber": "Рақами пардохт",
    "customerPortal.receipts.paymentDate": "Санаи пардохт",
    "customerPortal.receipts.amount": "Маблағ",
    "customerPortal.receipts.method": "Усул",
    "customerPortal.receipts.customerNumber": "Рақами муштарӣ",
    "customerPortal.receipts.property": "Объект",
    "customerPortal.receipts.allocations": "Ба кадом қистҳо гузошта шуд",
    "customerPortal.receipts.allocation.plan": "Нақша",
    "customerPortal.receipts.allocation.sequence": "Қист №",
    "customerPortal.receipts.allocation.dueDate": "Мӯҳлат",
    "customerPortal.receipts.allocation.amount": "Маблағ",
    "customerPortal.receipts.allocation.empty": "Пардохт ба қистҳо тақсим нашудааст.",
    "customerPortal.receipts.notFiscal":
      "Ин ҳуҷҷат чеки фискалӣ НЕСТ — он танҳо гирифтани пулро тасдиқ мекунад.",

    // --- далели пардохт ---
    "customerPortal.proofs.title": "Далелҳои пардохт",
    "customerPortal.proofs.subtitle":
      "Агар шумо пулро гузаронда бошед, расиди онро бор кунед — мо онро месанҷем.",
    "customerPortal.proofs.action": "Далели пардохтро бор кунед",
    "customerPortal.proofs.empty": "Ҳоло ягон далел фиристода нашудааст.",
    "customerPortal.proofs.error": "Далелҳоро гирифта нашуд.",
    "customerPortal.proofs.field.file": "Файли расид",
    "customerPortal.proofs.field.amount": "Маблағи гузаронидашуда",
    "customerPortal.proofs.field.paidAt": "Санаи гузаронидан",
    "customerPortal.proofs.field.status": "Ҳолати баррасӣ",
    "customerPortal.proofs.field.createdAt": "Санаи фиристодан",
    "customerPortal.proofs.field.reviewNote": "Шарҳи корманд",
    "customerPortal.proofs.submit": "Фиристодан",
    "customerPortal.proofs.submitting": "Фиристода истодааст…",
    "customerPortal.proofs.success": "Далел фиристода шуд. Мо онро дар вақти наздик месанҷем.",
    "customerPortal.proofs.error.required": "Ҳамаи майдонҳоро пур кунед ва файл интихоб кунед.",
    "customerPortal.proofs.error.upload": "Файлро бор карда нашуд. Аз нав кӯшиш кунед.",
    "customerPortal.proofs.error.failed": "Далелро фиристода нашуд.",
    "customerPortal.proofs.hint":
      "Акси расид ё скриншоти гузаронидани бонкӣ мувофиқ аст.",

    // --- ҳолати далел (`PaymentProofStatus`) ---
    "customerPortal.proofs.status.submitted": "Фиристода шуд",
    "customerPortal.proofs.status.under_review": "Дар баррасӣ",
    "customerPortal.proofs.status.accepted": "Қабул карда шуд",
    "customerPortal.proofs.status.rejected": "Рад карда шуд",
  },

  ru: {
    "customerPortal.payments.title": "Мои платежи",
    "customerPortal.payments.subtitle": "Все платежи, полученные от вас.",
    "customerPortal.payments.empty": "Пока платежей не зарегистрировано.",
    "customerPortal.payments.error": "Не удалось получить историю платежей.",
    "customerPortal.payments.field.number": "Номер платежа",
    "customerPortal.payments.field.date": "Дата платежа",
    "customerPortal.payments.field.amount": "Сумма",
    "customerPortal.payments.field.method": "Способ",
    "customerPortal.payments.field.status": "Состояние",
    "customerPortal.payments.field.confirmedAt": "Дата подтверждения",

    "customerPortal.payments.status.pending": "Ожидает подтверждения",
    "customerPortal.payments.status.confirmed": "Подтверждён",
    "customerPortal.payments.status.rejected": "Отклонён",
    "customerPortal.payments.status.reversed": "Сторнирован",

    "customerPortal.payments.method.bank_transfer": "Банковский перевод",
    "customerPortal.payments.method.cash": "Наличные",
    "customerPortal.payments.method.card_manual": "Банковская карта",
    "customerPortal.payments.method.other": "Другое",

    "customerPortal.receipts.action": "Квитанция",
    "customerPortal.receipts.title": "Квитанция об оплате",
    "customerPortal.receipts.subtitle": "Документ, подтверждающий ваш платёж.",
    "customerPortal.receipts.print": "Печать",
    "customerPortal.receipts.error": "Не удалось получить квитанцию.",
    "customerPortal.receipts.number": "Номер квитанции",
    "customerPortal.receipts.issuedAt": "Дата выдачи",
    "customerPortal.receipts.paymentNumber": "Номер платежа",
    "customerPortal.receipts.paymentDate": "Дата платежа",
    "customerPortal.receipts.amount": "Сумма",
    "customerPortal.receipts.method": "Способ",
    "customerPortal.receipts.customerNumber": "Номер клиента",
    "customerPortal.receipts.property": "Объект",
    "customerPortal.receipts.allocations": "На какие платежи зачтено",
    "customerPortal.receipts.allocation.plan": "План",
    "customerPortal.receipts.allocation.sequence": "Платёж №",
    "customerPortal.receipts.allocation.dueDate": "Срок",
    "customerPortal.receipts.allocation.amount": "Сумма",
    "customerPortal.receipts.allocation.empty": "Платёж не распределён по графику.",
    "customerPortal.receipts.notFiscal":
      "Этот документ НЕ является фискальным чеком — он лишь подтверждает получение денег.",

    "customerPortal.proofs.title": "Подтверждения оплаты",
    "customerPortal.proofs.subtitle":
      "Если вы перевели деньги, загрузите квитанцию — мы её проверим.",
    "customerPortal.proofs.action": "Загрузить подтверждение оплаты",
    "customerPortal.proofs.empty": "Пока подтверждения не отправлялись.",
    "customerPortal.proofs.error": "Не удалось получить подтверждения.",
    "customerPortal.proofs.field.file": "Файл квитанции",
    "customerPortal.proofs.field.amount": "Переведённая сумма",
    "customerPortal.proofs.field.paidAt": "Дата перевода",
    "customerPortal.proofs.field.status": "Состояние проверки",
    "customerPortal.proofs.field.createdAt": "Дата отправки",
    "customerPortal.proofs.field.reviewNote": "Комментарий сотрудника",
    "customerPortal.proofs.submit": "Отправить",
    "customerPortal.proofs.submitting": "Отправляем…",
    "customerPortal.proofs.success": "Подтверждение отправлено. Мы проверим его в ближайшее время.",
    "customerPortal.proofs.error.required": "Заполните все поля и выберите файл.",
    "customerPortal.proofs.error.upload": "Не удалось загрузить файл. Попробуйте снова.",
    "customerPortal.proofs.error.failed": "Не удалось отправить подтверждение.",
    "customerPortal.proofs.hint": "Подойдёт фото квитанции или скриншот банковского перевода.",

    "customerPortal.proofs.status.submitted": "Отправлено",
    "customerPortal.proofs.status.under_review": "На проверке",
    "customerPortal.proofs.status.accepted": "Принято",
    "customerPortal.proofs.status.rejected": "Отклонено",
  },

  en: {
    "customerPortal.payments.title": "My payments",
    "customerPortal.payments.subtitle": "Every payment received from you.",
    "customerPortal.payments.empty": "No payment has been recorded yet.",
    "customerPortal.payments.error": "Could not load the payment history.",
    "customerPortal.payments.field.number": "Payment number",
    "customerPortal.payments.field.date": "Payment date",
    "customerPortal.payments.field.amount": "Amount",
    "customerPortal.payments.field.method": "Method",
    "customerPortal.payments.field.status": "State",
    "customerPortal.payments.field.confirmedAt": "Confirmed on",

    "customerPortal.payments.status.pending": "Awaiting confirmation",
    "customerPortal.payments.status.confirmed": "Confirmed",
    "customerPortal.payments.status.rejected": "Rejected",
    "customerPortal.payments.status.reversed": "Reversed",

    "customerPortal.payments.method.bank_transfer": "Bank transfer",
    "customerPortal.payments.method.cash": "Cash",
    "customerPortal.payments.method.card_manual": "Bank card",
    "customerPortal.payments.method.other": "Other",

    "customerPortal.receipts.action": "Receipt",
    "customerPortal.receipts.title": "Payment receipt",
    "customerPortal.receipts.subtitle": "The document confirming your payment.",
    "customerPortal.receipts.print": "Print",
    "customerPortal.receipts.error": "Could not load the receipt.",
    "customerPortal.receipts.number": "Receipt number",
    "customerPortal.receipts.issuedAt": "Issued on",
    "customerPortal.receipts.paymentNumber": "Payment number",
    "customerPortal.receipts.paymentDate": "Payment date",
    "customerPortal.receipts.amount": "Amount",
    "customerPortal.receipts.method": "Method",
    "customerPortal.receipts.customerNumber": "Customer number",
    "customerPortal.receipts.property": "Property",
    "customerPortal.receipts.allocations": "Applied to installments",
    "customerPortal.receipts.allocation.plan": "Plan",
    "customerPortal.receipts.allocation.sequence": "Installment no.",
    "customerPortal.receipts.allocation.dueDate": "Due date",
    "customerPortal.receipts.allocation.amount": "Amount",
    "customerPortal.receipts.allocation.empty": "The payment is not split across installments.",
    "customerPortal.receipts.notFiscal":
      "This document is NOT a fiscal receipt — it only confirms that the money was received.",

    "customerPortal.proofs.title": "Payment proofs",
    "customerPortal.proofs.subtitle":
      "If you have transferred the money, upload the receipt and we will check it.",
    "customerPortal.proofs.action": "Upload a payment proof",
    "customerPortal.proofs.empty": "No proof has been submitted yet.",
    "customerPortal.proofs.error": "Could not load the payment proofs.",
    "customerPortal.proofs.field.file": "Receipt file",
    "customerPortal.proofs.field.amount": "Transferred amount",
    "customerPortal.proofs.field.paidAt": "Transfer date",
    "customerPortal.proofs.field.status": "Review state",
    "customerPortal.proofs.field.createdAt": "Submitted on",
    "customerPortal.proofs.field.reviewNote": "Staff comment",
    "customerPortal.proofs.submit": "Submit",
    "customerPortal.proofs.submitting": "Submitting…",
    "customerPortal.proofs.success": "The proof was submitted. We will review it shortly.",
    "customerPortal.proofs.error.required": "Fill in every field and choose a file.",
    "customerPortal.proofs.error.upload": "Could not upload the file. Please try again.",
    "customerPortal.proofs.error.failed": "Could not submit the proof.",
    "customerPortal.proofs.hint": "A photo of the receipt or a bank transfer screenshot works.",

    "customerPortal.proofs.status.submitted": "Submitted",
    "customerPortal.proofs.status.under_review": "Under review",
    "customerPortal.proofs.status.accepted": "Accepted",
    "customerPortal.proofs.status.rejected": "Rejected",
  },
};
