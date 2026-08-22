// Номи РӮЙДОДҲОи огоҳиномаи корманди ДОХИЛӢ — `notifications.event.*`.
//
// *** ЧАРО ИН NAMESPACE ПАЙДО ШУД ***
// Backend сарлавҳаи огоҳиномаро ҳангоми СОХТАН ба сатр табдил медиҳад ва онро
// ба ЯК забон — тоҷикӣ — дар база нигоҳ медорад. Ду реестр ин корро мекунанд:
// `apps/subscriptions/notifications.py::EVENT_TITLES` (10 рӯйдоди `saas.*`) ва
// `apps/finance/notifications.py::EVENT_LABELS` (14 рӯйдоди `finance.*`).
// Ҳарду `Mapping[str, str]`-и оддӣ мебошанд — ҳеҷ ченаки забон надоранд.
//
// Дар стенди зинда ин чунин рафтор дод (Mailpit, ҳамон сония 17:05:44, ҲАМОН
// гиранда бо `preferred_language = "ru"`):
//
//     қабати ҚОЛАБ (`notifications/templates.py`)
//       -> Subject: «BuildHub — счёт BINV-2026-000028»   (русӣ, дуруст)
//     қабати EVENT_TITLES (`subscriptions/notifications.py`)
//       -> title:   «Ҳисобномаи нав бароварда шуд»       (тоҷикӣ, НОДУРУСТ)
//
// Яъне як шахс дар як лаҳза ду забон мегирифт.
//
// *** ЧАРО ИСЛОҲ ДАР FRONTEND АСТ, НА ДАР BACKEND ***
// Сарлавҳа дар сатри базаи додаҳо аллакай ПУХТА шудааст. Ҳатто агар имрӯз
// backend се забон гирад, ҳамаи сатрҳои МАВҶУДА тоҷикӣ мемонданд ва корбари
// русзабон таърихи огоҳиномаҳояшро ҳамоно нахонда мемонд. Тарҷума аз рӯи КОДи
// `type` бошад сатрҳои кӯҳнаро ҲАМ дуруст мекунад, зеро `type` ҳеҷ гоҳ тарҷума
// нашудааст ва канонӣ аст.
//
// Ин ҳамон қароре мебошад, ки портали муштарӣ аллакай қабул кардааст
// (`customer-portal/app/components/portalValue.ts::notificationTitle`) — он ҷо
// 12 рӯйдоди `portal.*` маҳз ҳамин тавр тарҷума мешаванд. Ин намespace ҳамон
// қоидаро ба тарафи КОРМАНД меорад; калидҳои портал ин ҷо ТАКРОР намешаванд.
//
// *** РӮЙДОДИ БЕ КАЛИД ЧӢ МЕШАВАД ***
// `notificationEventTitle` ба `title`-и сервер бармегардад. Ин ҚАСДАН аст:
// баъзе рӯйдодҳои доменӣ маълумоти сатрро ба сарлавҳа медӯзанд (масалан
// `construction.document.approved` -> «Ҳуҷҷат тасдиқ шуд: QA-DOC-1787220697 —
// Нақшаи ошёнаи 1»), ва калиди статикӣ маҳз ҳамон номи ҳуҷҷатро ГУМ мекард.
// Матни тоҷикӣ бо номи ҳуҷҷат аз матни англисии бе ном фоиданоктар аст.
// Коди ХОМ (`saas.limit_80`) ҳеҷ гоҳ ба экран намебарояд.

import type { NotificationsNamespace } from "./types";

