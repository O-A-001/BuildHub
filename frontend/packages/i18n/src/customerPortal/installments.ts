// Матни «Ҷадвали пардохт» (Phase 9.4) — муҳимтарин экрани молиявии харидор.
//
// *** ҶАМЪБАСТ АЗ СЕРВЕР МЕОЯД, НА АЗ ҶАМЪИ САТРҲО (§42) ***
// Матнҳои `summary.*` танҳо БАРЧАСПанд: рақамро `GET /portal/balance/` ва
// `GET /portal/installments/` медиҳанд. Ҳеҷ калиде мисли «ҷамъ» ё «ҳисоб
// шуд» нест — вагарна экран ваъда медод, ки худаш мешуморад.
//
// *** РАНГ ЯГОНА НИШОНА НЕСТ (§95) ***
// `status.overdue` матни ПУРРА дорад («мӯҳлат гузашт») ва дар сатр дар канори
// нишонаи ранга меистад. Корбари ранггумкунанда ҳамон маълумотро мегирад.
//
// *** ҲЕҶ КОДИ ХОМ (§96) ***
// `partially_paid`, `upcoming`, `due` — кодҳои ДОХИЛианд. Ҳар кадом ҷумлаи
// худро дорад ва тести компонентӣ месанҷад, ки худи код дар DOM НЕСТ.

import type { CustomerPortalNamespace } from "./types";

