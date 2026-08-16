// Саҳифаи ИСТИФОДА — матни ҷадвали «ширкат ⟷ ҳудуди план».
//
// *** ЧАРО ИН NAMESPACE МАТНИ «МАЪЛУМОТ НЕСТ»-И ЗИЁД ДОРАД ***
// Дар backend `GET /platform/usage/` ВУҶУД НАДОРАД. Саҳифа аз ду ҷавоби
// мавҷуда сохта мешавад (`companies/` + `plans/`) ва аз ин рӯ ҳолатҳое пайдо
// мешаванд, ки endpoint-и махсус онҳоро надошт:
//
//   * ширкат обуна надорад -> ҳудуд НОМАЪЛУМ аст (на «бемаҳдудият»!);
//   * коди плани ширкат дар каталог нест (план архив шуд) -> ҳамон ҳолат;
//   * `storage_bytes` дар сатри рӯйхати ширкатҳо УМУМАН нест — он танҳо дар
//     `GET /platform/companies/{id}/` мебошад.
//
// Ҳар се ҳолат матни ХУДРО доранд. Матни ягонаи «—» оператори платформаро ба
// хулосаи нодуруст мебурд: «ҳудуд нест» ва «ҳудуд бемаҳдуд аст» дар қарори
// фурӯш ду чизи комилан гуногунанд.
//
// *** ЧАРО НАВОРИ ПЕШРАФТ ҲАМЕША МАТН ДОРАД ***
// Ранг ягона ҳомили маъно буда наметавонад (§9): корбари камбино ва чопи
// сиёҳу сафед ҳамон ҷадвалро мебинанд. Аз ин рӯ ҳар навор дар паҳлӯи худ
// «истифодашуда аз ҳад»-и МАТНӢ дорад ва «аз ҳад гузашт» низ калимаи ошкор
// аст, на танҳо ранги сурх.

import type { PlatformNamespace } from "./types";

