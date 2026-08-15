// Матни вуруд, фаъолсозӣ ва барқарорсозии парол дар портали муштарӣ.
//
// *** ЧАРО ПАЁМИ ХАТО ЯК ХЕЛ АСТ ***
// `login.error.failed` қасдан НАМЕГӮЯД, ки маҳз чӣ хато буд (телефон нест ё
// парол нодуруст) — вагарна портал ба абзори санҷиши мавҷудияти рақами
// телефон табдил меёфт. Матни мушаххас танҳо барои хатоҳое, ки корбар онҳоро
// худаш ислоҳ карда метавонад (майдони холӣ, паролҳои номувофиқ).
//
// *** ЧАРО `reset.request.sent` БО «АГАР» ОҒОЗ МЕШАВАД (Phase 16) ***
// Ин шарт зебоии услубӣ нест, балки худи қарордоди амниятӣ дар матн. Backend
// барои почтаи мавҷуда ва мавҷуднабуда ЯК ҷавоб медиҳад; агар UI бигӯяд
// «нома фиристода шуд», он ҳамон чизеро ошкор мекард, ки сервер пинҳон
// мекунад — ва форма ба рӯйхати муштариёни ширкат табдил меёфт. Ҳамин
// сабаб дар ҳар се забон нигоҳ дошта шудааст.

import type { CustomerPortalNamespace } from "./types";

