// Матни БАҚАЙДГИРӢ (Phase 11.2) — саҳифаи `/signup` берун аз ҳимоя.
//
// *** ЧАРО NAMESPACE-и ҶУДО ***
// Саҳифаи бақайдгирӣ ягона саҳифаи модул аст, ки корбари ҲАНӮЗ НОМАЪЛУМ
// онро мебинад: он на меню дорад, на ширкат, на иҷозат. Матни он бо матни
// `saas.common.*` омехта намешавад, зеро он ҷо матни мизи кории ДОХИЛӢ аст ва
// ду соҳиби гуногун дар як префикс дер ё зуд ба бархӯрди калид меовард
// (ҳамон дарси ҷадвали `NAMESPACE_PREFIXES`).
//
// *** ЧАРО ХАТОҲО ИН ҶОЯНД, НА ДАР `errors.ts` ***
// `saas.errors.*` ҷадвали ЯГОНАИ «код -> матн» аст ва он аз рӯи коди сервер
// хонда мешавад. Се хатои бақайдгирӣ бошад матни ХОСИ ҚАДАМ мехоҳанд: «ин
// email аллакай ҳаст — вориди худро анҷом диҳед» дар қадами «Ҳисоб» ва «ин
// суроға банд аст» дар қадами «Корфазо». Ҳамон код, ду ҷои гуногун — ва
// матни махсуси қадам маҳз ин ҷо мезияд.

import type { SaasNamespace } from "./types";

