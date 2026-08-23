"use client";

// Луғати иловагии модули "Воҳидҳо".
//
// Пакети муштарак `@buildhub/i18n` ба агенти дигар тааллуқ дорад, бинобар ин
// калидҳои хоси ин модул дар ҳамин ҷо нигоҳ дошта мешаванд. `unitTranslate`
// аввал ба луғати муштарак муроҷиат мекунад ва танҳо баъд ба луғати маҳаллӣ —
// ҳамин тавр ҳеҷ калиди муштарак дубора таъриф намешавад.
//
// ҲАМАИ матнҳои корбар бояд аз ин ҷо ё аз пакети муштарак гирифта шаванд —
// матни сахткодшуда дар компонентҳо мамнӯъ аст.

import { useCallback } from "react";
import { DEFAULT_LOCALE, hasTranslation, translate, type Locale } from "@buildhub/i18n";
import { useLocale } from "../../locale";

const tg = {
  // --- рӯйхат ---
  "units.list.newUnit": "Воҳиди нав",
  "units.detail.sections": "Бахшҳо",
  "units.chessboard.legend": "Афсона",
  "units.list.bulkCreate": "Сохтани оммавӣ",
  "units.list.bulkUpdate": "Тағйири оммавӣ",
  "units.list.import": "Воридот",
  "units.list.chessboard": "Ҷадвали шоҳмотӣ",
  "units.list.selected": "Интихобшуда",
  "units.list.clearSelection": "Интихобро тоза кардан",
  "units.list.includeArchived": "Бо бойгонӣ",
  "units.list.localFilters": "Филтрҳои маҳаллӣ",
  "units.list.localFiltersHint":
    "Хусусиятҳои иловагӣ дар API филтр намешаванд — онҳо танҳо дар саҳифаи боршуда татбиқ мешаванд.",
  "units.list.minArea": "Масоҳат аз",
  "units.list.maxArea": "Масоҳат то",
  "units.list.minPrice": "Нарх аз",
  "units.list.maxPrice": "Нарх то",
  "units.list.feature": "Хусусият",
  "units.list.featureValue": "Қимати хусусият",
  "units.list.anyValue": "Ҳар қимат",
  "units.list.hiddenLocally": "Бо филтрҳои маҳаллӣ пинҳон шуд",
  "units.list.perPage": "Дар саҳифа",
  "units.list.sortHint": "Барои тартиб сарлавҳаро зер кунед",
  "units.list.selectAll": "Ҳамаро интихоб кардан",
  "units.list.needBuildingForImport": "Барои воридот бинои мушаххас лозим аст.",
  "units.list.moreFilters": "Филтрҳои иловагӣ",
  "units.list.moreFiltersHint":
    "Ин филтрҳо ба API мераванд — натиҷа аз тамоми пойгоҳ филтр мешавад, на танҳо аз саҳифаи ҷорӣ.",
  "units.list.location": "Ҷойгиршавӣ",
  "units.list.flags": "Нишонаҳо",
  "units.list.reservationExpired": "Мӯҳлати захира гузашт",
  "units.list.availabilityFrom": "Дастрасӣ аз",
  "units.list.availabilityTo": "Дастрасӣ то",

  // --- нишонаҳои кӯтоҳи рӯйхат ---
  "units.flag.featured": "Тавсияшуда",
  "units.flag.public": "Оммавӣ",

  // --- тафсилот ---
  "units.detail.identity": "Шиносоӣ",
  "units.detail.hierarchy": "Иерархия",
  "units.detail.areas": "Масоҳатҳо",
  "units.detail.attributes": "Хусусиятҳои асосӣ",
  "units.detail.features": "Хусусиятҳои иловагӣ",
  "units.detail.pricing": "Нархгузорӣ",
  "units.detail.sales": "Фурӯш",
  "units.detail.system": "Маълумоти системавӣ",
  "units.detail.noFeatures": "Хусусияти иловагӣ нест",
  "units.detail.priceLocked": "Нарх қулф аст",
  "units.detail.rowVersion": "Версияи сабт",
  "units.detail.openHistory": "Таърих",
  "units.detail.openMedia": "Медиа",
  "units.detail.openDocuments": "Ҳуҷҷатҳо",
  "units.detail.openPricing": "Тағйири нарх",
  "units.detail.availability": "Дастрасӣ ва бронь",
  "units.detail.recentStatusHistory": "Тағйироти охирини ҳолат",
  "units.detail.recentPriceHistory": "Тағйироти охирини нарх",
  "units.detail.showAllHistory": "Ҳамаи таърих",
  "units.detail.reservationExpired": "Мӯҳлати захира гузаштааст",

  // --- панели амалҳо ---
  "units.actions.title": "Амалҳои дастрас",
  "units.actions.none": "Ягон амал дастрас нест",
  "units.actions.changeStatus": "Тағйири ҳолат",
  "units.actions.source": "Амалҳо аз backend гирифта мешаванд (allowed-actions).",

  // --- форма ---
  "units.form.identity": "Шиносоӣ",
  "units.form.geometry": "Геометрия",
  "units.form.attributes": "Хусусиятҳо",
  "units.form.pricing": "Нархгузорӣ",
  "units.form.pricingCreateOnly":
    "Нарх танҳо ҳангоми сохтан гузошта мешавад; баъдан саҳифаи «Тағйири нарх» истифода шавад.",
  "units.form.requiredHint": "Майдонҳои бо * ҳатмӣ мебошанд.",
  "units.form.basics": "Маълумоти асосӣ",
  "units.form.hierarchy": "Иерархия",
  "units.form.areasRooms": "Масоҳат ва ҳуҷраҳо",
  "units.form.sales": "Фурӯш ва дастрасӣ",
  "units.form.notes": "Қайдҳо",
  "units.form.staleReloaded":
    "Маълумот аз нав гирифта шуд. Тағйироти худро аз нав дохил карда, такрор нигоҳ доред.",
  "units.form.reload": "Маълумотро аз нав гирифтан",
  "units.form.error.negative": "Қимат манфӣ буда наметавонад",
  "units.form.error.areaTooLarge": "Аз масоҳати умумӣ зиёд буда наметавонад",
  "units.form.error.areaSum":
    "Ҷамъи масоҳати зист ва ошхона аз масоҳати умумӣ зиёд буда наметавонад",
  "units.form.error.bedrooms": "Шумораи хобгоҳҳо аз шумораи ҳуҷраҳо зиёд буда наметавонад",
  "units.form.error.reservationPast": "Мӯҳлати захира бояд дар оянда бошад",

  // --- нархгузорӣ ---
  "units.pricing.current": "Қиматҳои ҷорӣ",
  "units.pricing.new": "Қиматҳои нав",
  "units.pricing.preview": "Пешнамоиши ҳисоб",
  "units.pricing.keepCurrent": "Холӣ монад — қимати ҷорӣ нигоҳ дошта мешавад.",
  "units.pricing.formula": "Нархи ниҳоӣ = нархи асосӣ − тахфиф",
  "units.pricing.locked": "Нархи ин воҳид то санаи муайян қулф аст.",
  "units.pricing.previewHint":
    "Пешнамоиш танҳо тахминист — қимати ниҳоиро сервер ҳисоб мекунад ва баъди нигоҳдорӣ аз ҷавоби он гирифта мешавад.",
  "units.pricing.lockHint": "Барои гузоштани қулф иҷозати 'unit.lock_price' лозим аст.",
  "units.pricing.lockDenied": "Барои қулфи нарх иҷозат надоред.",
  "units.pricing.recentHistory": "Тағйироти охирини нарх",
  "units.pricing.areaHint":
    "Агар нарх барои 1 м² дода шавад, вале нархи асосӣ не — сервер онро аз ҳамин масоҳат ҳисоб мекунад.",

  // --- таърих ---
  "units.history.statusTab": "Таърихи ҳолат",
  "units.history.priceTab": "Таърихи нарх",
  "units.history.from": "Аз",
  "units.history.to": "Ба",
  "units.history.versionBefore": "Версия (пеш)",
  "units.history.versionAfter": "Версия (баъд)",
  "units.history.actor": "Иҷрокунанда",
  "units.history.source": "Манбаъ",

  // --- медиа ва ҳуҷҷатҳо ---
  "units.media.attach": "Илова кардани медиа",
  "units.media.fileId": "ID-и файл",
  "units.media.fileIdHint":
    "Файл бояд пешакӣ тавассути /files бор карда шавад; ин ҷо танҳо ID-и он часпонда мешавад.",
  "units.media.open": "Кушодан",
  "units.media.cover": "Сурати асосӣ",
  "units.documents.attach": "Илова кардани ҳуҷҷат",
  "units.documents.confidential": "Махфӣ",

  // --- сохтани оммавӣ ---
  "units.bulkCreate.scope": "1. Ҷойгиршавӣ",
  "units.bulkCreate.plan": "2. Нақшаи рақамгузорӣ",
  "units.bulkCreate.defaults": "3. Қиматҳои пешфарз",
  "units.bulkCreate.result": "Натиҷа",
  "units.bulkCreate.floorFrom": "Ошёна аз",
  "units.bulkCreate.floorTo": "Ошёна то",
  "units.bulkCreate.perFloor": "Дар як ошёна",
  "units.bulkCreate.startNumber": "Рақами аввал",
  "units.bulkCreate.pattern": "Шаблони рақам",
  "units.bulkCreate.patternHint":
    "Ҷойнишинҳо: {floor} — ошёна, {index} — рақами тартибӣ дар ошёна (2 рақам), {seq} — рақами умумӣ.",
  "units.bulkCreate.generate": "Сохтани пешнамоиш",
  "units.bulkCreate.rows": "Сатрҳо",
  "units.bulkCreate.valid": "Дуруст",
  "units.bulkCreate.invalid": "Хато",
  "units.bulkCreate.created": "Сохта шуд",
  "units.bulkCreate.commit": "Тасдиқ ва сохтан",
  "units.bulkCreate.needBuilding": "Аввал лоиҳа ва бино интихоб кунед.",

  // --- тағйири оммавӣ ---
  "units.bulkUpdate.scope": "Доираи амал",
  "units.bulkUpdate.byFilters": "Аз рӯи филтрҳо",
  "units.bulkUpdate.bySelection": "Аз рӯи интихоб",
  "units.bulkUpdate.selectionCount": "Воҳидҳои интихобшуда",
  "units.bulkUpdate.selectionEmpty":
    "Интихоб холӣ аст — ба рӯйхат баргардед ва воҳидҳоро интихоб кунед.",
  "units.bulkUpdate.operation": "Амал",
  "units.bulkUpdate.matched": "Мувофиқ",
  "units.bulkUpdate.updated": "Навсозӣ шуд",
  "units.bulkUpdate.invalidRows": "Сатрҳои радшуда",
  "units.bulkUpdate.pickOperation": "Амалро интихоб кунед",

  // --- воридот ---
  "units.import.template": "Боргирии шаблон (CSV)",
  "units.import.requiredColumns": "Сутуни ҳатмӣ",
  "units.import.optionalColumns": "Сутунҳои ихтиёрӣ",
  "units.import.pickBuilding": "Лоиҳа ва биноро интихоб кунед",
  "units.import.rowErrors": "Хатоҳои сатрҳо",
  "units.import.polling": "Ҳолати кор пайгирӣ шуда истодааст...",
  "units.import.jobStatus": "Ҳолати кор",

  // --- шоҳмотӣ ---
  "units.chessboard.pickBuilding": "Барои дидани ҷадвал бино интихоб кунед.",

  // --- умумӣ ---
  "units.common.row": "Сатр",
  "units.common.index": "№",
  "units.common.errors": "Хатоҳо",
  "units.common.notSet": "—",
  "units.common.backToList": "Ба рӯйхат",
  "units.common.noSelection": "Ҳеҷ чиз интихоб нашудааст",
  "units.common.pageOnly": "танҳо саҳифаи ҷорӣ",
};