export const auth: CustomerPortalNamespace = {
  tg: {
    // --- вуруд ---
    "customerPortal.auth.login.title": "Ворид шудан",
    "customerPortal.auth.login.subtitle": "Ба кабинети харидор ворид шавед.",
    "customerPortal.auth.login.identifier": "Телефон ё почтаи электронӣ",
    "customerPortal.auth.login.identifierHint": "Ҳамон рақаме, ки ба ширкат додаед.",
    "customerPortal.auth.login.password": "Парол",
    "customerPortal.auth.login.submit": "Ворид шудан",
    "customerPortal.auth.login.submitting": "Ворид шуда истодаед…",
    "customerPortal.auth.login.error.required": "Ҳарду майдонро пур кунед.",
    "customerPortal.auth.login.error.failed": "Телефон/почта ё парол нодуруст аст.",
    "customerPortal.auth.login.forgotPassword": "Пароламро фаромӯш кардам",

    // --- барқарорсозии парол: зинаи 1 (дархости истинод) ---
    "customerPortal.auth.reset.request.title": "Барқарорсозии парол",
    "customerPortal.auth.reset.request.subtitle":
      "Почтаи худро нависед — мо истиноди гузоштани пароли навро мефиристем.",
    "customerPortal.auth.reset.request.email": "Почтаи электронӣ",
    "customerPortal.auth.reset.request.emailHint": "Ҳамон почтае, ки ба ширкат додаед.",
    "customerPortal.auth.reset.request.submit": "Фиристодани истинод",
    "customerPortal.auth.reset.request.submitting": "Фиристода истодааст…",
    "customerPortal.auth.reset.request.sent":
      "Агар ин почта дар система бошад, истиноди барқарорсозӣ фиристода шуд. " +
      "Қуттии почтаро санҷед.",
    "customerPortal.auth.reset.request.error.required": "Почтаи электрониро нависед.",
    "customerPortal.auth.reset.request.error.rateLimited":
      "Дархостҳо хеле зуданд. Як дақиқа сабр кунед.",
    "customerPortal.auth.reset.request.error.failed":
      "Дархостро фиристодан нашуд. Каме баъдтар кӯшиш кунед.",

    // --- барқарорсозии парол: зинаи 2 (гузоштани пароли нав) ---
    "customerPortal.auth.reset.confirm.title": "Пароли нав",
    "customerPortal.auth.reset.confirm.subtitle": "Барои кабинети худ пароли нав гузоред.",
    "customerPortal.auth.reset.confirm.password": "Пароли нав",
    "customerPortal.auth.reset.confirm.passwordConfirm": "Паролро такрор кунед",
    "customerPortal.auth.reset.confirm.submit": "Нигоҳ доштан",
    "customerPortal.auth.reset.confirm.submitting": "Нигоҳ дошта истодааст…",
    "customerPortal.auth.reset.confirm.success":
      "Парол иваз шуд. Ҳамаи дастгоҳҳои дигар бароварда шуданд — акнун бо пароли нав ворид шавед.",
    "customerPortal.auth.reset.confirm.error.required": "Ҳарду майдонро пур кунед.",
    "customerPortal.auth.reset.confirm.error.mismatch": "Паролҳо мувофиқ нестанд.",
    "customerPortal.auth.reset.confirm.error.missingLink":
      "Истинод нопурра аст. Аз почта истинодро аз нав кушоед.",
    "customerPortal.auth.reset.confirm.error.linkInvalid":
      "Истинод эътибор надорад ё аллакай истифода шудааст. Барқарорсозиро аз нав оғоз кунед.",
    "customerPortal.auth.reset.confirm.error.linkExpired":
      "Мӯҳлати истинод гузашт. Истиноди навро дархост кунед.",
    "customerPortal.auth.reset.confirm.error.linkBlocked":
      "Кӯшишҳо аз ҳад зиёд. Истиноди навро дархост кунед.",
    "customerPortal.auth.reset.confirm.error.weakPassword":
      "Пароли нав талаботро қонеъ намекунад: онро дарозтар ва мураккабтар созед.",
    "customerPortal.auth.reset.confirm.error.rateLimited":
      "Дархостҳо хеле зуданд. Як дақиқа сабр кунед.",
    "customerPortal.auth.reset.confirm.error.failed": "Паролро иваз кардан нашуд.",
    "customerPortal.auth.reset.backToLogin": "Бозгашт ба саҳифаи вуруд",

    // --- фаъолсозӣ ---
    "customerPortal.auth.activate.title": "Фаъолсозии кабинет",
    "customerPortal.auth.activate.subtitle": "Барои кабинети худ парол гузоред.",
    "customerPortal.auth.activate.password": "Пароли нав",
    "customerPortal.auth.activate.passwordConfirm": "Паролро такрор кунед",
    "customerPortal.auth.activate.submit": "Фаъол кардан",
    "customerPortal.auth.activate.submitting": "Фаъол шуда истодааст…",
    "customerPortal.auth.activate.error.missingToken":
      "Истиноди даъват нопурра аст. Аз SMS истинодро аз нав кушоед.",
    "customerPortal.auth.activate.error.required": "Ҳарду майдонро пур кунед.",
    "customerPortal.auth.activate.error.mismatch": "Паролҳо мувофиқ нестанд.",
    "customerPortal.auth.activate.error.failed": "Кабинетро фаъол карда нашуд.",
    "customerPortal.auth.activate.success": "Кабинет фаъол шуд.",

    // --- сессия ---
    "customerPortal.auth.session.restoring": "Санҷиши сессия…",
    "customerPortal.auth.session.expired": "Сессия ба охир расид. Аз нав ворид шавед.",
    "customerPortal.auth.logout.action": "Баромад",
  },

  ru: {
    "customerPortal.auth.login.title": "Вход",
    "customerPortal.auth.login.subtitle": "Войдите в кабинет покупателя.",
    "customerPortal.auth.login.identifier": "Телефон или электронная почта",
    "customerPortal.auth.login.identifierHint": "Тот номер, который вы дали компании.",
    "customerPortal.auth.login.password": "Пароль",
    "customerPortal.auth.login.submit": "Войти",
    "customerPortal.auth.login.submitting": "Выполняется вход…",
    "customerPortal.auth.login.error.required": "Заполните оба поля.",
    "customerPortal.auth.login.error.failed": "Неверный телефон/почта или пароль.",
    "customerPortal.auth.login.forgotPassword": "Я забыл пароль",

    "customerPortal.auth.reset.request.title": "Восстановление пароля",
    "customerPortal.auth.reset.request.subtitle":
      "Укажите вашу почту — мы отправим ссылку для установки нового пароля.",
    "customerPortal.auth.reset.request.email": "Электронная почта",
    "customerPortal.auth.reset.request.emailHint": "Та почта, которую вы дали компании.",
    "customerPortal.auth.reset.request.submit": "Отправить ссылку",
    "customerPortal.auth.reset.request.submitting": "Отправляем…",
    "customerPortal.auth.reset.request.sent":
      "Если эта почта есть в системе, ссылка для восстановления отправлена. Проверьте почтовый ящик.",
    "customerPortal.auth.reset.request.error.required": "Укажите электронную почту.",
    "customerPortal.auth.reset.request.error.rateLimited":
      "Слишком частые запросы. Подождите минуту.",
    "customerPortal.auth.reset.request.error.failed":
      "Не удалось отправить запрос. Попробуйте чуть позже.",

    "customerPortal.auth.reset.confirm.title": "Новый пароль",
    "customerPortal.auth.reset.confirm.subtitle": "Задайте новый пароль для своего кабинета.",
    "customerPortal.auth.reset.confirm.password": "Новый пароль",
    "customerPortal.auth.reset.confirm.passwordConfirm": "Повторите пароль",
    "customerPortal.auth.reset.confirm.submit": "Сохранить",
    "customerPortal.auth.reset.confirm.submitting": "Сохраняем…",
    "customerPortal.auth.reset.confirm.success":
      "Пароль изменён. Все другие устройства вышли из кабинета — войдите с новым паролем.",
    "customerPortal.auth.reset.confirm.error.required": "Заполните оба поля.",
    "customerPortal.auth.reset.confirm.error.mismatch": "Пароли не совпадают.",
    "customerPortal.auth.reset.confirm.error.missingLink":
      "Ссылка неполная. Откройте ссылку из письма заново.",
    "customerPortal.auth.reset.confirm.error.linkInvalid":
      "Ссылка недействительна или уже использована. Начните восстановление заново.",
    "customerPortal.auth.reset.confirm.error.linkExpired":
      "Срок действия ссылки истёк. Запросите новую ссылку.",
    "customerPortal.auth.reset.confirm.error.linkBlocked":
      "Слишком много попыток. Запросите новую ссылку.",
    "customerPortal.auth.reset.confirm.error.weakPassword":
      "Новый пароль не отвечает требованиям: сделайте его длиннее и сложнее.",
    "customerPortal.auth.reset.confirm.error.rateLimited":
      "Слишком частые запросы. Подождите минуту.",
    "customerPortal.auth.reset.confirm.error.failed": "Не удалось изменить пароль.",
    "customerPortal.auth.reset.backToLogin": "Вернуться на страницу входа",

    "customerPortal.auth.activate.title": "Активация кабинета",
    "customerPortal.auth.activate.subtitle": "Задайте пароль для своего кабинета.",
    "customerPortal.auth.activate.password": "Новый пароль",
    "customerPortal.auth.activate.passwordConfirm": "Повторите пароль",
    "customerPortal.auth.activate.submit": "Активировать",
    "customerPortal.auth.activate.submitting": "Активация…",
    "customerPortal.auth.activate.error.missingToken":
      "Ссылка приглашения неполная. Откройте ссылку из SMS заново.",
    "customerPortal.auth.activate.error.required": "Заполните оба поля.",
    "customerPortal.auth.activate.error.mismatch": "Пароли не совпадают.",
    "customerPortal.auth.activate.error.failed": "Не удалось активировать кабинет.",
    "customerPortal.auth.activate.success": "Кабинет активирован.",

    "customerPortal.auth.session.restoring": "Проверка сессии…",
    "customerPortal.auth.session.expired": "Сессия истекла. Войдите заново.",
    "customerPortal.auth.logout.action": "Выйти",
  },

  en: {
    "customerPortal.auth.login.title": "Sign in",
    "customerPortal.auth.login.subtitle": "Sign in to your customer portal.",
    "customerPortal.auth.login.identifier": "Phone or email",
    "customerPortal.auth.login.identifierHint": "The number you gave to the company.",
    "customerPortal.auth.login.password": "Password",
    "customerPortal.auth.login.submit": "Sign in",
    "customerPortal.auth.login.submitting": "Signing in…",
    "customerPortal.auth.login.error.required": "Fill in both fields.",
    "customerPortal.auth.login.error.failed": "Wrong phone/email or password.",
    "customerPortal.auth.login.forgotPassword": "I forgot my password",

    "customerPortal.auth.reset.request.title": "Reset your password",
    "customerPortal.auth.reset.request.subtitle":
      "Enter your email and we will send a link for setting a new password.",
    "customerPortal.auth.reset.request.email": "Email",
    "customerPortal.auth.reset.request.emailHint": "The email you gave to the company.",
    "customerPortal.auth.reset.request.submit": "Send the link",
    "customerPortal.auth.reset.request.submitting": "Sending…",
    "customerPortal.auth.reset.request.sent":
      "If this email is in the system, a reset link has been sent. Check your mailbox.",
    "customerPortal.auth.reset.request.error.required": "Enter your email.",
    "customerPortal.auth.reset.request.error.rateLimited":
      "Too many requests. Wait a minute and try again.",
    "customerPortal.auth.reset.request.error.failed":
      "Could not send the request. Try again a little later.",

    "customerPortal.auth.reset.confirm.title": "New password",
    "customerPortal.auth.reset.confirm.subtitle": "Set a new password for your portal.",
    "customerPortal.auth.reset.confirm.password": "New password",
    "customerPortal.auth.reset.confirm.passwordConfirm": "Repeat the password",
    "customerPortal.auth.reset.confirm.submit": "Save",
    "customerPortal.auth.reset.confirm.submitting": "Saving…",
    "customerPortal.auth.reset.confirm.success":
      "The password has been changed. Every other device was signed out — sign in with the new password.",
    "customerPortal.auth.reset.confirm.error.required": "Fill in both fields.",
    "customerPortal.auth.reset.confirm.error.mismatch": "The passwords do not match.",
    "customerPortal.auth.reset.confirm.error.missingLink":
      "The link is incomplete. Open the link from the email again.",
    "customerPortal.auth.reset.confirm.error.linkInvalid":
      "The link is invalid or already used. Start the reset again.",
    "customerPortal.auth.reset.confirm.error.linkExpired":
      "The link has expired. Request a new one.",
    "customerPortal.auth.reset.confirm.error.linkBlocked":
      "Too many attempts. Request a new link.",
    "customerPortal.auth.reset.confirm.error.weakPassword":
      "The new password does not meet the requirements: make it longer and more complex.",
    "customerPortal.auth.reset.confirm.error.rateLimited":
      "Too many requests. Wait a minute and try again.",
    "customerPortal.auth.reset.confirm.error.failed": "Could not change the password.",
    "customerPortal.auth.reset.backToLogin": "Back to the sign-in page",

    "customerPortal.auth.activate.title": "Activate your portal",
    "customerPortal.auth.activate.subtitle": "Set a password for your portal.",
    "customerPortal.auth.activate.password": "New password",
    "customerPortal.auth.activate.passwordConfirm": "Repeat the password",
    "customerPortal.auth.activate.submit": "Activate",
    "customerPortal.auth.activate.submitting": "Activating…",
    "customerPortal.auth.activate.error.missingToken":
      "The invitation link is incomplete. Open the link from the SMS again.",
    "customerPortal.auth.activate.error.required": "Fill in both fields.",
    "customerPortal.auth.activate.error.mismatch": "The passwords do not match.",
    "customerPortal.auth.activate.error.failed": "Could not activate the portal.",
    "customerPortal.auth.activate.success": "The portal is active.",

    "customerPortal.auth.session.restoring": "Checking the session…",
    "customerPortal.auth.session.expired": "The session expired. Sign in again.",
    "customerPortal.auth.logout.action": "Sign out",
  },
};
