// Матни ОҒОЗИ КОР (Phase 11): ҳашт қадами ба кор андохтани ширкат.
//
// *** ЧАРО ҚАДАМҲО ТАРТИБИ САХТ ДОРАНД ***
// Тартиб маънои корӣ дорад: аввал маълумоти ХУДИ ширкат, баъд сохтор
// (филиалҳо -> аъзоён -> нақшҳо), баъд аввалин лоиҳа ва танҳо дар охир план
// ва пардохт. Агар план дар аввал мебуд, ширкат пеш аз он ки бубинад, чӣ
// мехарад, пул медод.
//
// *** ЧАРО «ГУЗАШТАН» ҲАСТ ***
// Ҳар қадам ҳатмӣ НЕСТ: ширкати хурд филиал надорад ва интизории «пур кун»
// онро дар нимроҳ мемонд. Ҳолати `skipped` маҳз барои ҳамин ҷудо аз
// `pending` аст — ҳисоботи онбординг «нагузашт» ва «лозим набуд»-ро омехта
// намекунад.

import type { SaasNamespace } from "./types";

export const onboarding: SaasNamespace = {
  tg: {
    // --- ҳашт қадам ---
    "saas.onboardingStep.company_profile": "Маълумоти ширкат",
    "saas.onboardingStep.branches": "Филиалҳо",
    "saas.onboardingStep.members": "Аъзоён",
    "saas.onboardingStep.roles": "Нақшҳо ва иҷозатҳо",
    "saas.onboardingStep.projects": "Аввалин лоиҳа",
    "saas.onboardingStep.plan": "Интихоби план",
    "saas.onboardingStep.billing": "Маълумоти пардохт",
    "saas.onboardingStep.finish": "Анҷом",

    // --- шарҳи қадамҳо ---
    "saas.onboarding.hint.company_profile": "Ном, суроға, минтақаи вақт ва асъори ширкат.",
    "saas.onboarding.hint.branches": "Офисҳо ва филиалҳо, агар ширкат зиёда аз як ҷой дошта бошад.",
    "saas.onboarding.hint.members": "Ҳамкоронро даъват кунед — ҳар яке бо почтаи худ.",
    "saas.onboarding.hint.roles": "Ба ҳар ҳамкор нақш диҳед; иҷозатҳо аз нақш меоянд.",
    "saas.onboarding.hint.projects": "Аввалин лоиҳа ва биноҳои он.",
    "saas.onboarding.hint.plan": "Планро мувофиқи ҳаҷми ширкат интихоб кунед.",
    "saas.onboarding.hint.billing": "Маълумоти ҳуқуқӣ ва тарзи пардохт.",
    "saas.onboarding.hint.finish": "Ҳамааш тайёр — ба мизи корӣ гузаред.",

    // --- ҳолати қадам ---
    "saas.onboardingStatus.pending": "Иҷро нашуд",
    "saas.onboardingStatus.in_progress": "Дар ҷараён",
    "saas.onboardingStatus.completed": "Иҷро шуд",
    "saas.onboardingStatus.skipped": "Гузашта шуд",

    // --- саҳифа ---
    "saas.onboarding.title": "Оғози кор",
    "saas.onboarding.subtitle": "Чанд қадам — ва ширкат ба кор омода мешавад.",
    "saas.onboarding.progress": "Пешрафт",
    "saas.onboarding.step": "Қадам",
    "saas.onboarding.of": "аз",
    "saas.onboarding.continue": "Идома",
    "saas.onboarding.skip": "Ҳозир не",
    "saas.onboarding.finish": "Анҷом додан",
    "saas.onboarding.resume": "Идомаи танзим",
    "saas.onboarding.completed": "Танзими аввалия анҷом ёфт",
    "saas.onboarding.completedHint": "Ҳар танзимотро баъдтар дар бахши «Танзимот» иваз карда метавонед.",
  },

  ru: {
    "saas.onboardingStep.company_profile": "Данные компании",
    "saas.onboardingStep.branches": "Филиалы",
    "saas.onboardingStep.members": "Сотрудники",
    "saas.onboardingStep.roles": "Роли и права",
    "saas.onboardingStep.projects": "Первый проект",
    "saas.onboardingStep.plan": "Выбор плана",
    "saas.onboardingStep.billing": "Платёжные данные",
    "saas.onboardingStep.finish": "Готово",

    "saas.onboarding.hint.company_profile": "Название, адрес, часовой пояс и валюта компании.",
    "saas.onboarding.hint.branches": "Офисы и филиалы, если компания работает не в одном месте.",
    "saas.onboarding.hint.members": "Пригласите коллег — каждого по его почте.",
    "saas.onboarding.hint.roles": "Назначьте роль каждому коллеге; права приходят из роли.",
    "saas.onboarding.hint.projects": "Первый проект и его здания.",
    "saas.onboarding.hint.plan": "Выберите план по размеру компании.",
    "saas.onboarding.hint.billing": "Юридические данные и способ оплаты.",
    "saas.onboarding.hint.finish": "Всё готово — переходите на рабочий стол.",

    "saas.onboardingStatus.pending": "Не выполнено",
    "saas.onboardingStatus.in_progress": "В процессе",
    "saas.onboardingStatus.completed": "Выполнено",
    "saas.onboardingStatus.skipped": "Пропущено",

    "saas.onboarding.title": "Начало работы",
    "saas.onboarding.subtitle": "Несколько шагов — и компания готова к работе.",
    "saas.onboarding.progress": "Прогресс",
    "saas.onboarding.step": "Шаг",
    "saas.onboarding.of": "из",
    "saas.onboarding.continue": "Продолжить",
    "saas.onboarding.skip": "Не сейчас",
    "saas.onboarding.finish": "Завершить",
    "saas.onboarding.resume": "Продолжить настройку",
    "saas.onboarding.completed": "Первичная настройка завершена",
    "saas.onboarding.completedHint": "Любую настройку можно изменить позже в разделе «Настройки».",
  },

  en: {
    "saas.onboardingStep.company_profile": "Company details",
    "saas.onboardingStep.branches": "Branches",
    "saas.onboardingStep.members": "Members",
    "saas.onboardingStep.roles": "Roles and permissions",
    "saas.onboardingStep.projects": "First project",
    "saas.onboardingStep.plan": "Choose a plan",
    "saas.onboardingStep.billing": "Billing details",
    "saas.onboardingStep.finish": "Done",

    "saas.onboarding.hint.company_profile": "Name, address, time zone and currency.",
    "saas.onboarding.hint.branches": "Offices and branches, if the company works in several places.",
    "saas.onboarding.hint.members": "Invite colleagues — each by their email.",
    "saas.onboarding.hint.roles": "Give every colleague a role; permissions come from the role.",
    "saas.onboarding.hint.projects": "The first project and its buildings.",
    "saas.onboarding.hint.plan": "Pick the plan that matches your company size.",
    "saas.onboarding.hint.billing": "Legal details and payment method.",
    "saas.onboarding.hint.finish": "Everything is ready — go to the dashboard.",

    "saas.onboardingStatus.pending": "Not started",
    "saas.onboardingStatus.in_progress": "In progress",
    "saas.onboardingStatus.completed": "Completed",
    "saas.onboardingStatus.skipped": "Skipped",

    "saas.onboarding.title": "Getting started",
    "saas.onboarding.subtitle": "A few steps and the company is ready to work.",
    "saas.onboarding.progress": "Progress",
    "saas.onboarding.step": "Step",
    "saas.onboarding.of": "of",
    "saas.onboarding.continue": "Continue",
    "saas.onboarding.skip": "Not now",
    "saas.onboarding.finish": "Finish",
    "saas.onboarding.resume": "Resume setup",
    "saas.onboarding.completed": "Initial setup is complete",
    "saas.onboarding.completedHint": "You can change any setting later in the Settings section.",
  },
};
