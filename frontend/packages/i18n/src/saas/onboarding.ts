// Матни ОҒОЗИ КОР (Phase 11.3): ҳашт қадами ба кор андохтани ширкат.
//
// *** ЧАРО РАМЗҲО ИВАЗ ШУДАНД (ва ин хатогӣ набуд, балки ислоҳ) ***
// Нусхаи аввали ин файл рамзҳои `branches`/`members`/`roles`/`projects`/
// `plan`/`billing`-ро дошт — онҳо аз НАҚША гирифта шуда буданд, на аз код.
// Реестри ВОҚЕИИ backend (`apps/companies/onboarding_steps.py`,
// `ONBOARDING_STEPS`) рамзҳои ДИГАР дорад:
//
//   company_profile, branding, regional, invite_team, first_project,
//   modules, website, finish
//
// Фарқ ороишӣ набуд: саҳифаи онбординг рамзи серверро мегирад ва калиди
// `saas.onboardingStep.<code>`-ро месозад. Бо рӯйхати кӯҳна ҲАР ҲАШТ қадам
// коди ХОМИ backend-ро дар DOM нишон медод (§127) — маҳз он чизе, ки ин
// пакет пешгирӣ карданӣ буд. Акнун рӯйхат аз реестри Python меояд ва тести
// қарордоди `api-client/src/saas` онро сатр ба сатр мебандад.
//
// *** ЧАРО «ГУЗАШТАН» ТАНҲО ЯК ҚАДАМ ДОРАД ***
// Дар реестри воқеӣ ЯГОНА қадами ғайриҳатмӣ `website` аст (`required=False`):
// сайти оммавӣ қарори ТИҶОРАТист, на техникӣ. Ҳамаи ҳафти дигар ҳатмианд ва
// сервер онҳоро БЕ шарти воқеӣ «иҷрошуда» намекунад — аз ин рӯ матни ҳар
// қадам бояд бигӯяд, ки чӣ кор бояд кард, на танҳо номи қадамро.
//
// *** ДУ ЛУҒАТИ ҲОЛАТ ДАР ЯК ПРЕФИКС ***
// `saas.onboardingStatus.*` ҳам ҳолати ЯК ҚАДАМ (`pending`/`completed`/
// `skipped`) ва ҳам ҳолати ТАМОМИ роҳбалад (`not_started`/`in_progress`/
// `completed`/`skipped`)-ро мепӯшонад. Ду майдони гуногуни ҷавоб, вале
// маҷмӯи рамзҳо мепайвандад ва ҷудо кардани префикс ду тарҷумаи якхелаи
// `completed`/`skipped` месохт.

import type { SaasNamespace } from "./types";

