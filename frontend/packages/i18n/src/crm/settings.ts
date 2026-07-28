// Матнҳои домени "settings" (танзимоти CRM).
//
// Қоида: калидҳо ҲАМВОР ва бо префикси `crm.settings.`; ҳар се забон бояд
// АЙНАН ҳамон маҷмӯи калидҳоро дошта бошанд (`__tests__/parity.test.ts`).
// Матни худи луғатҳо дар `crm.dictionaries.*` аст — онро такрор накунед: ном,
// код, тавсиф, тартиб, «сатри системавӣ», «сатри глобалӣ», «коди такрорӣ» ва
// узвияти даста аллакай он ҷоянд ва саҳифаҳо маҳз онҳоро истифода мебаранд.
// Ин ҷо танҳо он чизе ҳаст, ки ба худи САҲИФАИ танзимот тааллуқ дорад.
//
// *** ЧАРО ҶАДВАЛИ СЕСТУНА ***
// Ҳамон сабаби `./imports`: дар се луғати ҷудо калиди фаромӯшшуда танҳо
// ҳангоми иҷрои тест маълум мешавад. Дар ин ҷадвал parity САХТОРӢ аст — сатри
// нав ҳатман ҳар се тарҷумаро дорад, вагарна TypeScript хато медиҳад.

import type { CrmNamespace } from "./types";

/** Як калид дар се забон: тоҷикӣ, русӣ, англисӣ. */
type Triple = readonly [tg: string, ru: string, en: string];

/** Ҷадвали сесутунаро ба се луғати ҳамвор ҷудо мекунад. */
function byLocale(entries: Readonly<Record<string, Triple>>): CrmNamespace {
  const tg: Record<string, string> = {};
  const ru: Record<string, string> = {};
  const en: Record<string, string> = {};
  for (const [key, [inTajik, inRussian, inEnglish]] of Object.entries(entries)) {
    tg[key] = inTajik;
    ru[key] = inRussian;
    en[key] = inEnglish;
  }
  return { tg, ru, en };
}

