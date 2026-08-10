// Матни вуруд ва фаъолсозии портали муштарӣ (Phase 9).
//
// *** ЧАРО ПАЁМИ ХАТО ЯК ХЕЛ АСТ ***
// `login.error.failed` қасдан НАМЕГӮЯД, ки маҳз чӣ хато буд (телефон нест ё
// парол нодуруст) — вагарна портал ба абзори санҷиши мавҷудияти рақами
// телефон табдил меёфт. Матни мушаххас танҳо барои хатоҳое, ки корбар онҳоро
// худаш ислоҳ карда метавонад (майдони холӣ, паролҳои номувофиқ).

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