type UnitKey = keyof typeof tg;
type UnitDict = Record<UnitKey, string>;

const ru: UnitDict = {
  "units.list.newUnit": "Новое помещение",
  "units.detail.sections": "Разделы",
  "units.chessboard.legend": "Легенда",
  "units.list.bulkCreate": "Массовое создание",
  "units.list.bulkUpdate": "Массовое изменение",
  "units.list.import": "Импорт",
  "units.list.chessboard": "Шахматка",
  "units.list.selected": "Выбрано",
  "units.list.clearSelection": "Снять выбор",
  "units.list.includeArchived": "С архивом",
  "units.list.localFilters": "Локальные фильтры",
  "units.list.localFiltersHint":
    "Дополнительные характеристики не фильтруются в API — они применяются только к загруженной странице.",
  "units.list.minArea": "Площадь от",
  "units.list.maxArea": "Площадь до",
  "units.list.minPrice": "Цена от",
  "units.list.maxPrice": "Цена до",
  "units.list.feature": "Характеристика",
  "units.list.featureValue": "Значение характеристики",
  "units.list.anyValue": "Любое значение",
  "units.list.hiddenLocally": "Скрыто локальными фильтрами",
  "units.list.perPage": "На странице",
  "units.list.sortHint": "Нажмите на заголовок для сортировки",
  "units.list.selectAll": "Выбрать все",
  "units.list.needBuildingForImport": "Для импорта требуется конкретное здание.",
  "units.list.moreFilters": "Дополнительные фильтры",
  "units.list.moreFiltersHint":
    "Эти фильтры уходят в API — результат фильтруется по всей базе, а не только по текущей странице.",
  "units.list.location": "Расположение",
  "units.list.flags": "Признаки",
  "units.list.reservationExpired": "Резерв просрочен",
  "units.list.availabilityFrom": "Доступность с",
  "units.list.availabilityTo": "Доступность по",

  "units.flag.featured": "Рекомендуемая",
  "units.flag.public": "Публичная",

  "units.detail.identity": "Идентификация",
  "units.detail.hierarchy": "Иерархия",
  "units.detail.areas": "Площади",
  "units.detail.attributes": "Основные характеристики",
  "units.detail.features": "Дополнительные характеристики",
  "units.detail.pricing": "Ценообразование",
  "units.detail.sales": "Продажи",
  "units.detail.system": "Системные данные",
  "units.detail.noFeatures": "Дополнительных характеристик нет",
  "units.detail.priceLocked": "Цена заблокирована",
  "units.detail.rowVersion": "Версия записи",
  "units.detail.openHistory": "История",
  "units.detail.openMedia": "Медиа",
  "units.detail.openDocuments": "Документы",
  "units.detail.openPricing": "Изменить цену",
  "units.detail.availability": "Доступность и бронь",
  "units.detail.recentStatusHistory": "Последние изменения статуса",
  "units.detail.recentPriceHistory": "Последние изменения цены",
  "units.detail.showAllHistory": "Вся история",
  "units.detail.reservationExpired": "Срок брони истёк",

  "units.actions.title": "Доступные действия",
  "units.actions.none": "Нет доступных действий",
  "units.actions.changeStatus": "Изменить статус",
  "units.actions.source": "Действия приходят с backend (allowed-actions).",

  "units.form.identity": "Идентификация",
  "units.form.geometry": "Геометрия",
  "units.form.attributes": "Характеристики",
  "units.form.pricing": "Ценообразование",
  "units.form.pricingCreateOnly":
    "Цена задаётся только при создании; далее используйте страницу «Изменение цены».",
  "units.form.requiredHint": "Поля со звёздочкой обязательны.",
  "units.form.basics": "Основные данные",
  "units.form.hierarchy": "Иерархия",
  "units.form.areasRooms": "Площади и комнаты",
  "units.form.sales": "Продажи и доступность",
  "units.form.notes": "Заметки",
  "units.form.staleReloaded":
    "Данные перезагружены. Внесите изменения заново и сохраните ещё раз.",
  "units.form.reload": "Обновить данные",
  "units.form.error.negative": "Значение не может быть отрицательным",
  "units.form.error.areaTooLarge": "Не может превышать общую площадь",
  "units.form.error.areaSum": "Сумма жилой площади и кухни не может превышать общую площадь",
  "units.form.error.bedrooms": "Спален не может быть больше, чем комнат",
  "units.form.error.reservationPast": "Срок брони должен быть в будущем",

  "units.pricing.current": "Текущие значения",
  "units.pricing.new": "Новые значения",
  "units.pricing.preview": "Предпросмотр расчёта",
  "units.pricing.keepCurrent": "Пустое поле — текущее значение сохраняется.",
  "units.pricing.formula": "Итоговая цена = базовая цена − скидка",
  "units.pricing.locked": "Цена этого помещения заблокирована до указанной даты.",
  "units.pricing.previewHint":
    "Предпросмотр — только оценка: итоговое значение считает сервер, и после сохранения оно берётся из его ответа.",
  "units.pricing.lockHint": "Для установки блокировки нужно право 'unit.lock_price'.",
  "units.pricing.lockDenied": "У вас нет права блокировать цену.",
  "units.pricing.recentHistory": "Последние изменения цены",
  "units.pricing.areaHint":
    "Если задана цена за 1 м², но не базовая цена — сервер рассчитает её по этой площади.",

  "units.history.statusTab": "История статусов",
  "units.history.priceTab": "История цен",
  "units.history.from": "Из",
  "units.history.to": "В",
  "units.history.versionBefore": "Версия (до)",
  "units.history.versionAfter": "Версия (после)",
  "units.history.actor": "Исполнитель",
  "units.history.source": "Источник",

  "units.media.attach": "Прикрепить медиа",
  "units.media.fileId": "ID файла",
  "units.media.fileIdHint":
    "Файл должен быть загружен через /files; здесь прикрепляется только его ID.",
  "units.media.open": "Открыть",
  "units.media.cover": "Обложка",
  "units.documents.attach": "Прикрепить документ",
  "units.documents.confidential": "Конфиденциально",

  "units.bulkCreate.scope": "1. Размещение",
  "units.bulkCreate.plan": "2. Схема нумерации",
  "units.bulkCreate.defaults": "3. Значения по умолчанию",
  "units.bulkCreate.result": "Результат",
  "units.bulkCreate.floorFrom": "Этаж с",
  "units.bulkCreate.floorTo": "Этаж по",
  "units.bulkCreate.perFloor": "На этаже",
  "units.bulkCreate.startNumber": "Начальный номер",
  "units.bulkCreate.pattern": "Шаблон номера",
  "units.bulkCreate.patternHint":
    "Подстановки: {floor} — этаж, {index} — порядковый номер на этаже (2 цифры), {seq} — сквозной номер.",
  "units.bulkCreate.generate": "Построить предпросмотр",
  "units.bulkCreate.rows": "Строк",
  "units.bulkCreate.valid": "Корректных",
  "units.bulkCreate.invalid": "С ошибками",
  "units.bulkCreate.created": "Создано",
  "units.bulkCreate.commit": "Подтвердить и создать",
  "units.bulkCreate.needBuilding": "Сначала выберите проект и здание.",

  "units.bulkUpdate.scope": "Область действия",
  "units.bulkUpdate.byFilters": "По фильтрам",
  "units.bulkUpdate.bySelection": "По выбору",
  "units.bulkUpdate.selectionCount": "Выбранные помещения",
  "units.bulkUpdate.selectionEmpty":
    "Выбор пуст — вернитесь к списку и отметьте помещения.",
  "units.bulkUpdate.operation": "Операция",
  "units.bulkUpdate.matched": "Совпало",
  "units.bulkUpdate.updated": "Обновлено",
  "units.bulkUpdate.invalidRows": "Отклонённые строки",
  "units.bulkUpdate.pickOperation": "Выберите операцию",

  "units.import.template": "Скачать шаблон (CSV)",
  "units.import.requiredColumns": "Обязательная колонка",
  "units.import.optionalColumns": "Необязательные колонки",
  "units.import.pickBuilding": "Выберите проект и здание",
  "units.import.rowErrors": "Ошибки строк",
  "units.import.polling": "Отслеживается статус задания...",
  "units.import.jobStatus": "Статус задания",

  "units.chessboard.pickBuilding": "Выберите здание, чтобы увидеть шахматку.",

  "units.common.row": "Строка",
  "units.common.index": "№",
  "units.common.errors": "Ошибки",
  "units.common.notSet": "—",
  "units.common.backToList": "К списку",
  "units.common.noSelection": "Ничего не выбрано",
  "units.common.pageOnly": "только текущая страница",
};