export const signup: SaasNamespace = {
  tg: {
    "saas.signup.title": "Сохтани ширкати нав",
    "saas.signup.subtitle": "Панҷ қадам — ва корфазои шумо тайёр аст.",
    "saas.signup.haveAccount": "Аллакай ҳисоб доред?",
    "saas.signup.login": "Ворид шудан",

    // --- панҷ қадам ---
    "saas.signup.step.account": "Ҳисоб",
    "saas.signup.step.company": "Ширкат",
    "saas.signup.step.workspace": "Корфазо",
    "saas.signup.step.plan": "План",
    "saas.signup.step.confirm": "Тасдиқ",
    "saas.signup.step.verify": "Тасдиқи почта",

    // --- қадами ШАШУМ: тасдиқи email (Phase 19) ---
    //
    // *** ЧАРО ИН ҚАДАМ УМУМАН ҲАСТ ***
    // `require_verified_email` ЯГОНА ҳалқаро мебандад — даъвати одамони нав.
    // То ин қадам ҳеҷ саҳифа рамзи тасдиқро намепурсид, яъне ҳар ширкати аз
    // signup омада ҳеҷ гоҳ корманд илова карда наметавонист. Дарвоза мулоим
    // аст, бинобар ин қадам ГУЗАРОНДАШАВАНДА мемонад: мизи корӣ бе тасдиқ низ
    // кушода мешавад.
    "saas.signup.verify.title": "Почтаи худро тасдиқ кунед",
    "saas.signup.verify.subtitle":
      "Мо ба почтаи шумо рамзи шашрақама фиристодем. То тасдиқ шумо ба мизи корӣ дастрасӣ доред, вале ҳамкоронро даъват карда наметавонед.",
    "saas.signup.verify.sentTo": "Рамз фиристода шуд ба",
    "saas.signup.verify.code": "Рамзи тасдиқ",
    "saas.signup.verify.codeHint": "Рамзро аз мактуб нусхабардорӣ кунед ё ба линки мактуб гузаред.",
    "saas.signup.verify.submit": "Тасдиқ кардан",
    "saas.signup.verify.submitting": "Санҷида истодааст…",
    "saas.signup.verify.resend": "Рамзро аз нав фиристед",
    "saas.signup.verify.resending": "Фиристода истодааст…",
    // Ҷавоби сервер барои ҳисоби НАБУДА ҳамон аст — матн набояд мавҷудияти
    // ҳисобро тасдиқ кунад.
    "saas.signup.verify.resent": "Агар чунин ҳисоб бошад, рамзи нав фиристода шуд.",
    "saas.signup.verify.success": "Почта тасдиқ шуд. Акнун шумо ҳамкоронро даъват карда метавонед.",
    "saas.signup.verify.later": "Баъдтар тасдиқ мекунам",
    "saas.signup.verify.toDashboard": "Ба мизи корӣ",
    "saas.signup.verify.error.required": "Рамзи тасдиқро нависед.",
    "saas.signup.verify.error.email_verification_invalid":
      "Рамз нодуруст аст. Рамзро аз мактуби охирин нависед.",
    "saas.signup.verify.error.email_verification_expired":
      "Мӯҳлати рамз гузашт. Тугмаи «Рамзро аз нав фиристед»-ро пахш кунед.",
    "saas.signup.verify.error.otp_blocked":
      "Кӯшишҳо аз ҳад зиёд шуданд ва рамз баста шуд. Рамзи навро дархост кунед.",
    "saas.signup.verify.error.rate_limited": "Хеле зиёд кӯшиш; чанд дақиқа интизор шавед.",
    "saas.signup.verify.error.otp_rate_limited": "Хеле барвақт; каме интизор шавед.",
    "saas.signup.verify.error.failed": "Тасдиқ нашуд. Каме дертар аз нав кӯшиш кунед.",
    "saas.signup.verify.error.missingEmail":
      "Почтаи ҳисобро нависед — линки мактуб онро надошт.",
    "saas.signup.verify.email": "Почтаи электронӣ",

    // --- майдонҳо ---
    "saas.signup.field.firstName": "Ном",
    "saas.signup.field.lastName": "Насаб",
    "saas.signup.field.email": "Почтаи электронӣ",
    "saas.signup.field.password": "Парол",
    "saas.signup.field.companyName": "Номи ширкат",
    "saas.signup.field.legalName": "Номи ҳуқуқӣ",
    "saas.signup.field.country": "Кишвар",
    "saas.signup.field.city": "Шаҳр",
    "saas.signup.field.timezone": "Минтақаи вақт",
    "saas.signup.field.language": "Забон",
    "saas.signup.field.currency": "Асъор",
    "saas.signup.field.slug": "Суроғаи корфазо",

    "saas.signup.hint.slug": "Танҳо ҳарфҳои лотинӣ, рақам ва дефис; то 63 аломат.",
    "saas.signup.hint.password": "Парол дар сервер санҷида мешавад — паролҳои осон қабул намешаванд.",
    "saas.signup.hint.plan": "Планро баъдтар дар бахши «Танзимот» иваз карда метавонед.",

    // --- қадами тасдиқ ---
    "saas.signup.summary.title": "Тасдиқи маълумот",
    "saas.signup.summary.company": "Ширкат",
    "saas.signup.summary.workspace": "Суроға",
    "saas.signup.summary.owner": "Соҳиб",
    "saas.signup.summary.plan": "Плани интихобшуда",
    "saas.signup.summary.price": "Нархи тахминӣ",
    "saas.signup.summary.trial": "Мӯҳлати санҷишӣ",
    "saas.signup.summary.limits": "Ҳудудҳои план",
    "saas.signup.summary.priceHint":
      "Ҳисоби ниҳоӣ пас аз хотимаи мӯҳлати санҷишӣ сохта мешавад.",

    // --- амалҳо ---
    "saas.signup.action.next": "Минбаъд",
    "saas.signup.action.back": "Бозгашт",
    "saas.signup.action.submit": "Сохтани ширкат",
    "saas.signup.action.submitting": "Сохта истодааст…",

    // --- хатоҳои ХОСИ қадам ---
    "saas.signup.error.signup_email_taken":
      "Ин почта аллакай сабт шудааст — ворид шавед ё почтаи дигарро истифода баред.",
    "saas.signup.error.signup_slug_taken": "Ин суроғаи корфазо банд аст — дигареро интихоб кунед.",
    "saas.signup.error.signup_plan_invalid": "Плани интихобшуда дигар дастрас нест.",
    "saas.signup.error.plansUnavailable": "Рӯйхати планҳо бор нашуд.",
    "saas.signup.error.plansEmpty": "Ҳозир ягон плани оммавӣ вуҷуд надорад.",
  },

  ru: {
    "saas.signup.title": "Создание новой компании",
    "saas.signup.subtitle": "Пять шагов — и ваше рабочее пространство готово.",
    "saas.signup.haveAccount": "Уже есть аккаунт?",
    "saas.signup.login": "Войти",

    "saas.signup.step.account": "Аккаунт",
    "saas.signup.step.company": "Компания",
    "saas.signup.step.workspace": "Пространство",
    "saas.signup.step.plan": "План",
    "saas.signup.step.confirm": "Подтверждение",
    "saas.signup.step.verify": "Подтверждение почты",

    // --- шестой шаг: подтверждение email (Phase 19) — см. блок `tg` ---
    "saas.signup.verify.title": "Подтвердите свою почту",
    "saas.signup.verify.subtitle":
      "Мы отправили на вашу почту шестизначный код. До подтверждения рабочий стол открыт, но приглашать коллег нельзя.",
    "saas.signup.verify.sentTo": "Код отправлен на",
    "saas.signup.verify.code": "Код подтверждения",
    "saas.signup.verify.codeHint": "Скопируйте код из письма или перейдите по ссылке из него.",
    "saas.signup.verify.submit": "Подтвердить",
    "saas.signup.verify.submitting": "Проверяем…",
    "saas.signup.verify.resend": "Отправить код заново",
    "saas.signup.verify.resending": "Отправляем…",
    "saas.signup.verify.resent": "Если такая учётная запись существует, новый код отправлен.",
    "saas.signup.verify.success": "Почта подтверждена. Теперь вы можете приглашать коллег.",
    "saas.signup.verify.later": "Подтвержу позже",
    "saas.signup.verify.toDashboard": "На рабочий стол",
    "saas.signup.verify.error.required": "Введите код подтверждения.",
    "saas.signup.verify.error.email_verification_invalid":
      "Код неверный. Введите код из последнего письма.",
    "saas.signup.verify.error.email_verification_expired":
      "Срок действия кода истёк. Нажмите «Отправить код заново».",
    "saas.signup.verify.error.otp_blocked":
      "Слишком много попыток, код заблокирован. Запросите новый.",
    "saas.signup.verify.error.rate_limited": "Слишком много попыток; подождите несколько минут.",
    "saas.signup.verify.error.otp_rate_limited": "Слишком рано; немного подождите.",
    "saas.signup.verify.error.failed": "Подтвердить не удалось. Повторите чуть позже.",
    "saas.signup.verify.error.missingEmail":
      "Укажите почту учётной записи — в ссылке из письма её не было.",
    "saas.signup.verify.email": "Эл. почта",

    "saas.signup.field.firstName": "Имя",
    "saas.signup.field.lastName": "Фамилия",
    "saas.signup.field.email": "Электронная почта",
    "saas.signup.field.password": "Пароль",
    "saas.signup.field.companyName": "Название компании",
    "saas.signup.field.legalName": "Юридическое название",
    "saas.signup.field.country": "Страна",
    "saas.signup.field.city": "Город",
    "saas.signup.field.timezone": "Часовой пояс",
    "saas.signup.field.language": "Язык",
    "saas.signup.field.currency": "Валюта",
    "saas.signup.field.slug": "Адрес пространства",

    "saas.signup.hint.slug": "Только латинские буквы, цифры и дефис; до 63 символов.",
    "saas.signup.hint.password": "Пароль проверяется на сервере — простые пароли не принимаются.",
    "saas.signup.hint.plan": "План можно изменить позже в разделе «Настройки».",

    "saas.signup.summary.title": "Проверьте данные",
    "saas.signup.summary.company": "Компания",
    "saas.signup.summary.workspace": "Адрес",
    "saas.signup.summary.owner": "Владелец",
    "saas.signup.summary.plan": "Выбранный план",
    "saas.signup.summary.price": "Ориентировочная цена",
    "saas.signup.summary.trial": "Пробный период",
    "saas.signup.summary.limits": "Лимиты плана",
    "saas.signup.summary.priceHint": "Итоговый счёт формируется после окончания пробного периода.",

    "saas.signup.action.next": "Далее",
    "saas.signup.action.back": "Назад",
    "saas.signup.action.submit": "Создать компанию",
    "saas.signup.action.submitting": "Создаём…",

    "saas.signup.error.signup_email_taken":
      "Эта почта уже зарегистрирована — войдите или используйте другую.",
    "saas.signup.error.signup_slug_taken": "Этот адрес занят — выберите другой.",
    "saas.signup.error.signup_plan_invalid": "Выбранный план больше недоступен.",
    "saas.signup.error.plansUnavailable": "Список планов не загрузился.",
    "saas.signup.error.plansEmpty": "Сейчас нет ни одного публичного плана.",
  },

  en: {
    "saas.signup.title": "Create a new company",
    "saas.signup.subtitle": "Five steps and your workspace is ready.",
    "saas.signup.haveAccount": "Already have an account?",
    "saas.signup.login": "Sign in",

    "saas.signup.step.account": "Account",
    "saas.signup.step.company": "Company",
    "saas.signup.step.workspace": "Workspace",
    "saas.signup.step.plan": "Plan",
    "saas.signup.step.confirm": "Confirm",
    "saas.signup.step.verify": "Verify email",

    // --- sixth step: email verification (Phase 19) — see the `tg` block ---
    "saas.signup.verify.title": "Confirm your email",
    "saas.signup.verify.subtitle":
      "We sent a six-digit code to your inbox. Until you confirm it the workspace stays open, but you cannot invite colleagues.",
    "saas.signup.verify.sentTo": "Code sent to",
    "saas.signup.verify.code": "Confirmation code",
    "saas.signup.verify.codeHint": "Copy the code from the email or follow the link it contains.",
    "saas.signup.verify.submit": "Confirm",
    "saas.signup.verify.submitting": "Checking…",
    "saas.signup.verify.resend": "Send the code again",
    "saas.signup.verify.resending": "Sending…",
    "saas.signup.verify.resent": "If such an account exists, a new code has been sent.",
    "saas.signup.verify.success": "Email confirmed. You can now invite colleagues.",
    "saas.signup.verify.later": "I will confirm later",
    "saas.signup.verify.toDashboard": "Go to the workspace",
    "saas.signup.verify.error.required": "Enter the confirmation code.",
    "saas.signup.verify.error.email_verification_invalid":
      "The code is wrong. Use the code from the latest email.",
    "saas.signup.verify.error.email_verification_expired":
      "The code has expired. Press “Send the code again”.",
    "saas.signup.verify.error.otp_blocked":
      "Too many attempts, so the code is blocked. Request a new one.",
    "saas.signup.verify.error.rate_limited": "Too many attempts; wait a few minutes.",
    "saas.signup.verify.error.otp_rate_limited": "Too soon; wait a moment.",
    "saas.signup.verify.error.failed": "Confirmation failed. Try again shortly.",
    "saas.signup.verify.error.missingEmail":
      "Enter the account email — the link did not carry it.",
    "saas.signup.verify.email": "Email",

    "saas.signup.field.firstName": "First name",
    "saas.signup.field.lastName": "Last name",
    "saas.signup.field.email": "Email",
    "saas.signup.field.password": "Password",
    "saas.signup.field.companyName": "Company name",
    "saas.signup.field.legalName": "Legal name",
    "saas.signup.field.country": "Country",
    "saas.signup.field.city": "City",
    "saas.signup.field.timezone": "Time zone",
    "saas.signup.field.language": "Language",
    "saas.signup.field.currency": "Currency",
    "saas.signup.field.slug": "Workspace address",

    "saas.signup.hint.slug": "Latin letters, digits and hyphens only; up to 63 characters.",
    "saas.signup.hint.password": "The password is validated on the server — weak ones are rejected.",
    "saas.signup.hint.plan": "You can change the plan later in Settings.",

    "saas.signup.summary.title": "Check the details",
    "saas.signup.summary.company": "Company",
    "saas.signup.summary.workspace": "Address",
    "saas.signup.summary.owner": "Owner",
    "saas.signup.summary.plan": "Selected plan",
    "saas.signup.summary.price": "Estimated price",
    "saas.signup.summary.trial": "Trial period",
    "saas.signup.summary.limits": "Plan limits",
    "saas.signup.summary.priceHint": "The final invoice is issued after the trial ends.",

    "saas.signup.action.next": "Next",
    "saas.signup.action.back": "Back",
    "saas.signup.action.submit": "Create company",
    "saas.signup.action.submitting": "Creating…",

    "saas.signup.error.signup_email_taken":
      "This email is already registered — sign in or use another one.",
    "saas.signup.error.signup_slug_taken": "This workspace address is taken — pick another one.",
    "saas.signup.error.signup_plan_invalid": "The selected plan is no longer available.",
    "saas.signup.error.plansUnavailable": "The plan list failed to load.",
    "saas.signup.error.plansEmpty": "There is no public plan at the moment.",
  },
};