const ENTRIES: Readonly<Record<string, Triple>> = {
  // --- сарлавҳаҳои зербахшҳо ---
  "crm.settings.title": ["Танзимоти CRM", "Настройки CRM", "CRM settings"],
  "crm.settings.sources.title": ["Манбаъҳои lead", "Источники лидов", "Lead sources"],
  "crm.settings.sources.hint": [
    "Аз куҷо lead меояд: реклама, тавсия, зангҳои воридотӣ",
    "Откуда приходит лид: реклама, рекомендация, входящие звонки",
    "Where a lead comes from: ads, referrals, inbound calls",
  ],
  "crm.settings.stages.title": ["Марҳилаҳои қубур", "Стадии воронки", "Pipeline stages"],
  "crm.settings.stages.hint": [
    "Роҳи аҳд аз тамоси аввал то хотима",
    "Путь сделки от первого контакта до закрытия",
    "The path of a deal from first contact to close",
  ],
  "crm.settings.lostReasons.title": ["Сабабҳои бохт", "Причины проигрыша", "Lost reasons"],
  "crm.settings.lostReasons.hint": [
    "Чаро lead ё аҳд гум шуд — маҳз ин рӯйхат ҳисоботи бохтро месозад",
    "Почему лид или сделка потеряны — именно этот список формирует отчёт о проигрышах",
    "Why a lead or deal was lost — this list drives the loss report",
  ],
  "crm.settings.activityTypes.title": ["Навъҳои фаъолият", "Типы активностей", "Activity types"],
  "crm.settings.activityTypes.hint": [
    "Занг, вохӯрӣ, вазифа ва дигар амалҳои ҳамарӯза",
    "Звонок, встреча, задача и другие ежедневные действия",
    "Calls, meetings, tasks and other day-to-day actions",
  ],
  "crm.settings.teams.title": ["Дастаҳои фурӯш", "Команды продаж", "Sales teams"],
  "crm.settings.teams.hint": [
    "Кӣ бо кӣ кор мекунад ва кадом лоиҳаҳоро мебарад",
    "Кто с кем работает и какие проекты ведёт",
    "Who works with whom and which projects they run",
  ],

  // --- амалҳои саҳифа ---
  "crm.settings.newEntry": ["Сатри нав", "Новая строка", "New entry"],
  "crm.settings.createTitle": ["Сатри нави луғат", "Новая строка справочника", "New dictionary entry"],
  "crm.settings.editTitle": ["Таҳрири сатр", "Редактирование строки", "Edit the entry"],
  "crm.settings.newTeam": ["Дастаи нав", "Новая команда", "New team"],
  "crm.settings.createTeamTitle": ["Дастаи нави фурӯш", "Новая команда продаж", "New sales team"],
  "crm.settings.editTeamTitle": ["Таҳрири даста", "Редактирование команды", "Edit the team"],
  "crm.settings.saved": ["Нигоҳ дошта шуд", "Сохранено", "Saved"],

  // --- филтрҳо ---
  "crm.settings.showInactive": [
    "Сатрҳои ғайрифаъолро низ нишон додан",
    "Показывать и неактивные строки",
    "Show inactive entries too",
  ],
  "crm.settings.scope": ["Кӣ соҳиби сатр аст", "Кому принадлежит строка", "Who owns the entry"],
  "crm.settings.scope.all": ["Ҳама", "Все", "All"],
  "crm.settings.scope.global": ["Танҳо системавӣ", "Только системные", "System only"],
  "crm.settings.scope.company": ["Танҳо аз они ширкат", "Только компании", "Company only"],

  // --- маҳдудиятҳо ---
  "crm.settings.editableFields": [
    "Дар сатри системавӣ танҳо ном, тавсиф, ранг, нишона ва тартиб тағйир меёбанд",
    "У системной строки меняются только название, описание, цвет, иконка и порядок",
    "On a system entry only the name, description, colour, icon and order can change",
  ],
  "crm.settings.codeLocked": [
    "Код пас аз сохтан тағйир намеёбад",
    "Код после создания не меняется",
    "The code cannot be changed after creation",
  ],
  "crm.settings.cannotDeactivateSystem": [
    "Сатри системавӣ ғайрифаъол карда намешавад",
    "Системную строку нельзя деактивировать",
    "A system entry cannot be deactivated",
  ],
  "crm.settings.cannotManage": [
    "Барои таҳрири ин луғат иҷозати ҷудогона лозим аст",
    "Для редактирования этого справочника нужно отдельное разрешение",
    "Editing this dictionary needs a separate permission",
  ],

  // --- майдонҳо ва тавзеҳот ---
  "crm.settings.codeHint": [
    "Танҳо ҳарфҳои лотинӣ, рақам, дефис ва зерхат; то 40 аломат",
    "Только латиница, цифры, дефис и подчёркивание; до 40 символов",
    "Latin letters, digits, hyphen and underscore only; up to 40 characters",
  ],
  "crm.settings.nameHint": [
    "Ҳамин матнро ҳамкорон дар рӯйхатҳо мебинанд",
    "Именно этот текст коллеги видят в списках",
    "This is the text your colleagues see in lists",
  ],
  "crm.settings.descriptionHint": [
    "Тавзеҳи кӯтоҳ барои ҳамкорон — ихтиёрӣ",
    "Короткое пояснение для коллег — необязательно",
    "A short explanation for colleagues — optional",
  ],
  "crm.settings.sortOrderHint": [
    "Рақами хурдтар болотар меистад",
    "Меньшее число стоит выше",
    "A smaller number appears higher",
  ],
  "crm.settings.sourceType": ["Гурӯҳи таҳлилӣ", "Аналитическая группа", "Analytics group"],
  "crm.settings.sourceTypeHint": [
    "Ҳисоботи манбаъҳо маҳз аз рӯи ҳамин гурӯҳ ҷамъ мешавад",
    "Отчёт по источникам собирается именно по этой группе",
    "The source report is grouped by this value",
  ],
  "crm.settings.colorHint": [
    "Ранги нишонаи марҳила; холӣ — ранги пешфарз",
    "Цвет метки стадии; пусто — цвет по умолчанию",
    "The stage badge colour; empty means the default colour",
  ],
  "crm.settings.iconHint": [
    "Номи нишона; холӣ — бе нишона",
    "Имя иконки; пусто — без иконки",
    "Icon name; empty means no icon",
  ],
  "crm.settings.activeHint": [
    "Сатри ғайрифаъол дар формаҳои нав пешниҳод намешавад, вале дар сабтҳои кӯҳна мемонад",
    "Неактивная строка не предлагается в новых формах, но остаётся в старых записях",
    "An inactive entry is not offered in new forms but stays on existing records",
  ],

  // --- фаъол/ғайрифаъол ---
  "crm.settings.deactivateTitle": [
    "Сатрро ғайрифаъол мекунед?",
    "Деактивировать строку?",
    "Deactivate the entry?",
  ],
  "crm.settings.deactivateHint": [
    "Ҳазф вуҷуд надорад: сатр танҳо пинҳон мешавад ва ҳар вақт барқарор мегардад",
    "Удаления нет: строка лишь скрывается и в любой момент возвращается",
    "There is no delete: the entry is only hidden and can be brought back any time",
  ],
  "crm.settings.activateTitle": ["Сатрро фаъол мекунед?", "Активировать строку?", "Activate the entry?"],

  // --- дастаҳо ---
  "crm.settings.team.managerHint": [
    "Роҳбар бояд корбари ҳамин ширкат бошад",
    "Руководитель должен быть пользователем этой компании",
    "The manager must be a user of this company",
  ],
  "crm.settings.team.membersHint": [
    "Рӯйхати ID-ҳо бо вергул; фиристодани он рӯйхатро ПУРРА иваз мекунад",
    "Список ID через запятую; отправка полностью заменяет список",
    "A comma-separated list of IDs; sending it replaces the list entirely",
  ],
  "crm.settings.team.projectsHint": [
    "Лоиҳаҳое, ки ин даста мебарад — низ рӯйхати ID",
    "Проекты, которые ведёт команда — тоже список ID",
    "Projects this team runs — also a list of IDs",
  ],
  "crm.settings.team.memberCount": ["Аъзоён", "Участники", "Members"],
  "crm.settings.team.projectCount": ["Лоиҳаҳо", "Проекты", "Projects"],
  "crm.settings.team.invalidId": [
    "Ин ID шакли дурусти UUID надорад",
    "Этот ID не является корректным UUID",
    "This ID is not a valid UUID",
  ],
  "crm.settings.team.noManager": ["Бе роҳбар", "Без руководителя", "No manager"],
};

export const settings: CrmNamespace = byLocale(ENTRIES);