const en: UnitDict = {
  "units.list.newUnit": "New unit",
  "units.detail.sections": "Sections",
  "units.chessboard.legend": "Legend",
  "units.list.bulkCreate": "Bulk create",
  "units.list.bulkUpdate": "Bulk update",
  "units.list.import": "Import",
  "units.list.chessboard": "Chessboard",
  "units.list.selected": "Selected",
  "units.list.clearSelection": "Clear selection",
  "units.list.includeArchived": "Include archived",
  "units.list.localFilters": "Local filters",
  "units.list.localFiltersHint":
    "Additional features are not filterable in the API — they apply to the loaded page only.",
  "units.list.minArea": "Area from",
  "units.list.maxArea": "Area to",
  "units.list.minPrice": "Price from",
  "units.list.maxPrice": "Price to",
  "units.list.feature": "Feature",
  "units.list.featureValue": "Feature value",
  "units.list.anyValue": "Any value",
  "units.list.hiddenLocally": "Hidden by local filters",
  "units.list.perPage": "Per page",
  "units.list.sortHint": "Click a column header to sort",
  "units.list.selectAll": "Select all",
  "units.list.needBuildingForImport": "Import requires a specific building.",
  "units.list.moreFilters": "More filters",
  "units.list.moreFiltersHint":
    "These filters go to the API — the result is filtered across the whole database, not just the loaded page.",
  "units.list.location": "Location",
  "units.list.flags": "Flags",
  "units.list.reservationExpired": "Reservation expired",
  "units.list.availabilityFrom": "Available from",
  "units.list.availabilityTo": "Available until",

  "units.flag.featured": "Featured",
  "units.flag.public": "Public",

  "units.detail.identity": "Identity",
  "units.detail.hierarchy": "Hierarchy",
  "units.detail.areas": "Areas",
  "units.detail.attributes": "Core attributes",
  "units.detail.features": "Additional features",
  "units.detail.pricing": "Pricing",
  "units.detail.sales": "Sales",
  "units.detail.system": "System data",
  "units.detail.noFeatures": "No additional features",
  "units.detail.priceLocked": "Price locked",
  "units.detail.rowVersion": "Record version",
  "units.detail.openHistory": "History",
  "units.detail.openMedia": "Media",
  "units.detail.openDocuments": "Documents",
  "units.detail.openPricing": "Change price",
  "units.detail.availability": "Availability and reservation",
  "units.detail.recentStatusHistory": "Recent status changes",
  "units.detail.recentPriceHistory": "Recent price changes",
  "units.detail.showAllHistory": "Full history",
  "units.detail.reservationExpired": "The reservation has expired",

  "units.actions.title": "Available actions",
  "units.actions.none": "No actions available",
  "units.actions.changeStatus": "Change status",
  "units.actions.source": "Actions come from the backend (allowed-actions).",

  "units.form.identity": "Identity",
  "units.form.geometry": "Geometry",
  "units.form.attributes": "Attributes",
  "units.form.pricing": "Pricing",
  "units.form.pricingCreateOnly":
    "Price is set on creation only; afterwards use the Change price page.",
  "units.form.requiredHint": "Fields marked with * are required.",
  "units.form.basics": "Basic information",
  "units.form.hierarchy": "Hierarchy",
  "units.form.areasRooms": "Areas and rooms",
  "units.form.sales": "Sales and availability",
  "units.form.notes": "Notes",
  "units.form.staleReloaded": "The data was reloaded. Re-apply your changes and save again.",
  "units.form.reload": "Reload the data",
  "units.form.error.negative": "The value cannot be negative",
  "units.form.error.areaTooLarge": "Cannot exceed the total area",
  "units.form.error.areaSum": "Living area plus kitchen area cannot exceed the total area",
  "units.form.error.bedrooms": "There cannot be more bedrooms than rooms",
  "units.form.error.reservationPast": "The reservation expiry must be in the future",

  "units.pricing.current": "Current values",
  "units.pricing.new": "New values",
  "units.pricing.preview": "Calculation preview",
  "units.pricing.keepCurrent": "Leave empty to keep the current value.",
  "units.pricing.formula": "Final price = base price − discount",
  "units.pricing.locked": "The price of this unit is locked until a set date.",
  "units.pricing.previewHint":
    "The preview is an estimate only — the server computes the final value and it is taken from its response after saving.",
  "units.pricing.lockHint": "Setting a lock requires the 'unit.lock_price' permission.",
  "units.pricing.lockDenied": "You are not allowed to lock the price.",
  "units.pricing.recentHistory": "Recent price changes",
  "units.pricing.areaHint":
    "If a price per m² is given without a base price, the server computes the base price from this area.",

  "units.history.statusTab": "Status history",
  "units.history.priceTab": "Price history",
  "units.history.from": "From",
  "units.history.to": "To",
  "units.history.versionBefore": "Version (before)",
  "units.history.versionAfter": "Version (after)",
  "units.history.actor": "Actor",
  "units.history.source": "Source",

  "units.media.attach": "Attach media",
  "units.media.fileId": "File ID",
  "units.media.fileIdHint":
    "The file must be uploaded through /files first; only its ID is attached here.",
  "units.media.open": "Open",
  "units.media.cover": "Cover",
  "units.documents.attach": "Attach document",
  "units.documents.confidential": "Confidential",

  "units.bulkCreate.scope": "1. Placement",
  "units.bulkCreate.plan": "2. Numbering plan",
  "units.bulkCreate.defaults": "3. Default values",
  "units.bulkCreate.result": "Result",
  "units.bulkCreate.floorFrom": "Floor from",
  "units.bulkCreate.floorTo": "Floor to",
  "units.bulkCreate.perFloor": "Per floor",
  "units.bulkCreate.startNumber": "Start number",
  "units.bulkCreate.pattern": "Number pattern",
  "units.bulkCreate.patternHint":
    "Placeholders: {floor} — floor, {index} — position on the floor (2 digits), {seq} — running number.",
  "units.bulkCreate.generate": "Build preview",
  "units.bulkCreate.rows": "Rows",
  "units.bulkCreate.valid": "Valid",
  "units.bulkCreate.invalid": "Invalid",
  "units.bulkCreate.created": "Created",
  "units.bulkCreate.commit": "Confirm and create",
  "units.bulkCreate.needBuilding": "Choose a project and a building first.",

  "units.bulkUpdate.scope": "Scope",
  "units.bulkUpdate.byFilters": "By filters",
  "units.bulkUpdate.bySelection": "By selection",
  "units.bulkUpdate.selectionCount": "Selected units",
  "units.bulkUpdate.selectionEmpty": "The selection is empty — go back to the list and pick units.",
  "units.bulkUpdate.operation": "Operation",
  "units.bulkUpdate.matched": "Matched",
  "units.bulkUpdate.updated": "Updated",
  "units.bulkUpdate.invalidRows": "Rejected rows",
  "units.bulkUpdate.pickOperation": "Pick an operation",

  "units.import.template": "Download template (CSV)",
  "units.import.requiredColumns": "Required column",
  "units.import.optionalColumns": "Optional columns",
  "units.import.pickBuilding": "Choose a project and a building",
  "units.import.rowErrors": "Row errors",
  "units.import.polling": "Polling the job status...",
  "units.import.jobStatus": "Job status",

  "units.chessboard.pickBuilding": "Choose a building to see the chessboard.",

  "units.common.row": "Row",
  "units.common.index": "#",
  "units.common.errors": "Errors",
  "units.common.notSet": "—",
  "units.common.backToList": "Back to list",
  "units.common.noSelection": "Nothing selected",
  "units.common.pageOnly": "current page only",
};

