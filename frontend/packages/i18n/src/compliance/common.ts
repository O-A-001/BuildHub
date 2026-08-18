// Матнҳои МУШТАРАКи маркази риояи қонун: сарлавҳа, навигатсия, ҳолатҳои
// умумии саҳифа ва номи доираҳо.
//
// Префиксҳои СОҲИБИИ ин файл: `compliance.common.`, `compliance.nav.`,
// `compliance.scope.` — ҷадвали соҳибият дар `__tests__/parity.test.ts`.

import type { ComplianceNamespace } from "./types";

export const common: ComplianceNamespace = {
  tg: {
    "compliance.common.title": "Маълумот ва ҳисоби ширкат",
    "compliance.common.subtitle":
      "Нусхаи маълумоти худро бигиред ё бастани ҳисобро дархост кунед.",
    "compliance.common.loading": "Боркунӣ…",
    "compliance.common.error": "Маълумот бор карда нашуд.",
    "compliance.common.retry": "Аз нав кӯшиш кунед",
    "compliance.common.refresh": "Навсозӣ",
    "compliance.common.forbidden": "Дастрасӣ манъ аст",
    "compliance.common.requiredPermission": "Иҷозати лозим",
    "compliance.common.close": "Пӯшидан",
    "compliance.common.cancel": "Бекор кардан",
    "compliance.common.empty": "Ҳанӯз ҳеҷ сабт нест.",
    "compliance.common.requestId": "Рамзи дархост",

    "compliance.nav.settings": "Танзимот",
    "compliance.nav.company": "Ширкат",
    "compliance.nav.compliance": "Маълумот ва ҳисоб",

    "compliance.scope.company": "Тамоми ширкат",
    "compliance.scope.user": "Як корбар",
    "compliance.scope.self": "Маълумоти ман",
    "compliance.scope.companyHint":
      "Ҳамаи маълумоти ширкат. Иҷозати алоҳида талаб карда мешавад.",
    "compliance.scope.userHint":
      "Танҳо маълумоти шахсии як корбар дар доираи ҳамин ширкат.",
  },
  ru: {
    "compliance.common.title": "Данные и учётная запись компании",
    "compliance.common.subtitle":
      "Получите копию своих данных или запросите закрытие учётной записи.",
    "compliance.common.loading": "Загрузка…",
    "compliance.common.error": "Не удалось загрузить данные.",
    "compliance.common.retry": "Повторить",
    "compliance.common.refresh": "Обновить",
    "compliance.common.forbidden": "Доступ запрещён",
    "compliance.common.requiredPermission": "Требуемое разрешение",
    "compliance.common.close": "Закрыть",
    "compliance.common.cancel": "Отмена",
    "compliance.common.empty": "Записей пока нет.",
    "compliance.common.requestId": "Идентификатор запроса",

    "compliance.nav.settings": "Настройки",
    "compliance.nav.company": "Компания",
    "compliance.nav.compliance": "Данные и учётная запись",

    "compliance.scope.company": "Вся компания",
    "compliance.scope.user": "Один пользователь",
    "compliance.scope.self": "Мои данные",
    "compliance.scope.companyHint":
      "Все данные компании. Требуется отдельное разрешение.",
    "compliance.scope.userHint":
      "Только персональные данные одного пользователя в рамках этой компании.",
  },
  en: {
    "compliance.common.title": "Company data and account",
    "compliance.common.subtitle":
      "Get a copy of your data or request closure of the account.",
    "compliance.common.loading": "Loading…",
    "compliance.common.error": "Could not load the data.",
    "compliance.common.retry": "Try again",
    "compliance.common.refresh": "Refresh",
    "compliance.common.forbidden": "Access denied",
    "compliance.common.requiredPermission": "Required permission",
    "compliance.common.close": "Close",
    "compliance.common.cancel": "Cancel",
    "compliance.common.empty": "No records yet.",
    "compliance.common.requestId": "Request ID",

    "compliance.nav.settings": "Settings",
    "compliance.nav.company": "Company",
    "compliance.nav.compliance": "Data and account",

    "compliance.scope.company": "Entire company",
    "compliance.scope.user": "A single user",
    "compliance.scope.self": "My data",
    "compliance.scope.companyHint":
      "All company data. A separate permission is required.",
    "compliance.scope.userHint":
      "Only the personal data of one user within this company.",
  },
};
