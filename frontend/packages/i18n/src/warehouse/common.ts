// Матни умумии модули анбор: номи модул, ҳолатҳои саҳифа, амалҳои умумӣ.

import type { WarehouseNamespace } from "./types";

export const common: WarehouseNamespace = {
  tg: {
    "warehouse.common.moduleTitle": "Анбор",
    "warehouse.common.moduleSubtitle": "Феҳристи мавод, захира ва ҳаракатҳо",

    // --- ҳолатҳои саҳифа ---
    "warehouse.common.loading": "Бор шуда истодааст…",
    "warehouse.common.loadingMore": "Боз бор шуда истодааст…",
    "warehouse.common.emptyTitle": "Ҳоло сабте нест",
    "warehouse.common.emptyHint": "Сабти аввалро созед, то рӯйхат пур шавад.",
    "warehouse.common.errorTitle": "Маълумот бор нашуд",
    "warehouse.common.errorHint": "Пайвастро тафтиш карда, аз нав кӯшиш кунед.",
    "warehouse.common.notFoundTitle": "Сабт ёфт нашуд",
    "warehouse.common.notFoundHint": "Шояд сабт ҳазф шудааст ё истинод нодуруст аст.",
    "warehouse.common.forbiddenTitle": "Дастрасӣ нест",
    "warehouse.common.forbiddenHint": "Барои ин бахш иҷозат надоред.",
    "warehouse.common.noResults": "Натиҷа ёфт нашуд",
    "warehouse.common.noResultsHint": "Филтрҳоро тағйир дода, аз нав ҷустуҷӯ кунед.",

    // --- амалҳои умумӣ ---
    "warehouse.common.create": "Сохтан",
    "warehouse.common.edit": "Таҳрир",
    "warehouse.common.save": "Нигоҳ доштан",
    "warehouse.common.saving": "Нигоҳ дошта мешавад…",
    "warehouse.common.cancel": "Бекор кардан",
    "warehouse.common.delete": "Ҳазф",
    "warehouse.common.confirm": "Тасдиқ",
    "warehouse.common.retry": "Аз нав кӯшиш",
    "warehouse.common.filters": "Филтрҳо",
    "warehouse.common.clearFilters": "Тоза кардани филтрҳо",
    "warehouse.common.search": "Ҷустуҷӯ",
    "warehouse.common.all": "Ҳама",
    "warehouse.common.none": "Ҳеҷ",
    "warehouse.common.reason": "Сабаб",
    "warehouse.common.reload": "Нав кардани саҳифа",
    "warehouse.common.quantity": "Миқдор",
    "warehouse.common.unit": "Воҳид",
    "warehouse.common.lines": "Сатрҳо",
    "warehouse.common.addLine": "Иловаи сатр",
    "warehouse.common.removeLine": "Ҳазфи сатр",
    "warehouse.common.ledgerHint":
      "Балансро танҳо ҳуҷҷати постшуда тағйир медиҳад — ислоҳи мустақим нест.",
  },

  ru: {
    "warehouse.common.moduleTitle": "Склад",
    "warehouse.common.moduleSubtitle": "Каталог материалов, запасы и движения",

    // --- состояния страницы ---
    "warehouse.common.loading": "Загрузка…",
    "warehouse.common.loadingMore": "Загружаем ещё…",
    "warehouse.common.emptyTitle": "Пока нет записей",
    "warehouse.common.emptyHint": "Создайте первую запись, чтобы список заполнился.",
    "warehouse.common.errorTitle": "Не удалось загрузить данные",
    "warehouse.common.errorHint": "Проверьте соединение и повторите попытку.",
    "warehouse.common.notFoundTitle": "Запись не найдена",
    "warehouse.common.notFoundHint": "Возможно, запись удалена или ссылка неверна.",
    "warehouse.common.forbiddenTitle": "Нет доступа",
    "warehouse.common.forbiddenHint": "У вас нет прав на этот раздел.",
    "warehouse.common.noResults": "Ничего не найдено",
    "warehouse.common.noResultsHint": "Измените фильтры и повторите поиск.",

    // --- общие действия ---
    "warehouse.common.create": "Создать",
    "warehouse.common.edit": "Изменить",
    "warehouse.common.save": "Сохранить",
    "warehouse.common.saving": "Сохранение…",
    "warehouse.common.cancel": "Отмена",
    "warehouse.common.delete": "Удалить",
    "warehouse.common.confirm": "Подтвердить",
    "warehouse.common.retry": "Повторить",
    "warehouse.common.filters": "Фильтры",
    "warehouse.common.clearFilters": "Сбросить фильтры",
    "warehouse.common.search": "Поиск",
    "warehouse.common.all": "Все",
    "warehouse.common.none": "Нет",
    "warehouse.common.reason": "Причина",
    "warehouse.common.reload": "Обновить страницу",
    "warehouse.common.quantity": "Количество",
    "warehouse.common.unit": "Единица",
    "warehouse.common.lines": "Строки",
    "warehouse.common.addLine": "Добавить строку",
    "warehouse.common.removeLine": "Удалить строку",
    "warehouse.common.ledgerHint":
      "Остаток меняет только проведённый документ — прямых правок нет.",
  },

  en: {
    "warehouse.common.moduleTitle": "Warehouse",
    "warehouse.common.moduleSubtitle": "Material catalog, stock and movements",

    // --- page states ---
    "warehouse.common.loading": "Loading…",
    "warehouse.common.loadingMore": "Loading more…",
    "warehouse.common.emptyTitle": "Nothing here yet",
    "warehouse.common.emptyHint": "Create the first record to fill the list.",
    "warehouse.common.errorTitle": "Failed to load data",
    "warehouse.common.errorHint": "Check the connection and try again.",
    "warehouse.common.notFoundTitle": "Record not found",
    "warehouse.common.notFoundHint": "The record may be deleted or the link is wrong.",
    "warehouse.common.forbiddenTitle": "No access",
    "warehouse.common.forbiddenHint": "You have no permission for this section.",
    "warehouse.common.noResults": "No results",
    "warehouse.common.noResultsHint": "Adjust the filters and search again.",

    // --- shared actions ---
    "warehouse.common.create": "Create",
    "warehouse.common.edit": "Edit",
    "warehouse.common.save": "Save",
    "warehouse.common.saving": "Saving…",
    "warehouse.common.cancel": "Cancel",
    "warehouse.common.delete": "Delete",
    "warehouse.common.confirm": "Confirm",
    "warehouse.common.retry": "Retry",
    "warehouse.common.filters": "Filters",
    "warehouse.common.clearFilters": "Clear filters",
    "warehouse.common.search": "Search",
    "warehouse.common.all": "All",
    "warehouse.common.none": "None",
    "warehouse.common.reason": "Reason",
    "warehouse.common.reload": "Reload the page",
    "warehouse.common.quantity": "Quantity",
    "warehouse.common.unit": "Unit",
    "warehouse.common.lines": "Lines",
    "warehouse.common.addLine": "Add line",
    "warehouse.common.removeLine": "Remove line",
    "warehouse.common.ledgerHint":
      "Only a posted document changes the balance — no direct edits.",
  },
};
