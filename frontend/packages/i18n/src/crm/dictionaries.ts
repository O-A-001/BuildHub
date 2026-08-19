// Луғатҳои CRM: сарчашмаҳои lead, сабабҳои гумшавӣ, марҳилаҳои deal,
// навъҳои фаъолият ва дастаҳои фурӯш.
//
// Ду хусусияти муҳими модели backend (`apps/crm/models._DictionaryModel`), ки
// UI бояд онҳоро фарқ кунад:
//   * сатри ГЛОБАЛӢ (`company IS NULL`) — ҳамаи ширкатҳо онро мебинанд, вале
//     танҳо платформа тағйир медиҳад; барои ширкат он ТАНҲО ХОНДАНӢ аст;
//   * сатри СИСТЕМАВӢ (`DealStage.is_system`) — ба он мантиқи хидматӣ вобаста
//     аст ва `delete()` онро рад мекунад.
// Ин фарқият сабаби асосии калидҳои `global*`/`system*` дар ин файл аст.

import type { CrmNamespace } from "./types";

export const dictionaries: CrmNamespace = {
  tg: {
    // --- номи луғатҳо ---
    "crm.dictionaries.title": "Луғатҳои CRM",
    "crm.dictionaries.leadSources": "Сарчашмаҳои lead",
    "crm.dictionaries.lostReasons": "Сабабҳои гумшавӣ",
    "crm.dictionaries.dealStages": "Марҳилаҳои deal",
    "crm.dictionaries.activityTypes": "Навъҳои фаъолият",
    "crm.dictionaries.salesTeams": "Дастаҳои фурӯш",

    // --- майдонҳои умумӣ ---
    "crm.dictionaries.name": "Ном",
    "crm.dictionaries.code": "Код",
    "crm.dictionaries.description": "Тавсиф",
    "crm.dictionaries.sortOrder": "Тартиб",
    "crm.dictionaries.moveUp": "Ба боло",
    "crm.dictionaries.moveDown": "Ба поён",
    "crm.dictionaries.color": "Ранг",
    "crm.dictionaries.icon": "Нишона",

    // --- ҳолати сатр ---
    "crm.dictionaries.active": "Фаъол",
    "crm.dictionaries.inactive": "Ғайрифаъол",
    "crm.dictionaries.inactiveHint":
      "Сатри ғайрифаъол дар рӯйхати интихоб намебарояд, вале дар сатрҳои кӯҳна нигоҳ дошта мешавад.",
    "crm.dictionaries.activate": "Фаъол кардан",
    "crm.dictionaries.deactivate": "Ғайрифаъол кардан",

    // --- сатри системавӣ ва глобалӣ ---
    "crm.dictionaries.systemRow": "Сатри системавӣ",
    "crm.dictionaries.systemRowHint":
      "Ба сатри системавӣ мантиқи CRM вобаста аст — онро ҳазф кардан мумкин нест.",
    "crm.dictionaries.globalRow": "Сатри глобалӣ",
    "crm.dictionaries.globalRowHint":
      "Сатри глобалиро платформа идора мекунад — барои ширкат он танҳо хондан аст.",
    "crm.dictionaries.companyRow": "Сатри ширкат",
    "crm.dictionaries.readOnly": "Танҳо хондан",
    "crm.dictionaries.readOnlyHint": "Ин сатр аз ин ҷо тағйир дода намешавад.",

    // --- амалҳо ва хатоҳо ---
    "crm.dictionaries.create": "Сатри нав",
    "crm.dictionaries.edit": "Таҳрири сатр",
    "crm.dictionaries.duplicateCode": "Код такрорӣ аст",
    "crm.dictionaries.duplicateCodeHint": "Дар ҳудуди ширкат ҳар код бояд ягона бошад.",
    "crm.dictionaries.codeImmutable": "Пас аз сохтан код тағйир дода намешавад.",
    "crm.dictionaries.cannotDeleteSystem": "Сатри системавӣ ҳазф карда намешавад.",
    "crm.dictionaries.cannotDeleteInUse":
      "Сатр дар сабтҳои мавҷуда истифода мешавад — ба ҷои ҳазф онро ғайрифаъол кунед.",
    "crm.dictionaries.empty": "Луғат холӣ аст",
    "crm.dictionaries.emptyHint": "Сатри аввалро созед — он дарҳол дар формаҳо пайдо мешавад.",
    "crm.dictionaries.emptyFiltered": "Бо ин филтрҳо сатр ёфт нашуд",
    "crm.dictionaries.emptyFilteredHint":
      "Ҷустуҷӯ ё филтрҳоро тағйир диҳед — сатрҳо дар ҷояшон ҳастанд.",

    // --- марҳилаи deal ---
    "crm.dictionaries.stage.isClosed": "Марҳилаи хотимавӣ",
    "crm.dictionaries.stage.isClosedHint": "Пас аз марҳилаи хотимавӣ deal дигар ҳаракат намекунад.",

    // --- дастаи фурӯш ---
    "crm.dictionaries.team.manager": "Роҳбари даста",
    "crm.dictionaries.team.members": "Аъзоён",
    "crm.dictionaries.team.projects": "Лоиҳаҳо",
    "crm.dictionaries.team.addMember": "Илова кардани аъзо",
    "crm.dictionaries.team.removeMember": "Хориҷ кардани аъзо",
    "crm.dictionaries.team.noMembers": "Дар даста аъзо нест",
  },

  ru: {
    // --- названия справочников ---
    "crm.dictionaries.title": "Справочники CRM",
    "crm.dictionaries.leadSources": "Источники лидов",
    "crm.dictionaries.lostReasons": "Причины проигрыша",
    "crm.dictionaries.dealStages": "Стадии сделок",
    "crm.dictionaries.activityTypes": "Типы активностей",
    "crm.dictionaries.salesTeams": "Команды продаж",

    // --- общие поля ---
    "crm.dictionaries.name": "Название",
    "crm.dictionaries.code": "Код",
    "crm.dictionaries.description": "Описание",
    "crm.dictionaries.sortOrder": "Порядок",
    "crm.dictionaries.moveUp": "Выше",
    "crm.dictionaries.moveDown": "Ниже",
    "crm.dictionaries.color": "Цвет",
    "crm.dictionaries.icon": "Значок",

    // --- состояние записи ---
    "crm.dictionaries.active": "Активна",
    "crm.dictionaries.inactive": "Неактивна",
    "crm.dictionaries.inactiveHint":
      "Неактивная запись не появляется в списках выбора, но сохраняется в старых записях.",
    "crm.dictionaries.activate": "Активировать",
    "crm.dictionaries.deactivate": "Деактивировать",

    // --- системная и глобальная запись ---
    "crm.dictionaries.systemRow": "Системная запись",
    "crm.dictionaries.systemRowHint":
      "От системной записи зависит логика CRM — удалить её нельзя.",
    "crm.dictionaries.globalRow": "Глобальная запись",
    "crm.dictionaries.globalRowHint":
      "Глобальной записью управляет платформа — для компании она доступна только для чтения.",
    "crm.dictionaries.companyRow": "Запись компании",
    "crm.dictionaries.readOnly": "Только чтение",
    "crm.dictionaries.readOnlyHint": "Эту запись нельзя изменить отсюда.",

    // --- действия и ошибки ---
    "crm.dictionaries.create": "Новая запись",
    "crm.dictionaries.edit": "Изменить запись",
    "crm.dictionaries.duplicateCode": "Код уже используется",
    "crm.dictionaries.duplicateCodeHint": "В пределах компании каждый код должен быть уникальным.",
    "crm.dictionaries.codeImmutable": "После создания код изменить нельзя.",
    "crm.dictionaries.cannotDeleteSystem": "Системную запись удалить нельзя.",
    "crm.dictionaries.cannotDeleteInUse":
      "Запись используется в существующих данных — вместо удаления деактивируйте её.",
    "crm.dictionaries.empty": "Справочник пуст",
    "crm.dictionaries.emptyHint": "Создайте первую запись — она сразу появится в формах.",
    "crm.dictionaries.emptyFiltered": "По этим фильтрам записей нет",
    "crm.dictionaries.emptyFilteredHint":
      "Измените поиск или фильтры — записи никуда не пропали.",

    // --- стадия сделки ---
    "crm.dictionaries.stage.isClosed": "Финальная стадия",
    "crm.dictionaries.stage.isClosedHint": "После финальной стадии сделка больше не двигается.",

    // --- команда продаж ---
    "crm.dictionaries.team.manager": "Руководитель команды",
    "crm.dictionaries.team.members": "Участники",
    "crm.dictionaries.team.projects": "Проекты",
    "crm.dictionaries.team.addMember": "Добавить участника",
    "crm.dictionaries.team.removeMember": "Убрать участника",
    "crm.dictionaries.team.noMembers": "В команде нет участников",
  },

  en: {
    // --- dictionary names ---
    "crm.dictionaries.title": "CRM dictionaries",
    "crm.dictionaries.leadSources": "Lead sources",
    "crm.dictionaries.lostReasons": "Lost reasons",
    "crm.dictionaries.dealStages": "Deal stages",
    "crm.dictionaries.activityTypes": "Activity types",
    "crm.dictionaries.salesTeams": "Sales teams",

    // --- common fields ---
    "crm.dictionaries.name": "Name",
    "crm.dictionaries.code": "Code",
    "crm.dictionaries.description": "Description",
    "crm.dictionaries.sortOrder": "Order",
    "crm.dictionaries.moveUp": "Move up",
    "crm.dictionaries.moveDown": "Move down",
    "crm.dictionaries.color": "Colour",
    "crm.dictionaries.icon": "Icon",

    // --- row state ---
    "crm.dictionaries.active": "Active",
    "crm.dictionaries.inactive": "Inactive",
    "crm.dictionaries.inactiveHint":
      "An inactive row disappears from pickers but stays on the records that already use it.",
    "crm.dictionaries.activate": "Activate",
    "crm.dictionaries.deactivate": "Deactivate",

    // --- system and global rows ---
    "crm.dictionaries.systemRow": "System row",
    "crm.dictionaries.systemRowHint": "CRM logic depends on a system row — it cannot be deleted.",
    "crm.dictionaries.globalRow": "Global row",
    "crm.dictionaries.globalRowHint":
      "A global row is managed by the platform — for your company it is read-only.",
    "crm.dictionaries.companyRow": "Company row",
    "crm.dictionaries.readOnly": "Read-only",
    "crm.dictionaries.readOnlyHint": "This row cannot be changed from here.",

    // --- actions and errors ---
    "crm.dictionaries.create": "New row",
    "crm.dictionaries.edit": "Edit the row",
    "crm.dictionaries.duplicateCode": "The code is already used",
    "crm.dictionaries.duplicateCodeHint": "Each code must be unique within the company.",
    "crm.dictionaries.codeImmutable": "The code cannot be changed after creation.",
    "crm.dictionaries.cannotDeleteSystem": "A system row cannot be deleted.",
    "crm.dictionaries.cannotDeleteInUse":
      "The row is used by existing records — deactivate it instead of deleting.",
    "crm.dictionaries.empty": "The dictionary is empty",
    "crm.dictionaries.emptyHint": "Create the first row — it shows up in the forms immediately.",
    "crm.dictionaries.emptyFiltered": "No rows match these filters",
    "crm.dictionaries.emptyFilteredHint":
      "Change the search or the filters — your rows are still there.",

    // --- deal stage ---
    "crm.dictionaries.stage.isClosed": "Closing stage",
    "crm.dictionaries.stage.isClosedHint": "After a closing stage the deal no longer moves.",

    // --- sales team ---
    "crm.dictionaries.team.manager": "Team manager",
    "crm.dictionaries.team.members": "Members",
    "crm.dictionaries.team.projects": "Projects",
    "crm.dictionaries.team.addMember": "Add a member",
    "crm.dictionaries.team.removeMember": "Remove the member",
    "crm.dictionaries.team.noMembers": "The team has no members",
  },
};