export const installments: CustomerPortalNamespace = {
  tg: {
    "customerPortal.installments.title": "Ҷадвали пардохт",
    "customerPortal.installments.subtitle": "Қистҳо, мӯҳлатҳо ва боқимондаи шумо.",
    "customerPortal.installments.empty":
      "Барои шумо ҷадвали пардохт кушода нашудааст. Бо менеҷери худ дар тамос шавед.",
    "customerPortal.installments.error": "Ҷадвали пардохтро гирифта нашуд.",

    // --- ҷамъбаст (ҳамаи рақамҳо аз сервер) ---
    "customerPortal.installments.summary.title": "Ҷамъбасти молиявӣ",
    "customerPortal.installments.summary.hint":
      "Рақамҳоро система ҳисоб мекунад — онҳо ҳамеша бо ҳисоби ширкат мувофиқанд.",
    "customerPortal.installments.summary.contractValue": "Арзиши шартнома",
    "customerPortal.installments.summary.downPayment": "Пешпардохт",
    "customerPortal.installments.summary.paid": "Пардохт шуд",
    "customerPortal.installments.summary.outstanding": "Боқимонда",
    "customerPortal.installments.summary.overdue": "Мӯҳлат гузашт",
    "customerPortal.installments.summary.nextDue": "Пардохти навбатӣ",
    "customerPortal.installments.summary.nextDueAmount": "Маблағи пардохти навбатӣ",
    "customerPortal.installments.summary.nextDueNone": "Пардохти навбатӣ таъин нашудааст.",
    "customerPortal.installments.summary.error": "Ҷамъбасти молиявиро гирифта нашуд.",

    // --- худи нақша ---
    "customerPortal.installments.plan.title": "Нақшаи қистҳо",
    "customerPortal.installments.plan.number": "Рақами нақша",
    "customerPortal.installments.plan.status": "Ҳолати нақша",
    "customerPortal.installments.plan.frequency": "Даврият",
    "customerPortal.installments.plan.start": "Оғоз",
    "customerPortal.installments.plan.end": "Анҷом",
    "customerPortal.installments.plan.unit": "Квартира",
    "customerPortal.installments.plan.project": "Лоиҳа",
    "customerPortal.installments.plan.itemsCount": "Шумораи қистҳо",

    // --- ҷадвал ---
    "customerPortal.installments.schedule.title": "Қистҳо",
    "customerPortal.installments.schedule.caption":
      "Қистҳои нақша бо мӯҳлат, маблағ ва боқимонда.",
    "customerPortal.installments.schedule.sequence": "№",
    "customerPortal.installments.schedule.dueDate": "Мӯҳлат",
    "customerPortal.installments.schedule.amount": "Маблағ",
    "customerPortal.installments.schedule.paid": "Пардохт шуд",
    "customerPortal.installments.schedule.outstanding": "Боқимонда",
    "customerPortal.installments.schedule.status": "Ҳолат",
    "customerPortal.installments.schedule.empty": "Ин нақша ҳанӯз қист надорад.",
    "customerPortal.installments.schedule.overdueMark": "Мӯҳлат гузашт",

    // --- ҳолати қист (`InstallmentItemStatus`) ---
    "customerPortal.installments.status.upcoming": "Дар пеш",
    "customerPortal.installments.status.due": "Мӯҳлаташ расид",
    "customerPortal.installments.status.partially_paid": "Қисман пардохта шуд",
    "customerPortal.installments.status.paid": "Пардохт шуд",
    "customerPortal.installments.status.overdue": "Мӯҳлат гузашт",
    "customerPortal.installments.status.cancelled": "Бекор карда шуд",

    // --- ҳолати нақша (`InstallmentPlanStatus`) ---
    "customerPortal.installments.planStatus.draft": "Дар тайёрӣ",
    "customerPortal.installments.planStatus.active": "Амал мекунад",
    "customerPortal.installments.planStatus.completed": "Пурра пардохта шуд",
    "customerPortal.installments.planStatus.cancelled": "Бекор карда шуд",
    "customerPortal.installments.planStatus.restructured": "Аз нав тартиб дода шуд",

    // --- даврият (`InstallmentFrequency`) ---
    "customerPortal.installments.frequency.monthly": "Ҳар моҳ",
    "customerPortal.installments.frequency.quarterly": "Ҳар семоҳа",
    "customerPortal.installments.frequency.custom": "Ҷадвали алоҳида",

    // --- навъи ислоҳи нуқтавӣ (`InstallmentAdjustmentKind`) ---
    //
    // *** ЧАРО ҲАР ШАШ ЛОЗИМ АСТ ***
    // `POST /portal/staff/installment-plans/{id}/adjust` майдони `kind`-ро аз
    // ҳамин шаш қимат мегирад ва ҳар ислоҳ дар таърихи нақша мемонад — яъне
    // қимат ба сатри ҷадвали ПУЛИ муштарӣ мебарояд. Бе ярлык он ҷо коди хоми
    // `write_off` менишаст, ки барои харидор ҳеҷ маъно надорад.
    "customerPortal.installments.adjustmentKind.due_date_shift": "Кӯчонидани мӯҳлат",
    "customerPortal.installments.adjustmentKind.amount_change": "Тағйири маблағ",
    "customerPortal.installments.adjustmentKind.fee_waiver": "Бахшидани ҷарима",
    "customerPortal.installments.adjustmentKind.discount": "Тахфиф",
    "customerPortal.installments.adjustmentKind.write_off": "Ҳисоб аз баланс баровардан",
    "customerPortal.installments.adjustmentKind.other": "Дигар",
  },

  ru: {
    "customerPortal.installments.title": "График платежей",
    "customerPortal.installments.subtitle": "Ваши платежи, сроки и остаток.",
    "customerPortal.installments.empty":
      "График платежей для вас пока не открыт. Свяжитесь со своим менеджером.",
    "customerPortal.installments.error": "Не удалось получить график платежей.",

    "customerPortal.installments.summary.title": "Финансовая сводка",
    "customerPortal.installments.summary.hint":
      "Суммы считает система — они всегда совпадают с учётом компании.",
    "customerPortal.installments.summary.contractValue": "Стоимость по договору",
    "customerPortal.installments.summary.downPayment": "Первый взнос",
    "customerPortal.installments.summary.paid": "Оплачено",
    "customerPortal.installments.summary.outstanding": "Остаток",
    "customerPortal.installments.summary.overdue": "Просрочено",
    "customerPortal.installments.summary.nextDue": "Следующий платёж",
    "customerPortal.installments.summary.nextDueAmount": "Сумма следующего платежа",
    "customerPortal.installments.summary.nextDueNone": "Следующий платёж не назначен.",
    "customerPortal.installments.summary.error": "Не удалось получить финансовую сводку.",

    "customerPortal.installments.plan.title": "План рассрочки",
    "customerPortal.installments.plan.number": "Номер плана",
    "customerPortal.installments.plan.status": "Состояние плана",
    "customerPortal.installments.plan.frequency": "Периодичность",
    "customerPortal.installments.plan.start": "Начало",
    "customerPortal.installments.plan.end": "Окончание",
    "customerPortal.installments.plan.unit": "Квартира",
    "customerPortal.installments.plan.project": "Проект",
    "customerPortal.installments.plan.itemsCount": "Количество платежей",

    "customerPortal.installments.schedule.title": "Платежи",
    "customerPortal.installments.schedule.caption":
      "Платежи плана со сроком, суммой и остатком.",
    "customerPortal.installments.schedule.sequence": "№",
    "customerPortal.installments.schedule.dueDate": "Срок",
    "customerPortal.installments.schedule.amount": "Сумма",
    "customerPortal.installments.schedule.paid": "Оплачено",
    "customerPortal.installments.schedule.outstanding": "Остаток",
    "customerPortal.installments.schedule.status": "Состояние",
    "customerPortal.installments.schedule.empty": "В этом плане пока нет платежей.",
    "customerPortal.installments.schedule.overdueMark": "Просрочено",

    "customerPortal.installments.status.upcoming": "Предстоит",
    "customerPortal.installments.status.due": "Срок наступил",
    "customerPortal.installments.status.partially_paid": "Оплачено частично",
    "customerPortal.installments.status.paid": "Оплачено",
    "customerPortal.installments.status.overdue": "Просрочено",
    "customerPortal.installments.status.cancelled": "Отменено",

    "customerPortal.installments.planStatus.draft": "Готовится",
    "customerPortal.installments.planStatus.active": "Действует",
    "customerPortal.installments.planStatus.completed": "Полностью оплачен",
    "customerPortal.installments.planStatus.cancelled": "Отменён",
    "customerPortal.installments.planStatus.restructured": "Пересоставлен",

    "customerPortal.installments.frequency.monthly": "Ежемесячно",
    "customerPortal.installments.frequency.quarterly": "Ежеквартально",
    "customerPortal.installments.frequency.custom": "Отдельный график",

    "customerPortal.installments.adjustmentKind.due_date_shift": "Перенос срока",
    "customerPortal.installments.adjustmentKind.amount_change": "Изменение суммы",
    "customerPortal.installments.adjustmentKind.fee_waiver": "Списание пени",
    "customerPortal.installments.adjustmentKind.discount": "Скидка",
    "customerPortal.installments.adjustmentKind.write_off": "Списание задолженности",
    "customerPortal.installments.adjustmentKind.other": "Прочее",
  },

  en: {
    "customerPortal.installments.title": "Payment schedule",
    "customerPortal.installments.subtitle": "Your installments, due dates and balance.",
    "customerPortal.installments.empty":
      "No payment schedule is available for you yet. Please contact your manager.",
    "customerPortal.installments.error": "Could not load the payment schedule.",

    "customerPortal.installments.summary.title": "Financial summary",
    "customerPortal.installments.summary.hint":
      "The system calculates these amounts — they always match the company records.",
    "customerPortal.installments.summary.contractValue": "Contract amount",
    "customerPortal.installments.summary.downPayment": "Down payment",
    "customerPortal.installments.summary.paid": "Paid",
    "customerPortal.installments.summary.outstanding": "Outstanding",
    "customerPortal.installments.summary.overdue": "Overdue",
    "customerPortal.installments.summary.nextDue": "Next payment",
    "customerPortal.installments.summary.nextDueAmount": "Next payment amount",
    "customerPortal.installments.summary.nextDueNone": "No next payment is scheduled.",
    "customerPortal.installments.summary.error": "Could not load the financial summary.",

    "customerPortal.installments.plan.title": "Installment plan",
    "customerPortal.installments.plan.number": "Plan number",
    "customerPortal.installments.plan.status": "Plan state",
    "customerPortal.installments.plan.frequency": "Frequency",
    "customerPortal.installments.plan.start": "Start",
    "customerPortal.installments.plan.end": "End",
    "customerPortal.installments.plan.unit": "Apartment",
    "customerPortal.installments.plan.project": "Project",
    "customerPortal.installments.plan.itemsCount": "Number of installments",

    "customerPortal.installments.schedule.title": "Installments",
    "customerPortal.installments.schedule.caption":
      "Plan installments with due date, amount and balance.",
    "customerPortal.installments.schedule.sequence": "No.",
    "customerPortal.installments.schedule.dueDate": "Due date",
    "customerPortal.installments.schedule.amount": "Amount",
    "customerPortal.installments.schedule.paid": "Paid",
    "customerPortal.installments.schedule.outstanding": "Outstanding",
    "customerPortal.installments.schedule.status": "State",
    "customerPortal.installments.schedule.empty": "This plan has no installments yet.",
    "customerPortal.installments.schedule.overdueMark": "Overdue",

    "customerPortal.installments.status.upcoming": "Upcoming",
    "customerPortal.installments.status.due": "Due now",
    "customerPortal.installments.status.partially_paid": "Partially paid",
    "customerPortal.installments.status.paid": "Paid",
    "customerPortal.installments.status.overdue": "Overdue",
    "customerPortal.installments.status.cancelled": "Cancelled",

    "customerPortal.installments.planStatus.draft": "Being prepared",
    "customerPortal.installments.planStatus.active": "In force",
    "customerPortal.installments.planStatus.completed": "Fully paid",
    "customerPortal.installments.planStatus.cancelled": "Cancelled",
    "customerPortal.installments.planStatus.restructured": "Restructured",

    "customerPortal.installments.frequency.monthly": "Monthly",
    "customerPortal.installments.frequency.quarterly": "Quarterly",
    "customerPortal.installments.frequency.custom": "Custom schedule",

    "customerPortal.installments.adjustmentKind.due_date_shift": "Due date shift",
    "customerPortal.installments.adjustmentKind.amount_change": "Amount change",
    "customerPortal.installments.adjustmentKind.fee_waiver": "Late fee waived",
    "customerPortal.installments.adjustmentKind.discount": "Discount",
    "customerPortal.installments.adjustmentKind.write_off": "Debt write-off",
    "customerPortal.installments.adjustmentKind.other": "Other",
  },
};
