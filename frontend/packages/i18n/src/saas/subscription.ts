// Матни ОБУНА (Phase 11): ҳафт ҳолат, мӯҳлати санҷишӣ ва давраи ҳисоб.
//
// *** ҲАФТ ҲОЛАТ АЙНАН АЗ `Subscription.Status` ***
// `trial`, `active`, `past_due`, `grace_period`, `suspended`, `cancelled`,
// `expired`. Ҳар яке матни ХУДРО дорад ва матн маънои АМАЛИИ ҳолатро мегӯяд,
// на тарҷумаи луғавии кодро: фарқи `past_due` ва `grace_period` барои корбар
// маҳз дар он аст, ки дар дуюм дастрасӣ ҲАНӮЗ кор мекунад ва соат мешуморад.
//
// *** `cancelled` ≠ `expired` ***
// `cancelled` қарори КОРБАР аст, `expired` натиҷаи гузаштани вақт. Матнҳо
// онҳоро ҷудо мекунанд — ҳисоботи churn низ онҳоро ҷудо мехонад.
//
// *** «ДАР ОХИРИ ДАВРА БЕКОР КУН» ҲОЛАТ НЕСТ ***
// `cancel_at_period_end` майдони ҷудогонаи обунаи ФАЪОЛ аст. Агар мо онро
// ҳамчун ҳолат нишон медодем, корбар фикр мекард, ки дастрасӣ аллакай қатъ
// шудааст.

import type { SaasNamespace } from "./types";

