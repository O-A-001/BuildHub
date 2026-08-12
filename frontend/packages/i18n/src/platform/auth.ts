// Вуруд ба консоли платформа ва ҳолати сессия.
//
// *** ЧАРО МАЙДОНИ 2FA ДАР ФОРМА ҲАМЕША ҲАСТ ***
// `IsPlatformStaff` барои ҳар дархости `/platform/**` дастгоҳи TOTP-и
// ТАСДИҚШУДАРО талаб мекунад. Яъне корбари бе 2FA метавонад бомуваффақият
// логин кунад (login-и умумӣ инро талаб намекунад) ва фавран дар қадами
// дуюм 403 гирад. Майдони пинҳоншуда ин ҳолатро ба «система вайрон аст»
// табдил медод, аз ин рӯ он ошкор аст ва матни зери он сабабро мегӯяд.

import type { PlatformNamespace } from "./types";

export const auth: PlatformNamespace = {
  tg: {
    "platform.auth.login.title": "Консоли платформа",
    "platform.auth.login.subtitle":
      "Дастрасӣ танҳо барои дастаи платформа. Ҳар вуруд дар журнал сабт мешавад.",
    "platform.auth.login.identifier": "Почта ё телефон",
    "platform.auth.login.identifierHint": "Ҳамон ҳисоби кории шумо.",
    "platform.auth.login.password": "Парол",
    "platform.auth.login.totp": "Рамзи 2FA",
    "platform.auth.login.totpHint":
      "Шаш рақам аз барномаи аутентификатор. Барои консол ҲАТМИСТ.",
    "platform.auth.login.submit": "Ворид шудан",
    "platform.auth.login.submitting": "Вуруд…",
    "platform.auth.login.error.required": "Почта/телефон ва паролро пур кунед.",
    "platform.auth.login.error.failed": "Вуруд иҷро нашуд.",
    "platform.auth.login.error.noAccess":
      "Ин ҳисоб ба консоли платформа дастрасӣ надорад.",

    "platform.auth.logout.action": "Баромад",
    "platform.auth.session.restoring": "Сессия барқарор шуда истодааст…",
    "platform.auth.session.expired": "Сессия нест. Ба саҳифаи вуруд равед.",

    "platform.auth.role.label": "Нақш",
    "platform.auth.role.super_admin": "Маъмури калон",
    "platform.auth.role.support": "Дастгирӣ",
    "platform.auth.role.billing": "Ҳисоббаробаркунӣ",
    "platform.auth.role.unknown": "Нақши номаълум",
    "platform.auth.permissions.label": "Иҷозатҳо",
  },

  ru: {
    "platform.auth.login.title": "Консоль платформы",
    "platform.auth.login.subtitle":
      "Доступ только для команды платформы. Каждый вход записывается в журнал.",
    "platform.auth.login.identifier": "Почта или телефон",
    "platform.auth.login.identifierHint": "Ваша рабочая учётная запись.",
    "platform.auth.login.password": "Пароль",
    "platform.auth.login.totp": "Код 2FA",
    "platform.auth.login.totpHint":
      "Шесть цифр из приложения-аутентификатора. Для консоли ОБЯЗАТЕЛЕН.",
    "platform.auth.login.submit": "Войти",
    "platform.auth.login.submitting": "Вход…",
    "platform.auth.login.error.required": "Заполните почту/телефон и пароль.",
    "platform.auth.login.error.failed": "Войти не удалось.",
    "platform.auth.login.error.noAccess":
      "У этой учётной записи нет доступа к консоли платформы.",

    "platform.auth.logout.action": "Выход",
    "platform.auth.session.restoring": "Восстановление сессии…",
    "platform.auth.session.expired": "Сессии нет. Перейдите на страницу входа.",

    "platform.auth.role.label": "Роль",
    "platform.auth.role.super_admin": "Супер-администратор",
    "platform.auth.role.support": "Поддержка",
    "platform.auth.role.billing": "Биллинг",
    "platform.auth.role.unknown": "Неизвестная роль",
    "platform.auth.permissions.label": "Права доступа",
  },

  en: {
    "platform.auth.login.title": "Platform console",
    "platform.auth.login.subtitle":
      "Platform team only. Every sign-in is written to the audit log.",
    "platform.auth.login.identifier": "Email or phone",
    "platform.auth.login.identifierHint": "Your staff account.",
    "platform.auth.login.password": "Password",
    "platform.auth.login.totp": "2FA code",
    "platform.auth.login.totpHint":
      "Six digits from your authenticator app. REQUIRED for the console.",
    "platform.auth.login.submit": "Sign in",
    "platform.auth.login.submitting": "Signing in…",
    "platform.auth.login.error.required": "Fill in the email/phone and the password.",
    "platform.auth.login.error.failed": "Sign-in failed.",
    "platform.auth.login.error.noAccess":
      "This account has no access to the platform console.",

    "platform.auth.logout.action": "Sign out",
    "platform.auth.session.restoring": "Restoring the session…",
    "platform.auth.session.expired": "No session. Go to the sign-in page.",

    "platform.auth.role.label": "Role",
    "platform.auth.role.super_admin": "Super admin",
    "platform.auth.role.support": "Support",
    "platform.auth.role.billing": "Billing",
    "platform.auth.role.unknown": "Unknown role",
    "platform.auth.permissions.label": "Permissions",
  },
};