const UNIT_DICTS: Record<Locale, UnitDict> = { tg, ru, en };

/**
 * Ҳамаи калидҳои луғати модул дар як забон (барои тест ва абзорҳо).
 * Ҳар се забон бояд АЙНАН ҳамон маҷмӯаро дошта бошанд.
 */
export function unitLocaleKeys(locale: Locale): string[] {
  return Object.keys(UNIT_DICTS[locale]);
}

/** Аввал луғати муштарак, баъд луғати модул, баъд худи калид. */
export function unitTranslate(locale: Locale, key: string): string {
  if (hasTranslation(locale, key)) return translate(locale, key);
  const local = UNIT_DICTS[locale] as Record<string, string | undefined>;
  const fallback = UNIT_DICTS[DEFAULT_LOCALE] as Record<string, string | undefined>;
  return local[key] ?? fallback[key] ?? translate(locale, key);
}

export interface UnitLocale {
  locale: Locale;
  t: (key: string) => string;
}

/** `t` -и модул: ҳам калидҳои муштарак ва ҳам калидҳои маҳаллиро мефаҳмад. */
export function useUnitLocale(): UnitLocale {
  const { locale } = useLocale();
  const t = useCallback((key: string) => unitTranslate(locale, key), [locale]);
  return { locale, t };
}