export const subscription: SaasNamespace = {
  tg: {
    // --- ҳафт ҳолати `Subscription.Status` ---
    "saas.subscriptionStatus.trial": "Мӯҳлати санҷишӣ",
    "saas.subscriptionStatus.active": "Фаъол",
    "saas.subscriptionStatus.past_due": "Пардохт нашуд",
    "saas.subscriptionStatus.grace_period": "Давраи имтиёзӣ",
    "saas.subscriptionStatus.suspended": "Боздошта",
    "saas.subscriptionStatus.cancelled": "Бекоршуда",
    "saas.subscriptionStatus.expired": "Мӯҳлаташ гузашт",

    // --- шарҳи ҳолатҳо ---
    "saas.subscription.hint.trial": "Дастрасӣ пурра кор мекунад то анҷоми мӯҳлати санҷишӣ.",
    "saas.subscription.hint.active": "Обуна фаъол аст, ҳама имкониятҳои план кушодаанд.",
    "saas.subscription.hint.past_due": "Пардохт нарасид — ҳисобномаро санҷед.",
    "saas.subscription.hint.grace_period":
      "Дастрасӣ ҳанӯз кор мекунад, вале мӯҳлати имтиёзӣ шумурда мешавад.",
    "saas.subscription.hint.suspended": "Дастрасӣ боздошта шуд то пардохти қарз.",
    "saas.subscription.hint.cancelled": "Обуна бо хости ширкат бекор карда шуд.",
    "saas.subscription.hint.expired": "Мӯҳлати обуна гузашт — планро нав кунед.",

    // --- корти обуна ---
    "saas.subscription.title": "Обунаи ширкат",
    "saas.subscription.subtitle": "Плани ҷорӣ, ҳолат ва давраи ҳисоб.",
    "saas.subscription.plan": "План",
    "saas.subscription.status": "Ҳолат",
    "saas.subscription.startsAt": "Оғоз",
    "saas.subscription.endsAt": "Анҷом",
    "saas.subscription.currentPeriod": "Давраи ҷорӣ",
    "saas.subscription.renewsAt": "Нав мешавад",
    "saas.subscription.cancelAtPeriodEnd": "Дар охири давра бекор мешавад",
    "saas.subscription.cancelledAt": "Санаи бекоркунӣ",
    "saas.subscription.graceUntil": "Мӯҳлати имтиёзӣ то",
    "saas.subscription.previousPlan": "Плани пешина",
    "saas.subscription.changedAt": "Санаи тағйири план",
    "saas.subscription.none": "Ширкат обуна надорад",
    "saas.subscription.noneHint": "Барои кушодани модулҳо планро интихоб кунед.",

    // --- бекоркунӣ ва барқарорсозӣ ---
    //
    // *** ЧАРО ДУ РОҲИ ҶУДОИ БЕКОРКУНӢ МАТНИ ҶУДО ДОРАД ***
    // `at_period_end=true` (пешфарзи backend) обунаро ҲОЗИР зинда мемонад ва
    // танҳо парчам мегузорад; `at_period_end=false` дастрасиро дар ҳамон лаҳза
    // мебандад ва рӯзҳои пардохтшуда месӯзанд. Як матн барои ҳарду маънои
    // амалиро нобуд мекард — маҳз ҳамон домест, ки `services_subscription.cancel`
    // онро ошкоро тавсиф мекунад.
    "saas.subscription.lifecycle": "Идораи обуна",
    "saas.subscription.cancel": "Бекор кардани обуна",
    "saas.subscription.cancelTitle": "Бекор кардани обуна",
    "saas.subscription.cancelHint":
      "Дастрасӣ то анҷоми давраи пардохтшуда кор мекунад, баъд қатъ мешавад.",
    "saas.subscription.cancelReason": "Сабаби бекоркунӣ",
    "saas.subscription.cancelReasonHint":
      "Сабаб дар журнали обуна нигоҳ дошта мешавад — бе он ҳисоботи бекоркунӣ холӣ мемонад.",
    "saas.subscription.cancelImmediate": "Дастрасиро ҳамин лаҳза қатъ кун",
    "saas.subscription.cancelImmediateHint":
      "Рӯзҳои боқимондаи давраи пардохтшуда месӯзанд ва пул баргардонида намешавад.",
    "saas.subscription.cancelScheduled":
      "Бекоркунӣ қабул шуд. Дастрасӣ то анҷоми давраи пардохтшуда кор мекунад.",
    "saas.subscription.resume": "Барқарор кардани обуна",
    "saas.subscription.resumeHint":
      "Бекоркунӣ бардошта мешавад ва обуна дар охири давра муқаррарӣ нав мешавад.",
    "saas.subscription.resumeDone": "Обуна барқарор шуд — бекоркунӣ бардошта шуд.",

    // --- мӯҳлати санҷишӣ ---
    "saas.trial.title": "Мӯҳлати санҷишӣ",
    "saas.trial.daysLeft": "Рӯзҳои боқимонда",
    "saas.trial.endsAt": "Анҷоми мӯҳлат",
    "saas.trial.expired": "Мӯҳлати санҷишӣ ба охир расид",
    "saas.trial.expiredHint": "Барои идомаи кор планро интихоб кунед.",
    "saas.trial.choosePlan": "Интихоби план",
  },

  ru: {
    "saas.subscriptionStatus.trial": "Пробный период",
    "saas.subscriptionStatus.active": "Активна",
    "saas.subscriptionStatus.past_due": "Не оплачена",
    "saas.subscriptionStatus.grace_period": "Льготный период",
    "saas.subscriptionStatus.suspended": "Приостановлена",
    "saas.subscriptionStatus.cancelled": "Отменена",
    "saas.subscriptionStatus.expired": "Срок истёк",

    "saas.subscription.hint.trial": "Доступ работает полностью до конца пробного периода.",
    "saas.subscription.hint.active": "Подписка активна, все возможности плана открыты.",
    "saas.subscription.hint.past_due": "Платёж не поступил — проверьте счёт.",
    "saas.subscription.hint.grace_period":
      "Доступ ещё работает, но льготный срок уже отсчитывается.",
    "saas.subscription.hint.suspended": "Доступ приостановлен до погашения задолженности.",
    "saas.subscription.hint.cancelled": "Подписка отменена по решению компании.",
    "saas.subscription.hint.expired": "Срок подписки истёк — продлите план.",

    "saas.subscription.title": "Подписка компании",
    "saas.subscription.subtitle": "Текущий план, статус и период оплаты.",
    "saas.subscription.plan": "План",
    "saas.subscription.status": "Статус",
    "saas.subscription.startsAt": "Начало",
    "saas.subscription.endsAt": "Окончание",
    "saas.subscription.currentPeriod": "Текущий период",
    "saas.subscription.renewsAt": "Продление",
    "saas.subscription.cancelAtPeriodEnd": "Будет отменена в конце периода",
    "saas.subscription.cancelledAt": "Дата отмены",
    "saas.subscription.graceUntil": "Льготный период до",
    "saas.subscription.previousPlan": "Предыдущий план",
    "saas.subscription.changedAt": "Дата смены плана",
    "saas.subscription.none": "У компании нет подписки",
    "saas.subscription.noneHint": "Выберите план, чтобы открыть модули.",

    "saas.subscription.lifecycle": "Управление подпиской",
    "saas.subscription.cancel": "Отменить подписку",
    "saas.subscription.cancelTitle": "Отмена подписки",
    "saas.subscription.cancelHint":
      "Доступ сохранится до конца оплаченного периода, затем будет закрыт.",
    "saas.subscription.cancelReason": "Причина отмены",
    "saas.subscription.cancelReasonHint":
      "Причина сохраняется в журнале подписки — без неё отчёт по отменам остаётся пустым.",
    "saas.subscription.cancelImmediate": "Закрыть доступ прямо сейчас",
    "saas.subscription.cancelImmediateHint":
      "Оставшиеся дни оплаченного периода сгорают, деньги не возвращаются.",
    "saas.subscription.cancelScheduled":
      "Отмена принята. Доступ работает до конца оплаченного периода.",
    "saas.subscription.resume": "Возобновить подписку",
    "saas.subscription.resumeHint":
      "Отмена снимается, и подписка продлевается в конце периода как обычно.",
    "saas.subscription.resumeDone": "Подписка возобновлена — отмена снята.",

    "saas.trial.title": "Пробный период",
    "saas.trial.daysLeft": "Осталось дней",
    "saas.trial.endsAt": "Окончание периода",
    "saas.trial.expired": "Пробный период завершён",
    "saas.trial.expiredHint": "Выберите план, чтобы продолжить работу.",
    "saas.trial.choosePlan": "Выбор плана",
  },

  en: {
    "saas.subscriptionStatus.trial": "Trial",
    "saas.subscriptionStatus.active": "Active",
    "saas.subscriptionStatus.past_due": "Past due",
    "saas.subscriptionStatus.grace_period": "Grace period",
    "saas.subscriptionStatus.suspended": "Suspended",
    "saas.subscriptionStatus.cancelled": "Cancelled",
    "saas.subscriptionStatus.expired": "Expired",

    "saas.subscription.hint.trial": "Full access works until the trial ends.",
    "saas.subscription.hint.active": "The subscription is active, all plan features are open.",
    "saas.subscription.hint.past_due": "The payment did not arrive — check the invoice.",
    "saas.subscription.hint.grace_period":
      "Access still works, but the grace period is already counting down.",
    "saas.subscription.hint.suspended": "Access is suspended until the debt is paid.",
    "saas.subscription.hint.cancelled": "The subscription was cancelled by the company.",
    "saas.subscription.hint.expired": "The subscription has expired — renew the plan.",

    "saas.subscription.title": "Company subscription",
    "saas.subscription.subtitle": "Current plan, status and billing period.",
    "saas.subscription.plan": "Plan",
    "saas.subscription.status": "Status",
    "saas.subscription.startsAt": "Starts",
    "saas.subscription.endsAt": "Ends",
    "saas.subscription.currentPeriod": "Current period",
    "saas.subscription.renewsAt": "Renews",
    "saas.subscription.cancelAtPeriodEnd": "Will be cancelled at period end",
    "saas.subscription.cancelledAt": "Cancelled at",
    "saas.subscription.graceUntil": "Grace period until",
    "saas.subscription.previousPlan": "Previous plan",
    "saas.subscription.changedAt": "Plan changed at",
    "saas.subscription.none": "The company has no subscription",
    "saas.subscription.noneHint": "Choose a plan to unlock the modules.",

    "saas.subscription.lifecycle": "Manage the subscription",
    "saas.subscription.cancel": "Cancel subscription",
    "saas.subscription.cancelTitle": "Cancel the subscription",
    "saas.subscription.cancelHint":
      "Access stays until the end of the paid period, then it is closed.",
    "saas.subscription.cancelReason": "Cancellation reason",
    "saas.subscription.cancelReasonHint":
      "The reason is stored in the subscription log — without it the cancellation report stays empty.",
    "saas.subscription.cancelImmediate": "Close access right now",
    "saas.subscription.cancelImmediateHint":
      "The remaining days of the paid period are lost and no money is returned.",
    "saas.subscription.cancelScheduled":
      "The cancellation is accepted. Access works until the end of the paid period.",
    "saas.subscription.resume": "Resume subscription",
    "saas.subscription.resumeHint":
      "The cancellation is lifted and the subscription renews at the end of the period as usual.",
    "saas.subscription.resumeDone": "The subscription is resumed — the cancellation is lifted.",

    "saas.trial.title": "Trial",
    "saas.trial.daysLeft": "Days left",
    "saas.trial.endsAt": "Trial ends",
    "saas.trial.expired": "The trial has ended",
    "saas.trial.expiredHint": "Choose a plan to keep working.",
    "saas.trial.choosePlan": "Choose a plan",
  },
};