export const onboarding: SaasNamespace = {
  tg: {
    // --- ҳашт қадами `ONBOARDING_STEPS` ---
    "saas.onboardingStep.company_profile": "Маълумоти ширкат",
    "saas.onboardingStep.branding": "Брендинг",
    "saas.onboardingStep.regional": "Минтақа ва забон",
    "saas.onboardingStep.invite_team": "Даъвати даста",
    "saas.onboardingStep.first_project": "Аввалин лоиҳа",
    "saas.onboardingStep.modules": "Модулҳо",
    "saas.onboardingStep.website": "Сайти оммавӣ",
    "saas.onboardingStep.finish": "Анҷом",

    // --- шарҳи қадамҳо: ЧӢ бояд кард, то шарт қонеъ шавад ---
    "saas.onboarding.hint.company_profile":
      "Ақаллан як маълумоти ҳақиқӣ ғайр аз ном пур кунед: номи ҳуқуқӣ, рақами бақайдгирӣ, ИНН, телефон ё почта.",
    "saas.onboarding.hint.branding": "Логотипи ширкатро гузоред ё рангҳои сайтро иваз кунед.",
    "saas.onboarding.hint.regional": "Минтақаи вақт, асъор ва забони ширкатро тасдиқ кунед.",
    "saas.onboarding.hint.invite_team":
      "Ақаллан як даъватнома фиристед ё ҳамкорро ба ширкат илова кунед.",
    "saas.onboarding.hint.first_project": "Аввалин лоиҳаи ширкатро созед.",
    "saas.onboarding.hint.modules": "Плане интихоб кунед, ки ақаллан як модулро мекушояд.",
    "saas.onboarding.hint.website": "Сайти оммавиро аз ҳолати сиёҳнавис бароред.",
    "saas.onboarding.hint.finish": "Ҳамаи қадамҳои ҳатмӣ иҷро шуданд — ба мизи корӣ гузаред.",

    // --- ҳолати қадам ва ҳолати роҳбалад ---
    "saas.onboardingStatus.pending": "Иҷро нашуд",
    "saas.onboardingStatus.not_started": "Оғоз нашуд",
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
    "saas.onboarding.completedHint":
      "Ҳар танзимотро баъдтар дар бахши «Танзимот» иваз карда метавонед.",

    // --- амал ва сабабҳои мошинии 422 ---
    "saas.onboarding.markDone": "Иҷро шуд",
    "saas.onboarding.goTo": "Ба бахш гузаштан",
    "saas.onboarding.required": "Ҳатмӣ",
    "saas.onboarding.optional": "Ғайриҳатмӣ",
    "saas.onboarding.notSatisfied": "Шарт ҳанӯз иҷро нашудааст",
    "saas.onboarding.finishBlocked": "Аввал ҳамаи қадамҳои ҳатмиро иҷро кунед.",
    "saas.onboarding.pendingSteps": "Қадамҳои иҷронашуда",
    "saas.onboarding.reason.completion_check_failed":
      "Шарти ин қадам ҳанӯз иҷро нашудааст — амали воқеиро анҷом диҳед.",
    "saas.onboarding.reason.step_is_required": "Қадами ҳатмӣ партофта намешавад.",
    "saas.onboarding.reason.required_steps_incomplete":
      "Қадамҳои ҳатмӣ ҳанӯз иҷро нашудаанд.",
  },

  ru: {
    "saas.onboardingStep.company_profile": "Данные компании",
    "saas.onboardingStep.branding": "Брендинг",
    "saas.onboardingStep.regional": "Регион и язык",
    "saas.onboardingStep.invite_team": "Приглашение команды",
    "saas.onboardingStep.first_project": "Первый проект",
    "saas.onboardingStep.modules": "Модули",
    "saas.onboardingStep.website": "Публичный сайт",
    "saas.onboardingStep.finish": "Готово",

    "saas.onboarding.hint.company_profile":
      "Заполните хотя бы одно поле кроме названия: юридическое имя, регистрационный номер, ИНН, телефон или почту.",
    "saas.onboarding.hint.branding": "Загрузите логотип компании или измените цвета сайта.",
    "saas.onboarding.hint.regional": "Подтвердите часовой пояс, валюту и язык компании.",
    "saas.onboarding.hint.invite_team":
      "Отправьте хотя бы одно приглашение или добавьте коллегу в компанию.",
    "saas.onboarding.hint.first_project": "Создайте первый проект компании.",
    "saas.onboarding.hint.modules": "Выберите план, который открывает хотя бы один модуль.",
    "saas.onboarding.hint.website": "Выведите публичный сайт из состояния черновика.",
    "saas.onboarding.hint.finish": "Все обязательные шаги выполнены — переходите на рабочий стол.",

    "saas.onboardingStatus.pending": "Не выполнено",
    "saas.onboardingStatus.not_started": "Не начато",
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
    "saas.onboarding.completedHint":
      "Любую настройку можно изменить позже в разделе «Настройки».",

    "saas.onboarding.markDone": "Выполнено",
    "saas.onboarding.goTo": "Перейти в раздел",
    "saas.onboarding.required": "Обязательный",
    "saas.onboarding.optional": "Необязательный",
    "saas.onboarding.notSatisfied": "Условие ещё не выполнено",
    "saas.onboarding.finishBlocked": "Сначала выполните все обязательные шаги.",
    "saas.onboarding.pendingSteps": "Невыполненные шаги",
    "saas.onboarding.reason.completion_check_failed":
      "Условие этого шага ещё не выполнено — сделайте само действие.",
    "saas.onboarding.reason.step_is_required": "Обязательный шаг нельзя пропустить.",
    "saas.onboarding.reason.required_steps_incomplete": "Обязательные шаги ещё не выполнены.",
  },

  en: {
    "saas.onboardingStep.company_profile": "Company details",
    "saas.onboardingStep.branding": "Branding",
    "saas.onboardingStep.regional": "Region and language",
    "saas.onboardingStep.invite_team": "Invite the team",
    "saas.onboardingStep.first_project": "First project",
    "saas.onboardingStep.modules": "Modules",
    "saas.onboardingStep.website": "Public website",
    "saas.onboardingStep.finish": "Done",

    "saas.onboarding.hint.company_profile":
      "Fill in at least one detail besides the name: legal name, registration number, tax number, phone or email.",
    "saas.onboarding.hint.branding": "Upload the company logo or change the site colours.",
    "saas.onboarding.hint.regional": "Confirm the time zone, currency and language.",
    "saas.onboarding.hint.invite_team":
      "Send at least one invitation or add a colleague to the company.",
    "saas.onboarding.hint.first_project": "Create the first project.",
    "saas.onboarding.hint.modules": "Pick a plan that unlocks at least one module.",
    "saas.onboarding.hint.website": "Move the public website out of draft.",
    "saas.onboarding.hint.finish": "Every required step is done — go to the dashboard.",

    "saas.onboardingStatus.pending": "Not done",
    "saas.onboardingStatus.not_started": "Not started",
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

    "saas.onboarding.markDone": "Mark as done",
    "saas.onboarding.goTo": "Go to section",
    "saas.onboarding.required": "Required",
    "saas.onboarding.optional": "Optional",
    "saas.onboarding.notSatisfied": "The condition is not met yet",
    "saas.onboarding.finishBlocked": "Complete every required step first.",
    "saas.onboarding.pendingSteps": "Steps still pending",
    "saas.onboarding.reason.completion_check_failed":
      "This step's condition is not met yet — perform the actual action.",
    "saas.onboarding.reason.step_is_required": "A required step cannot be skipped.",
    "saas.onboarding.reason.required_steps_incomplete": "Required steps are not complete yet.",
  },
};
