// Бахши 5.1 — сохтори корҳо (WBS), ҷойгиршавӣ ва шаблонҳо.
//
// Номи майдонҳо аз `backend/apps/construction/serializers_wbs.py` гирифта
// шудааст (`WbsNodeSerializer`, `ConstructionLocationSerializer`,
// `WbsTemplateSerializer`, `WbsTemplateApply*`). Калид ҳамон номи майдони
// backend-ро бо camelCase такрор мекунад, то ҳангоми ҷустуҷӯи «ин сутун аз
// куҷо меояд» ҷавоб ошкор бошад.
//
// Рамзҳои enum ин ҷо НЕСТанд — онҳо дар `status.ts` ҳастанд
// (`construction.nodeType.*`, `construction.wbsStatus.*`,
// `construction.locationKind.*`, `construction.zone.*`,
// `construction.templateScope.*`).

import type { ConstructionNamespace } from "./types";

export const wbs: ConstructionNamespace = {
  tg: {
    // --- сарлавҳаҳо ---
    "construction.wbs.title": "Сохтори корҳо (WBS)",
    "construction.wbs.subtitle": "Дарахти иерархии корҳои лоиҳа",
    "construction.wbs.treeTitle": "Дарахти корҳо",
    "construction.wbs.createTitle": "Гиреҳи нав",
    "construction.wbs.editTitle": "Таҳрири гиреҳ",
    "construction.wbs.moveTitle": "Кӯчонидани гиреҳ",
    "construction.wbs.reorderTitle": "Тағйири тартиби фарзандон",
    "construction.wbs.statusTitle": "Тағйири ҳолати гиреҳ",
    "construction.wbs.archiveTitle": "Бойгонии гиреҳ",

    // --- майдонҳои гиреҳ ---
    "construction.wbs.field.parent": "Гиреҳи волид",
    "construction.wbs.field.stage": "Марҳилаи лоиҳа",
    "construction.wbs.field.nodeType": "Навъи гиреҳ",
    "construction.wbs.field.code": "Код",
    "construction.wbs.field.name": "Ном",
    "construction.wbs.field.description": "Тавсиф",
    "construction.wbs.field.sortOrder": "Тартиб",
    "construction.wbs.field.status": "Ҳолат",
    "construction.wbs.field.weight": "Вазн",
    "construction.wbs.field.depth": "Умқ",
    "construction.wbs.field.path": "Роҳ дар дарахт",
    "construction.wbs.field.responsibleUser": "Корбари масъул",
    "construction.wbs.field.childCount": "Шумораи фарзандон",
    "construction.wbs.field.newParent": "Волиди нав",

    // --- маслиҳат ---
    "construction.wbs.hint.code": "Код дар доираи лоиҳа беназир аст (масалан 1.2.3).",
    "construction.wbs.hint.weight":
      "Вазн танҳо ҳангоми усули «вазни танзимшуда» ба ҳисоби пешрафт таъсир мерасонад.",
    "construction.wbs.hint.rootParent": "Волидро холӣ гузоред, то гиреҳ ба решаи лоиҳа равад.",
    "construction.wbs.hint.reorder": "Дар рӯйхат ҲАМАИ фарзандони волиди ҷорӣ бояд бошанд.",

    // --- амалҳо ---
    "construction.wbs.action.addChild": "Илова кардани фарзанд",
    "construction.wbs.action.move": "Кӯчонидан",
    "construction.wbs.action.reorder": "Тағйири тартиб",
    "construction.wbs.action.changeStatus": "Тағйири ҳолат",
    "construction.wbs.action.expandAll": "Ҳамаро кушодан",
    "construction.wbs.action.collapseAll": "Ҳамаро пӯшидан",
    // Алтернативаи КЛАВИАТУРӢ ба drag-and-drop (§28): ҳамон амал, ҳамон
    // дархости `wbs/reorder/`.
    "construction.wbs.action.moveUp": "Як зина боло",
    "construction.wbs.action.moveDown": "Як зина поён",

    // --- намуди намоиш (§28: дарахт ВА ҷадвал) ---
    "construction.wbs.view.label": "Намуди намоиш",
    "construction.wbs.view.tree": "Дарахт",
    "construction.wbs.view.table": "Ҷадвал",
    "construction.wbs.rootLevel": "Решаи лоиҳа",
    "construction.wbs.childCountLabel": "Фарзандон",
    "construction.wbs.hint.keyboardReorder":
      "Тартибро бо тугмаҳои «боло»/«поён» тағйир диҳед — муш ҳатмӣ нест.",
    "construction.wbs.hint.dragDisabled":
      "Кашола кардан танҳо дар дохили ҳамон волид кор мекунад.",

    // --- ҳолати холӣ ---
    "construction.wbs.emptyTitle": "Дарахти корҳо ҳанӯз холист",
    "construction.wbs.emptyHint":
      "Гиреҳи аввалро созед ё шаблони омодаро татбиқ кунед.",

    // --- ҷойгиршавӣ ---
    "construction.wbs.location.title": "Ҷойгиршавиҳо",
    "construction.wbs.location.subtitle": "Ба кор кадом қисми объект вобаста аст",
    "construction.wbs.location.createTitle": "Ҷойгиршавии нав",
    "construction.wbs.location.editTitle": "Таҳрири ҷойгиршавӣ",
    "construction.wbs.location.field.kind": "Навъи ҷойгиршавӣ",
    "construction.wbs.location.field.building": "Бино",
    "construction.wbs.location.field.block": "Блок",
    "construction.wbs.location.field.entrance": "Даромадгоҳ",
    "construction.wbs.location.field.floor": "Ошёна",
    "construction.wbs.location.field.unit": "Объект",
    "construction.wbs.location.field.zone": "Минтақа",
    "construction.wbs.location.field.label": "Нишона",
    "construction.wbs.location.emptyTitle": "Ҷойгиршавӣ сабт нашудааст",
    "construction.wbs.location.emptyHint":
      "Ҷойгиршавиҳо ба вазифа, санҷиш ва нуқс сохтори объектро мебанданд.",

    // --- шаблонҳо ---
    "construction.wbs.template.title": "Шаблонҳои WBS",
    "construction.wbs.template.subtitle": "Дарахти омода барои лоиҳаи нав",
    "construction.wbs.template.field.code": "Коди шаблон",
    "construction.wbs.template.field.name": "Номи шаблон",
    "construction.wbs.template.field.scope": "Доираи истифода",
    "construction.wbs.template.field.version": "Версия",
    "construction.wbs.template.field.nodeCount": "Шумораи гиреҳҳо",
    "construction.wbs.template.field.isSystem": "Шаблони системавӣ",
    "construction.wbs.template.field.isActive": "Фаъол",
    "construction.wbs.template.field.defaultDuration": "Давомнокии пешфарз (рӯз)",
    "construction.wbs.template.applyTitle": "Татбиқи шаблон",
    "construction.wbs.template.applyAction": "Татбиқ кардан",
    "construction.wbs.template.field.dryRun": "Танҳо санҷиш (бе сабт)",
    "construction.wbs.template.field.targetParent": "Ба кадом гиреҳ илова шавад",
    "construction.wbs.template.dryRunNotice":
      "Ин пешнамоиш аст — ҳеҷ гиреҳ сохта нашуд.",
    "construction.wbs.template.alreadyApplied":
      "Ин шаблон бо ҳамин калид аллакай татбиқ шудааст; гиреҳҳо такрор нашуданд.",
    "construction.wbs.template.createdCount": "Гиреҳҳои сохташуда",
    "construction.wbs.template.renamedCodes": "Кодҳои ивазшуда",
    "construction.wbs.template.renamedHint":
      "Кодҳои такрорӣ ба таври худкор иваз шуданд, то дар лоиҳа беназир монанд.",
    "construction.wbs.template.emptyTitle": "Шаблон нест",
    "construction.wbs.template.emptyHint": "Шаблони худро созед ё системавиро истифода баред.",
  },

  ru: {
    // --- заголовки ---
    "construction.wbs.title": "Структура работ (WBS)",
    "construction.wbs.subtitle": "Иерархическое дерево работ проекта",
    "construction.wbs.treeTitle": "Дерево работ",
    "construction.wbs.createTitle": "Новый узел",
    "construction.wbs.editTitle": "Редактирование узла",
    "construction.wbs.moveTitle": "Перенос узла",
    "construction.wbs.reorderTitle": "Изменение порядка потомков",
    "construction.wbs.statusTitle": "Изменение статуса узла",
    "construction.wbs.archiveTitle": "Архивация узла",

    // --- поля узла ---
    "construction.wbs.field.parent": "Родительский узел",
    "construction.wbs.field.stage": "Этап проекта",
    "construction.wbs.field.nodeType": "Тип узла",
    "construction.wbs.field.code": "Код",
    "construction.wbs.field.name": "Название",
    "construction.wbs.field.description": "Описание",
    "construction.wbs.field.sortOrder": "Порядок",
    "construction.wbs.field.status": "Статус",
    "construction.wbs.field.weight": "Вес",
    "construction.wbs.field.depth": "Глубина",
    "construction.wbs.field.path": "Путь в дереве",
    "construction.wbs.field.responsibleUser": "Ответственный пользователь",
    "construction.wbs.field.childCount": "Количество потомков",
    "construction.wbs.field.newParent": "Новый родитель",

    // --- подсказки ---
    "construction.wbs.hint.code": "Код уникален в пределах проекта (например 1.2.3).",
    "construction.wbs.hint.weight":
      "Вес влияет на расчёт прогресса только при методе «заданный вес».",
    "construction.wbs.hint.rootParent":
      "Оставьте родителя пустым, чтобы узел встал в корень проекта.",
    "construction.wbs.hint.reorder": "В списке должны быть ВСЕ потомки текущего родителя.",

    // --- действия ---
    "construction.wbs.action.addChild": "Добавить потомка",
    "construction.wbs.action.move": "Перенести",
    "construction.wbs.action.reorder": "Изменить порядок",
    "construction.wbs.action.changeStatus": "Изменить статус",
    "construction.wbs.action.expandAll": "Развернуть всё",
    "construction.wbs.action.collapseAll": "Свернуть всё",
    "construction.wbs.action.moveUp": "На шаг выше",
    "construction.wbs.action.moveDown": "На шаг ниже",

    // --- вид отображения ---
    "construction.wbs.view.label": "Вид отображения",
    "construction.wbs.view.tree": "Дерево",
    "construction.wbs.view.table": "Таблица",
    "construction.wbs.rootLevel": "Корень проекта",
    "construction.wbs.childCountLabel": "Потомки",
    "construction.wbs.hint.keyboardReorder":
      "Порядок меняется клавишами «вверх»/«вниз» — мышь не обязательна.",
    "construction.wbs.hint.dragDisabled":
      "Перетаскивание работает только внутри одного родителя.",

    // --- пустое состояние ---
    "construction.wbs.emptyTitle": "Дерево работ пока пустое",
    "construction.wbs.emptyHint": "Создайте первый узел или примените готовый шаблон.",

    // --- локации ---
    "construction.wbs.location.title": "Локации",
    "construction.wbs.location.subtitle": "К какой части объекта относится работа",
    "construction.wbs.location.createTitle": "Новая локация",
    "construction.wbs.location.editTitle": "Редактирование локации",
    "construction.wbs.location.field.kind": "Тип локации",
    "construction.wbs.location.field.building": "Здание",
    "construction.wbs.location.field.block": "Блок",
    "construction.wbs.location.field.entrance": "Подъезд",
    "construction.wbs.location.field.floor": "Этаж",
    "construction.wbs.location.field.unit": "Помещение",
    "construction.wbs.location.field.zone": "Зона",
    "construction.wbs.location.field.label": "Метка",
    "construction.wbs.location.emptyTitle": "Локации не заведены",
    "construction.wbs.location.emptyHint":
      "Локации привязывают задачи, проверки и дефекты к структуре объекта.",

    // --- шаблоны ---
    "construction.wbs.template.title": "Шаблоны WBS",
    "construction.wbs.template.subtitle": "Готовое дерево для нового проекта",
    "construction.wbs.template.field.code": "Код шаблона",
    "construction.wbs.template.field.name": "Название шаблона",
    "construction.wbs.template.field.scope": "Область применения",
    "construction.wbs.template.field.version": "Версия",
    "construction.wbs.template.field.nodeCount": "Количество узлов",
    "construction.wbs.template.field.isSystem": "Системный шаблон",
    "construction.wbs.template.field.isActive": "Активен",
    "construction.wbs.template.field.defaultDuration": "Длительность по умолчанию (дней)",
    "construction.wbs.template.applyTitle": "Применение шаблона",
    "construction.wbs.template.applyAction": "Применить",
    "construction.wbs.template.field.dryRun": "Только проверка (без записи)",
    "construction.wbs.template.field.targetParent": "К какому узлу добавить",
    "construction.wbs.template.dryRunNotice": "Это предпросмотр — ни один узел не создан.",
    "construction.wbs.template.alreadyApplied":
      "Шаблон с этим ключом уже применялся; узлы не продублированы.",
    "construction.wbs.template.createdCount": "Создано узлов",
    "construction.wbs.template.renamedCodes": "Изменённые коды",
    "construction.wbs.template.renamedHint":
      "Повторяющиеся коды изменены автоматически, чтобы остаться уникальными в проекте.",
    "construction.wbs.template.emptyTitle": "Шаблонов нет",
    "construction.wbs.template.emptyHint":
      "Создайте свой шаблон или воспользуйтесь системным.",
  },

  en: {
    // --- headings ---
    "construction.wbs.title": "Work breakdown structure (WBS)",
    "construction.wbs.subtitle": "The hierarchical tree of project work",
    "construction.wbs.treeTitle": "Work tree",
    "construction.wbs.createTitle": "New node",
    "construction.wbs.editTitle": "Edit node",
    "construction.wbs.moveTitle": "Move node",
    "construction.wbs.reorderTitle": "Reorder children",
    "construction.wbs.statusTitle": "Change node status",
    "construction.wbs.archiveTitle": "Archive node",

    // --- node fields ---
    "construction.wbs.field.parent": "Parent node",
    "construction.wbs.field.stage": "Project stage",
    "construction.wbs.field.nodeType": "Node type",
    "construction.wbs.field.code": "Code",
    "construction.wbs.field.name": "Name",
    "construction.wbs.field.description": "Description",
    "construction.wbs.field.sortOrder": "Order",
    "construction.wbs.field.status": "Status",
    "construction.wbs.field.weight": "Weight",
    "construction.wbs.field.depth": "Depth",
    "construction.wbs.field.path": "Tree path",
    "construction.wbs.field.responsibleUser": "Responsible user",
    "construction.wbs.field.childCount": "Children",
    "construction.wbs.field.newParent": "New parent",

    // --- hints ---
    "construction.wbs.hint.code": "The code is unique within the project (for example 1.2.3).",
    "construction.wbs.hint.weight":
      "Weight affects the progress calculation only with the configured weight method.",
    "construction.wbs.hint.rootParent": "Leave the parent empty to place the node at the project root.",
    "construction.wbs.hint.reorder": "The list must contain ALL children of the current parent.",

    // --- actions ---
    "construction.wbs.action.addChild": "Add child",
    "construction.wbs.action.move": "Move",
    "construction.wbs.action.reorder": "Reorder",
    "construction.wbs.action.changeStatus": "Change status",
    "construction.wbs.action.expandAll": "Expand all",
    "construction.wbs.action.collapseAll": "Collapse all",
    "construction.wbs.action.moveUp": "Move up one step",
    "construction.wbs.action.moveDown": "Move down one step",

    // --- display mode ---
    "construction.wbs.view.label": "Display mode",
    "construction.wbs.view.tree": "Tree",
    "construction.wbs.view.table": "Table",
    "construction.wbs.rootLevel": "Project root",
    "construction.wbs.childCountLabel": "Children",
    "construction.wbs.hint.keyboardReorder":
      "Reorder with the up and down buttons — a mouse is not required.",
    "construction.wbs.hint.dragDisabled": "Dragging only works inside the same parent.",

    // --- empty state ---
    "construction.wbs.emptyTitle": "The work tree is still empty",
    "construction.wbs.emptyHint": "Create the first node or apply a ready-made template.",

    // --- locations ---
    "construction.wbs.location.title": "Locations",
    "construction.wbs.location.subtitle": "Which part of the site the work belongs to",
    "construction.wbs.location.createTitle": "New location",
    "construction.wbs.location.editTitle": "Edit location",
    "construction.wbs.location.field.kind": "Location kind",
    "construction.wbs.location.field.building": "Building",
    "construction.wbs.location.field.block": "Block",
    "construction.wbs.location.field.entrance": "Entrance",
    "construction.wbs.location.field.floor": "Floor",
    "construction.wbs.location.field.unit": "Unit",
    "construction.wbs.location.field.zone": "Zone",
    "construction.wbs.location.field.label": "Label",
    "construction.wbs.location.emptyTitle": "No locations yet",
    "construction.wbs.location.emptyHint":
      "Locations tie tasks, inspections and defects to the structure of the site.",

    // --- templates ---
    "construction.wbs.template.title": "WBS templates",
    "construction.wbs.template.subtitle": "A ready-made tree for a new project",
    "construction.wbs.template.field.code": "Template code",
    "construction.wbs.template.field.name": "Template name",
    "construction.wbs.template.field.scope": "Scope",
    "construction.wbs.template.field.version": "Version",
    "construction.wbs.template.field.nodeCount": "Nodes",
    "construction.wbs.template.field.isSystem": "System template",
    "construction.wbs.template.field.isActive": "Active",
    "construction.wbs.template.field.defaultDuration": "Default duration (days)",
    "construction.wbs.template.applyTitle": "Apply template",
    "construction.wbs.template.applyAction": "Apply",
    "construction.wbs.template.field.dryRun": "Dry run (nothing is written)",
    "construction.wbs.template.field.targetParent": "Attach under node",
    "construction.wbs.template.dryRunNotice": "This is a preview — no node was created.",
    "construction.wbs.template.alreadyApplied":
      "This template was already applied with the same key; nodes were not duplicated.",
    "construction.wbs.template.createdCount": "Nodes created",
    "construction.wbs.template.renamedCodes": "Renamed codes",
    "construction.wbs.template.renamedHint":
      "Duplicate codes were renamed automatically so they stay unique inside the project.",
    "construction.wbs.template.emptyTitle": "No templates",
    "construction.wbs.template.emptyHint": "Create your own template or use a system one.",
  },
};