export const usage: PlatformNamespace = {
  tg: {
    "platform.usage.title": "Истифода",
    "platform.usage.subtitle": "Истифодаи ширкатҳо нисбат ба ҳудуди плани онҳо",
    "platform.usage.derivedNotice":
      "Ин ҷадвал аз рӯйхати ширкатҳо ва каталоги планҳо сохта шудааст: ҳудуд аз рӯи коди плани ширкат ёфта мешавад.",
    "platform.usage.searchLabel": "Ҷустуҷӯ",
    "platform.usage.searchPlaceholder": "Ном, slug ё почта",
    "platform.usage.filter.status": "Ҳолати ширкат",
    "platform.usage.filter.plan": "Коди план",
    "platform.usage.filter.overLimit": "Танҳо аз ҳад гузашта",

    "platform.usage.column.company": "Ширкат",
    "platform.usage.column.plan": "План",
    "platform.usage.column.subscription": "Обуна",
    "platform.usage.column.users": "Корбарон",
    "platform.usage.column.projects": "Лоиҳаҳо",
    "platform.usage.column.storage": "Захира",
    "platform.usage.column.details": "Тафсилот",

    "platform.usage.unlimited": "Бемаҳдудият",
    "platform.usage.unknownLimit": "Ҳудуд номаълум",
    "platform.usage.unknownLimitHint":
      "Ширкат обуна надорад ё коди плани он дар каталог нест.",
    "platform.usage.overLimit": "Аз ҳад гузашт",
    "platform.usage.withinLimit": "Дар доираи ҳад",
    "platform.usage.of": "аз",
    "platform.usage.used": "истифода шуд",
    // *** ЧАРО МАТНИ ИН КАЛИД ДАР Phase 17 ИВАЗ ШУД ***
    // Пештар он мегуфт «ҳаҷми захира дар рӯйхат нест — онро дар тафсилоти
    // ширкат бинед». Ҳоло `GET /platform/companies/` майдони `storage_bytes`
    // дорад ва он ҳамон рақами `_storage_bytes`-и ҷамъбастӣ мебошад. Калид
    // мемонад, вале акнун МАЪНОи рақамро тавзеҳ медиҳад, на набудани онро:
    // ҳудуди захира дар каталоги план байт аст ва ҷадвал онро табдил
    // намедиҳад.
    "platform.usage.storageUnavailable":
      "Ҳаҷми захира ҷамъи файлҳои ширкат аст; ҳудуди план дар ин сутун ҳисоб намешавад — онро дар тафсилоти ширкат бинед.",
    "platform.usage.openCompany": "Кушодани ширкат",
    "platform.usage.empty": "Ягон ширкат ёфт нашуд",
  },

  ru: {
    "platform.usage.title": "Использование",
    "platform.usage.subtitle": "Использование компаний относительно лимитов их плана",
    "platform.usage.derivedNotice":
      "Таблица построена из списка компаний и каталога планов: лимит находится по коду плана компании.",
    "platform.usage.searchLabel": "Поиск",
    "platform.usage.searchPlaceholder": "Название, slug или почта",
    "platform.usage.filter.status": "Статус компании",
    "platform.usage.filter.plan": "Код плана",
    "platform.usage.filter.overLimit": "Только превысившие лимит",

    "platform.usage.column.company": "Компания",
    "platform.usage.column.plan": "План",
    "platform.usage.column.subscription": "Подписка",
    "platform.usage.column.users": "Пользователи",
    "platform.usage.column.projects": "Проекты",
    "platform.usage.column.storage": "Хранилище",
    "platform.usage.column.details": "Подробности",

    "platform.usage.unlimited": "Без ограничений",
    "platform.usage.unknownLimit": "Лимит неизвестен",
    "platform.usage.unknownLimitHint":
      "У компании нет подписки либо код её плана отсутствует в каталоге.",
    "platform.usage.overLimit": "Лимит превышен",
    "platform.usage.withinLimit": "В пределах лимита",
    "platform.usage.of": "из",
    "platform.usage.used": "использовано",
    "platform.usage.storageUnavailable":
      "Объём хранилища — это суммарный размер файлов компании; лимит плана в этой колонке не считается — смотрите его в карточке компании.",
    "platform.usage.openCompany": "Открыть компанию",
    "platform.usage.empty": "Компании не найдены",
  },

  en: {
    "platform.usage.title": "Usage",
    "platform.usage.subtitle": "Company usage against the limits of their plan",
    "platform.usage.derivedNotice":
      "This table is built from the company list and the plan catalogue: the limit is looked up by the company plan code.",
    "platform.usage.searchLabel": "Search",
    "platform.usage.searchPlaceholder": "Name, slug or email",
    "platform.usage.filter.status": "Company status",
    "platform.usage.filter.plan": "Plan code",
    "platform.usage.filter.overLimit": "Over limit only",

    "platform.usage.column.company": "Company",
    "platform.usage.column.plan": "Plan",
    "platform.usage.column.subscription": "Subscription",
    "platform.usage.column.users": "Users",
    "platform.usage.column.projects": "Projects",
    "platform.usage.column.storage": "Storage",
    "platform.usage.column.details": "Details",

    "platform.usage.unlimited": "Unlimited",
    "platform.usage.unknownLimit": "Limit unknown",
    "platform.usage.unknownLimitHint":
      "The company has no subscription, or its plan code is missing from the catalogue.",
    "platform.usage.overLimit": "Over the limit",
    "platform.usage.withinLimit": "Within the limit",
    "platform.usage.of": "of",
    "platform.usage.used": "used",
    "platform.usage.storageUnavailable":
      "Storage size is the total of the company's files; the plan cap is not evaluated in this column — open the company card for it.",
    "platform.usage.openCompany": "Open company",
    "platform.usage.empty": "No companies found",
  },
};