export const events: NotificationsNamespace = {
  tg: {
    // --- Обуна ва биллинг (`subscriptions/notifications.py::EVENT_TITLES`) ---
    "notifications.event.saas.trial_ending": "Мӯҳлати санҷишӣ ба охир мерасад",
    "notifications.event.saas.trial_expired": "Мӯҳлати санҷишӣ ба охир расид",
    "notifications.event.saas.payment_due": "Мӯҳлати пардохти обуна наздик аст",
    "notifications.event.saas.payment_failed": "Пардохти обуна анҷом наёфт",
    "notifications.event.saas.plan_changed": "Плани обуна иваз шуд",
    "notifications.event.saas.limit_80": "Ҳадди план ба 80% расид",
    "notifications.event.saas.limit_100": "Ҳадди план пур шуд",
    "notifications.event.saas.company_suspended": "Дастрасии ширкат боздошта шуд",
    "notifications.event.saas.company_reactivated": "Дастрасии ширкат барқарор шуд",
    "notifications.event.saas.invoice_issued": "Ҳисобномаи нав бароварда шуд",

    // --- Молия (`finance/notifications.py::EVENT_LABELS`) ---
    "notifications.event.finance.budget.approval_required": "Буҷет тасдиқ мехоҳад",
    "notifications.event.finance.budget.approved": "Буҷет тасдиқ шуд",
    "notifications.event.finance.budget.rejected": "Буҷет рад шуд",
    "notifications.event.finance.budget.threshold_exceeded": "Ҳадди буҷет гузашт",
    "notifications.event.finance.contract.approval_required": "Шартнома тасдиқ мехоҳад",
    "notifications.event.finance.contract.approved": "Шартнома тасдиқ шуд",
    "notifications.event.finance.invoice.approval_required": "Ҳисобнома тасдиқ мехоҳад",
    "notifications.event.finance.invoice.approved": "Ҳисобнома тасдиқ шуд",
    "notifications.event.finance.invoice.rejected": "Ҳисобнома рад шуд",
    "notifications.event.finance.invoice.overdue": "Мӯҳлати пардохти ҳисобнома гузашт",
    "notifications.event.finance.payment.recorded": "Пардохт сабт шуд",
    "notifications.event.finance.forecast.overrun": "Пешбинии аз буҷет гузаштан",
    "notifications.event.finance.change_order.approval_required":
      "Фармоиши тағйирот тасдиқ мехоҳад",
    "notifications.event.finance.change_order.approved": "Фармоиши тағйирот тасдиқ шуд",
  },

  ru: {
    // --- Обуна ва биллинг ---
    "notifications.event.saas.trial_ending": "Пробный период заканчивается",
    "notifications.event.saas.trial_expired": "Пробный период завершён",
    "notifications.event.saas.payment_due": "Приближается срок оплаты подписки",
    "notifications.event.saas.payment_failed": "Платёж по подписке не прошёл",
    "notifications.event.saas.plan_changed": "Тарифный план изменён",
    "notifications.event.saas.limit_80": "Достигнуто 80% лимита тарифа",
    "notifications.event.saas.limit_100": "Лимит тарифа исчерпан",
    "notifications.event.saas.company_suspended": "Доступ компании приостановлен",
    "notifications.event.saas.company_reactivated": "Доступ компании восстановлен",
    "notifications.event.saas.invoice_issued": "Выставлен новый счёт",

    // --- Молия ---
    "notifications.event.finance.budget.approval_required": "Бюджет требует согласования",
    "notifications.event.finance.budget.approved": "Бюджет согласован",
    "notifications.event.finance.budget.rejected": "Бюджет отклонён",
    "notifications.event.finance.budget.threshold_exceeded": "Превышен порог бюджета",
    "notifications.event.finance.contract.approval_required": "Договор требует согласования",
    "notifications.event.finance.contract.approved": "Договор согласован",
    "notifications.event.finance.invoice.approval_required": "Счёт требует согласования",
    "notifications.event.finance.invoice.approved": "Счёт согласован",
    "notifications.event.finance.invoice.rejected": "Счёт отклонён",
    "notifications.event.finance.invoice.overdue": "Просрочена оплата счёта",
    "notifications.event.finance.payment.recorded": "Платёж зарегистрирован",
    "notifications.event.finance.forecast.overrun": "Прогноз превышения бюджета",
    "notifications.event.finance.change_order.approval_required":
      "Изменение требует согласования",
    "notifications.event.finance.change_order.approved": "Изменение согласовано",
  },

  en: {
    // --- Subscription and billing ---
    "notifications.event.saas.trial_ending": "Your trial is ending",
    "notifications.event.saas.trial_expired": "Your trial has ended",
    "notifications.event.saas.payment_due": "Subscription payment is due soon",
    "notifications.event.saas.payment_failed": "Subscription payment failed",
    "notifications.event.saas.plan_changed": "Subscription plan changed",
    "notifications.event.saas.limit_80": "Plan limit reached 80%",
    "notifications.event.saas.limit_100": "Plan limit reached",
    "notifications.event.saas.company_suspended": "Company access suspended",
    "notifications.event.saas.company_reactivated": "Company access restored",
    "notifications.event.saas.invoice_issued": "A new invoice was issued",

    // --- Finance ---
    "notifications.event.finance.budget.approval_required": "Budget needs approval",
    "notifications.event.finance.budget.approved": "Budget approved",
    "notifications.event.finance.budget.rejected": "Budget rejected",
    "notifications.event.finance.budget.threshold_exceeded": "Budget threshold exceeded",
    "notifications.event.finance.contract.approval_required": "Contract needs approval",
    "notifications.event.finance.contract.approved": "Contract approved",
    "notifications.event.finance.invoice.approval_required": "Invoice needs approval",
    "notifications.event.finance.invoice.approved": "Invoice approved",
    "notifications.event.finance.invoice.rejected": "Invoice rejected",
    "notifications.event.finance.invoice.overdue": "Invoice payment is overdue",
    "notifications.event.finance.payment.recorded": "Payment recorded",
    "notifications.event.finance.forecast.overrun": "Forecast shows a budget overrun",
    "notifications.event.finance.change_order.approval_required": "Change order needs approval",
    "notifications.event.finance.change_order.approved": "Change order approved",
  },
};
