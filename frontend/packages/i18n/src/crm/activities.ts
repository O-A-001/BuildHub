// Матнҳои домени "activities": ФАЪОЛИЯТ, ЁДДОШТ ва ТАҚВИМ.
//
// Ҳамаи калидҳо префикси `crm.activities.` доранд — талаботи
// `__tests__/parity.test.ts` («ҳар калид бо номи namespace-и худ»). Тақвим
// namespace-и ҷудогона НАДОРАД, бинобар ин калидҳои он зери
// `crm.activities.calendar.*` мемонанд: тақвим ҳамон маълумоти фаъолиятҳоро бо
// намуди дигар нишон медиҳад ва дар реестри навигатсия низ иҷозати
// `crm_activity.view`-ро талаб мекунад.
//
// *** ЧАРО ҶАДВАЛИ СЕСУТУНА, НА СЕ ОБЪЕКТИ АЛОҲИДА ***
// Тест талаб мекунад, ки `tg`, `ru` ва `en` АЙНАН ҳамон маҷмӯи калидҳоро дошта
// бошанд. Дар се объекти дастнавис як калиди фаромӯшшуда танҳо ҳангоми иҷрои
// тест маълум мешавад ва ҷустуҷӯи он дар садҳо сатр вақт мебарад. Ин ҷо ҳар
// калид ЯК БОР навишта мешавад ва се тарҷумаи он дар паҳлӯи ҳам меистанд —
// parity аз рӯи СОХТОР кафолат дода мешавад, на аз рӯи диққати муаллиф.
//
// Навъҳои фаъолият (`call`, `meeting`, ...) аз луғати `/crm/activity-types/`
// меоянд, ҳолатҳо аз `/crm/meta/enums/` — на аз ин файл. Ҳеҷ enum ин ҷо нест.
//
// Матнҳо БЕ placeholder навишта шудаанд: пакет функсияи интерполятсия надорад
// ва сатри `{count}`-и ҳалнашуда ба корбар мерасид. Ҷои рақам дар компонент бо
// ҷудо кардани матн ва қимат сохта мешавад.

import type { CrmNamespace } from "./types";

/** Як калид дар се забон: тоҷикӣ, русӣ, англисӣ. */
type CrmText = readonly [tg: string, ru: string, en: string];

/** Ҷадвалро ба се луғати ҳамвор мебарорад (parity аз рӯи сохтор). */
function fromTable(table: Readonly<Record<string, CrmText>>): CrmNamespace {
  const tg: Record<string, string> = {};
  const ru: Record<string, string> = {};
  const en: Record<string, string> = {};
  for (const [key, value] of Object.entries(table)) {
    const [inTajik, inRussian, inEnglish] = value;
    tg[key] = inTajik;
    ru[key] = inRussian;
    en[key] = inEnglish;
  }
  return { tg, ru, en };
}

export const activities: CrmNamespace = fromTable({
  // --- сарлавҳаҳо ------------------------------------------------------------
  "crm.activities.title": ["Фаъолиятҳо", "Активности", "Activities"],
  "crm.activities.subtitle": [
    "Вазифаҳо, зангҳо ва вохӯриҳои даста",
    "Задачи, звонки и встречи команды",
    "Team tasks, calls and meetings",
  ],
  "crm.activities.detailTitle": ["Фаъолият", "Активность", "Activity"],
  "crm.activities.createTitle": ["Фаъолияти нав", "Новая активность", "New activity"],
  "crm.activities.createSubtitle": [
    "Фаъолияти нав ҳамеша дар ҳолати «ба нақша гирифташуда» сохта мешавад",
    "Новая активность всегда создаётся в статусе «запланировано»",
    "A new activity is always created in the planned status",
  ],
  "crm.activities.editTitle": ["Таҳрири фаъолият", "Редактирование активности", "Edit activity"],
  "crm.activities.untitled": ["Бе мавзӯъ", "Без темы", "Untitled"],
  "crm.activities.listCaption": [
    "Рӯйхати фаъолиятҳо",
    "Список активностей",
    "List of activities",
  ],

  // --- намудҳои рӯйхат -------------------------------------------------------
  "crm.activities.view.label": ["Намуди рӯйхат", "Режим списка", "List view"],
  "crm.activities.view.all": ["Ҳама", "Все", "All"],
  "crm.activities.view.mine": ["Вазифаҳои ман", "Мои задачи", "My tasks"],
  "crm.activities.view.today": ["Имрӯз", "Сегодня", "Today"],
  "crm.activities.view.upcoming": ["Пешистода", "Предстоящие", "Upcoming"],
  "crm.activities.view.overdue": ["Мӯҳлат гузашт", "Просроченные", "Overdue"],
  "crm.activities.view.completed": ["Анҷомёфта", "Завершённые", "Completed"],
  "crm.activities.view.cancelled": ["Бекоршуда", "Отменённые", "Cancelled"],

  // --- майдонҳо --------------------------------------------------------------
  "crm.activities.field.subject": ["Мавзӯъ", "Тема", "Subject"],
  "crm.activities.field.description": ["Тавсиф", "Описание", "Description"],
  "crm.activities.field.type": ["Навъ", "Тип", "Type"],
  "crm.activities.field.status": ["Ҳолат", "Статус", "Status"],
  "crm.activities.field.priority": ["Афзалият", "Приоритет", "Priority"],
  "crm.activities.field.assignedTo": ["Иҷрокунанда", "Исполнитель", "Assignee"],
  "crm.activities.field.contact": ["Тамос", "Контакт", "Contact"],
  "crm.activities.field.lead": ["Lead", "Лид", "Lead"],
  "crm.activities.field.opportunity": ["Deal", "Сделка", "Deal"],
  "crm.activities.field.reservation": ["Банди объект", "Бронь объекта", "Unit reservation"],
  "crm.activities.field.scheduledStart": ["Оғоз", "Начало", "Start"],
  "crm.activities.field.scheduledEnd": ["Анҷом", "Окончание", "End"],
  "crm.activities.field.location": ["Ҷой", "Место", "Location"],
  "crm.activities.field.meetingLink": ["Истиноди вохӯрӣ", "Ссылка на встречу", "Meeting link"],
  "crm.activities.field.externalReference": [
    "Рамзи берунӣ",
    "Внешний идентификатор",
    "External reference",
  ],
  "crm.activities.field.outcome": ["Натиҷа", "Результат", "Outcome"],
  "crm.activities.field.nextAction": ["Амали навбатӣ", "Следующее действие", "Next action"],
  "crm.activities.field.nextActionAt": [
    "Санаи амали навбатӣ",
    "Дата следующего действия",
    "Next action date",
  ],
  "crm.activities.field.isPrivate": ["Шахсӣ", "Личная", "Private"],
  "crm.activities.field.createdBy": ["Сохт", "Создал", "Created by"],
  "crm.activities.field.createdAt": ["Санаи сохт", "Дата создания", "Created"],
  "crm.activities.field.updatedAt": ["Санаи навсозӣ", "Дата обновления", "Updated"],
  "crm.activities.field.completedAt": ["Санаи анҷом", "Дата завершения", "Completed at"],
  "crm.activities.field.cancelledAt": ["Санаи бекоркунӣ", "Дата отмены", "Cancelled at"],
  "crm.activities.field.reminderSentAt": [
    "Огоҳинома фиристода шуд",
    "Напоминание отправлено",
    "Reminder sent",
  ],
  "crm.activities.field.schedule": ["Вақт", "Время", "Schedule"],
  "crm.activities.field.reason": ["Сабаб", "Причина", "Reason"],
  "crm.activities.field.links": ["Пайвандҳо", "Связи", "Links"],

  // --- матни ёрирасон --------------------------------------------------------
  "crm.activities.help.subject": [
    "Кӯтоҳ ва мушаххас — ҳамин матн дар рӯйхат ва тақвим намоён мешавад",
    "Коротко и по делу — этот текст виден в списке и календаре",
    "Keep it short — this text appears in the list and the calendar",
  ],
  "crm.activities.help.description": [
    "Тафсилот барои иҷрокунанда: чӣ гуфта шуд ва чӣ бояд кард",
    "Детали для исполнителя: о чём договорились и что нужно сделать",
    "Details for the assignee: what was agreed and what to do",
  ],
  "crm.activities.help.type": [
    "Аз луғати навъҳои фаъолияти ширкат интихоб мешавад",
    "Выбирается из справочника типов активностей компании",
    "Chosen from the company activity type dictionary",
  ],
  "crm.activities.help.priority": [
    "Ба тартиби рӯйхат таъсир мерасонад, на ба қоидаҳои гузариш",
    "Влияет на порядок в списке, но не на правила переходов",
    "Affects list ordering only, never the transition rules",
  ],
  "crm.activities.help.assignedTo": [
    "Агар холӣ монад, фаъолият бе иҷрокунанда мемонад",
    "Если оставить пустым, активность останется без исполнителя",
    "Leave empty to create the activity without an assignee",
  ],
  "crm.activities.help.schedule": [
    "Вақти анҷом бояд аз вақти оғоз дертар бошад",
    "Время окончания должно быть позже времени начала",
    "The end time must be later than the start time",
  ],
  "crm.activities.help.location": [
    "Суроға ё ҷои вохӯрӣ",
    "Адрес или место встречи",
    "Address or meeting place",
  ],
  "crm.activities.help.meetingLink": [
    "Истиноди пурра, масалан ба вохӯрии видеоӣ",
    "Полная ссылка, например на видеовстречу",
    "A full URL, for example to a video call",
  ],
  "crm.activities.help.externalReference": [
    "Рамз дар системаи берунӣ — барои мутобиқсозӣ",
    "Идентификатор во внешней системе — для сверки",
    "Identifier in an external system, used for reconciliation",
  ],
  "crm.activities.help.outcome": [
    "Натиҷа ҳатмист — маҳз он дар ҳисобот истифода мешавад",
    "Результат обязателен — именно он попадает в отчётность",
    "The outcome is required — it is what reporting relies on",
  ],
  "crm.activities.help.nextAction": [
    "Қадами навбатӣ, то занҷири кор канда нашавад",
    "Следующий шаг, чтобы цепочка работы не прерывалась",
    "The next step, so the chain of work is not broken",
  ],
  "crm.activities.help.isPrivate": [
    "Фаъолияти шахсиро танҳо иҷрокунанда ва соҳиби иҷозати махсус мебинад",
    "Личную активность видят только исполнитель и владелец особого права",
    "A private activity is visible only to its assignee and holders of the special permission",
  ],
  "crm.activities.help.allowOverlap": [
    "Сервер бархӯрди ҷадвалро манъ мекунад; ин қуттӣ онро бошуурона қабул мекунад",
    "Сервер запрещает пересечение в расписании; этот флажок принимает его осознанно",
    "The server rejects schedule overlaps; this checkbox accepts one deliberately",
  ],
  "crm.activities.help.reason": [
    "Сабаб дар таърихи фаъолият сабт мешавад",
    "Причина сохраняется в истории активности",
    "The reason is stored in the activity history",
  ],
  "crm.activities.help.links": [
    "Пайванд ба тамос, lead ё deal аз рӯйхати интихоб гузошта мешавад",
    "Связь с контактом, лидом или сделкой задаётся из списка выбора",
    "Links to a contact, lead or deal are set from the picker",
  ],

  // --- амалҳо ----------------------------------------------------------------
  "crm.activities.action.create": ["Фаъолияти нав", "Новая активность", "New activity"],
  "crm.activities.action.update": ["Таҳрир", "Изменить", "Edit"],
  "crm.activities.action.complete": ["Анҷом додан", "Завершить", "Complete"],
  "crm.activities.action.cancel": ["Бекор кардан", "Отменить", "Cancel"],
  "crm.activities.action.reschedule": ["Вақти нав", "Перенести", "Reschedule"],
  "crm.activities.action.reopen": ["Аз нав кушодан", "Открыть заново", "Reopen"],
  "crm.activities.action.view": ["Кушодан", "Открыть", "Open"],

  // --- диалогҳо --------------------------------------------------------------
  "crm.activities.dialog.completeTitle": [
    "Анҷоми фаъолият",
    "Завершение активности",
    "Complete the activity",
  ],
  "crm.activities.dialog.completeHint": [
    "Натиҷаро нависед — бе он сервер дархостро қабул намекунад",
    "Укажите результат — без него сервер не примет запрос",
    "Enter the outcome — the server rejects the request without it",
  ],
  "crm.activities.dialog.cancelTitle": [
    "Бекоркунии фаъолият",
    "Отмена активности",
    "Cancel the activity",
  ],
  "crm.activities.dialog.cancelHint": [
    "Сабаб ҳатмист ва дар таърих мемонад",
    "Причина обязательна и останется в истории",
    "The reason is required and stays in the history",
  ],
  // Матни тугмаи ТАСДИҚ қасдан аз `crm.common.cancel` фарқ мекунад: дар диалог
  // ду тугма меистанд («пӯшидан» ва «иҷро кардан»), ва бо матни якхела корбар
  // намедонист, ки кадомаш амалро иҷро мекунад.
  "crm.activities.dialog.cancelConfirm": [
    "Фаъолиятро бекор кардан",
    "Отменить активность",
    "Cancel the activity",
  ],
  "crm.activities.dialog.rescheduleTitle": ["Таъини вақти нав", "Перенос времени", "Reschedule"],
  "crm.activities.dialog.rescheduleHint": [
    "Фаъолияти «аз даст рафта» бо ҳамин амал боз ба нақша бармегардад",
    "Пропущенная активность этим действием возвращается в план",
    "A missed activity returns to the plan with this action",
  ],
  "crm.activities.dialog.reopenTitle": [
    "Аз нав кушодани фаъолият",
    "Повторное открытие активности",
    "Reopen the activity",
  ],
  "crm.activities.dialog.reopenHint": [
    "Иҷозати алоҳида лозим аст ва сабаб ҳатмист",
    "Требуется отдельное право, причина обязательна",
    "A separate permission is required and the reason is mandatory",
  ],

  // --- бархӯрди ҷадвал -------------------------------------------------------
  "crm.activities.allowOverlap": [
    "Бархӯрди ҷадвалро қабул мекунам",
    "Принимаю пересечение в расписании",
    "Accept the schedule overlap",
  ],
  "crm.activities.overlapWarning": [
    "Дар ҳамин фосила вазифаи дигари ҳамин иҷрокунанда ҳаст.",
    "В этот промежуток у исполнителя уже есть другая задача.",
    "The assignee already has another task in this time range.",
  ],

  // --- нишонаҳо --------------------------------------------------------------
  "crm.activities.badge.overdue": ["Мӯҳлат гузашт", "Просрочено", "Overdue"],
  "crm.activities.badge.private": ["Шахсӣ", "Личная", "Private"],
  "crm.activities.badge.mine": ["Аз они ман", "Моя", "Mine"],

  // --- ҳолати холӣ -----------------------------------------------------------
  "crm.activities.empty.title": [
    "Ҳанӯз фаъолият нест",
    "Активностей пока нет",
    "No activities yet",
  ],
  "crm.activities.empty.hint": [
    "Вазифаи аввалро созед — занг, вохӯрӣ ё пайгирӣ.",
    "Создайте первую задачу — звонок, встречу или напоминание.",
    "Create the first task — a call, a meeting or a follow-up.",
  ],
  "crm.activities.empty.filteredTitle": [
    "Бо ин филтрҳо чизе ёфт нашуд",
    "По этим фильтрам ничего не найдено",
    "Nothing matches these filters",
  ],
  "crm.activities.empty.filteredHint": [
    "Филтрҳоро суст кунед ё намуди дигари рӯйхатро интихоб кунед.",
    "Ослабьте фильтры или выберите другой режим списка.",
    "Relax the filters or switch to another list view.",
  ],

  // --- филтрҳо ---------------------------------------------------------------
  "crm.activities.filter.type": ["Навъи фаъолият", "Тип активности", "Activity type"],
  "crm.activities.filter.status": ["Ҳолат", "Статус", "Status"],
  "crm.activities.filter.priority": ["Афзалият", "Приоритет", "Priority"],
  "crm.activities.filter.assignee": ["Иҷрокунанда", "Исполнитель", "Assignee"],
  "crm.activities.filter.assigneeMine": ["Танҳо аз они ман", "Только мои", "Only mine"],
  "crm.activities.filter.contact": ["Тамос", "Контакт", "Contact"],
  "crm.activities.filter.lead": ["Lead", "Лид", "Lead"],
  "crm.activities.filter.opportunity": ["Deal", "Сделка", "Deal"],
  "crm.activities.filter.dateFrom": ["Аз сана", "С даты", "From date"],
  "crm.activities.filter.dateTo": ["То сана", "По дату", "To date"],
  "crm.activities.filter.privateOnly": ["Танҳо шахсӣ", "Только личные", "Private only"],
  "crm.activities.filter.overdueOnly": [
    "Танҳо мӯҳлатгузашта",
    "Только просроченные",
    "Overdue only",
  ],

  // --- натиҷаи амал ----------------------------------------------------------
  "crm.activities.result.created": ["Фаъолият сохта шуд", "Активность создана", "Activity created"],
  "crm.activities.result.updated": [
    "Фаъолият навсозӣ шуд",
    "Активность обновлена",
    "Activity updated",
  ],
  "crm.activities.result.completed": [
    "Фаъолият анҷом ёфт",
    "Активность завершена",
    "Activity completed",
  ],
  "crm.activities.result.cancelled": [
    "Фаъолият бекор карда шуд",
    "Активность отменена",
    "Activity cancelled",
  ],
  "crm.activities.result.rescheduled": [
    "Вақти нав таъин шуд",
    "Время перенесено",
    "Activity rescheduled",
  ],
  "crm.activities.result.reopened": [
    "Фаъолият аз нав кушода шуд",
    "Активность открыта заново",
    "Activity reopened",
  ],

  // --- хатоҳои маҳаллии форма ------------------------------------------------
  "crm.activities.error.typeRequired": [
    "Навъи фаъолиятро интихоб кунед",
    "Выберите тип активности",
    "Choose an activity type",
  ],
  "crm.activities.error.endBeforeStart": [
    "Вақти анҷом бояд аз вақти оғоз дертар бошад",
    "Время окончания должно быть позже начала",
    "The end time must be later than the start",
  ],
  "crm.activities.error.scheduleRequired": [
    "Ҳарду вақт — оғоз ва анҷом — лозиманд",
    "Нужны оба времени — начало и окончание",
    "Both the start and the end time are required",
  ],
  "crm.activities.error.outcomeRequired": [
    "Натиҷаро нависед",
    "Укажите результат",
    "Enter the outcome",
  ],
  "crm.activities.error.reasonRequired": ["Сабабро нависед", "Укажите причину", "Enter the reason"],

  // --- ёддоштҳо --------------------------------------------------------------
  "crm.activities.notes.title": ["Ёддоштҳо", "Заметки", "Notes"],
  "crm.activities.notes.subtitle": [
    "Ёддошт таҳрир намешавад — ҳар тағйир ревизияи нав месозад",
    "Заметка не редактируется — каждое изменение создаёт новую ревизию",
    "A note is never edited — every change creates a new revision",
  ],
  "crm.activities.notes.create": ["Ёддошти нав", "Новая заметка", "New note"],
  "crm.activities.notes.body": ["Матн", "Текст", "Text"],
  "crm.activities.notes.bodyHelp": [
    "Матни пурра танҳо дар саҳифаи ёддошт намоён мешавад; дар рӯйхат пешнамоиш аст",
    "Полный текст виден только на странице заметки; в списке — предпросмотр",
    "The full text is visible only on the note page; the list shows a preview",
  ],
  "crm.activities.notes.private": ["Ёддошти шахсӣ", "Личная заметка", "Private note"],
  "crm.activities.notes.privateHelp": [
    "Ёддошти шахсиро танҳо муаллиф ва соҳиби иҷозати махсус мебинад",
    "Личную заметку видят только автор и владелец особого права",
    "A private note is visible only to its author and holders of the special permission",
  ],
  "crm.activities.notes.revise": ["Ревизияи нав", "Новая ревизия", "New revision"],
  "crm.activities.notes.reviseTitle": ["Ревизияи ёддошт", "Ревизия заметки", "Revise the note"],
  "crm.activities.notes.reviseHint": [
    "Сатри кӯҳна нигоҳ дошта мешавад ва «ҷорӣ» ба сатри нав мегузарад",
    "Старая запись сохраняется, а «текущей» становится новая",
    "The old row is kept and the new one becomes the current revision",
  ],
  "crm.activities.notes.archive": ["Ба бойгонӣ", "В архив", "Archive"],
  "crm.activities.notes.archiveTitle": ["Бойгонии ёддошт", "Архивация заметки", "Archive the note"],
  "crm.activities.notes.archiveHint": [
    "Ёддошт аз рӯйхат мебарояд, вале дар база мемонад",
    "Заметка исчезает из списка, но остаётся в базе",
    "The note leaves the list but stays in the database",
  ],
  "crm.activities.notes.empty": ["Ҳанӯз ёддошт нест", "Заметок пока нет", "No notes yet"],
  "crm.activities.notes.emptyHint": [
    "Ёддошти аввалро нависед — он ба ҳамин объект пайваст мешавад.",
    "Напишите первую заметку — она привяжется к этому объекту.",
    "Write the first note — it will be linked to this object.",
  ],
  "crm.activities.notes.current": ["Ревизияи ҷорӣ", "Текущая ревизия", "Current revision"],
  "crm.activities.notes.superseded": ["Ревизияи кӯҳна", "Старая ревизия", "Superseded revision"],
  "crm.activities.notes.openFull": ["Матни пурра", "Полный текст", "Full text"],
  "crm.activities.notes.result.created": ["Ёддошт сохта шуд", "Заметка создана", "Note created"],
  "crm.activities.notes.result.revised": [
    "Ревизияи нав сохта шуд",
    "Создана новая ревизия",
    "New revision created",
  ],
  "crm.activities.notes.result.archived": [
    "Ёддошт ба бойгонӣ гузашт",
    "Заметка отправлена в архив",
    "Note archived",
  ],
  "crm.activities.notes.error.bodyRequired": [
    "Матни ёддошт холӣ буда наметавонад",
    "Текст заметки не может быть пустым",
    "The note text cannot be empty",
  ],

  // --- таърих ----------------------------------------------------------------
  "crm.activities.history.title": ["Таърихи ҳолат", "История статусов", "Status history"],
  "crm.activities.history.empty": [
    "Ҳанӯз гузариши ҳолат нест",
    "Переходов статуса пока нет",
    "No status transitions yet",
  ],
  "crm.activities.history.emptyHint": [
    "Ҳар анҷом, бекоркунӣ ё таъини вақти нав дар ин ҷо сабт мешавад.",
    "Каждое завершение, отмена или перенос попадёт сюда.",
    "Every completion, cancellation or reschedule is recorded here.",
  ],
  "crm.activities.history.from": ["Аз ҳолат", "Из статуса", "From status"],
  "crm.activities.history.to": ["Ба ҳолат", "В статус", "To status"],
  "crm.activities.history.source": ["Манбаъ", "Источник", "Source"],
  "crm.activities.history.actor": ["Иҷрокунанда", "Кто изменил", "Changed by"],

  // --- тақвим ----------------------------------------------------------------
  "crm.activities.calendar.title": ["Тақвим", "Календарь", "Calendar"],
  "crm.activities.calendar.subtitle": [
    "Фаъолиятҳо ва намоишҳо дар як ҷадвал",
    "Активности и показы в одном расписании",
    "Activities and showings in one schedule",
  ],
  "crm.activities.calendar.view.label": ["Намуди тақвим", "Режим календаря", "Calendar view"],
  "crm.activities.calendar.view.day": ["Рӯз", "День", "Day"],
  "crm.activities.calendar.view.week": ["Ҳафта", "Неделя", "Week"],
  "crm.activities.calendar.view.month": ["Моҳ", "Месяц", "Month"],
  "crm.activities.calendar.view.agenda": ["Рӯйхат", "Повестка", "Agenda"],
  "crm.activities.calendar.today": ["Имрӯз", "Сегодня", "Today"],
  "crm.activities.calendar.previous": ["Давраи қаблӣ", "Предыдущий период", "Previous period"],
  "crm.activities.calendar.next": ["Давраи навбатӣ", "Следующий период", "Next period"],
  "crm.activities.calendar.period": ["Давра", "Период", "Period"],
  "crm.activities.calendar.grid": ["Шабакаи тақвим", "Сетка календаря", "Calendar grid"],
  "crm.activities.calendar.selectDay": ["Рӯзи интихобшуда", "Выбранный день", "Selected day"],
  "crm.activities.calendar.dayEvents": ["Рӯйдодҳои рӯз", "События дня", "Events of the day"],
  "crm.activities.calendar.timezone": ["Минтақаи вақт", "Часовой пояс", "Time zone"],
  "crm.activities.calendar.timezoneCompany": [
    "Минтақаи вақти ширкат",
    "Часовой пояс компании",
    "Company time zone",
  ],
  "crm.activities.calendar.timezoneBrowser": [
    "Минтақаи вақти браузер (минтақаи ширкат дастрас нашуд)",
    "Часовой пояс браузера (пояс компании недоступен)",
    "Browser time zone (the company zone is unavailable)",
  ],
  "crm.activities.calendar.timezoneHint": [
    "Ҳамаи вақтҳо дар ҳамин минтақа нишон дода мешаванд, новобаста аз соати компютери шумо.",
    "Все времена показаны в этом поясе, независимо от часов вашего компьютера.",
    "All times are shown in this zone regardless of your computer clock.",
  ],
  "crm.activities.calendar.legend": ["Шарҳи рангҳо", "Легенда", "Legend"],
  "crm.activities.calendar.legend.activity": ["Фаъолият", "Активность", "Activity"],
  "crm.activities.calendar.legend.showing": [
    "Намоиши объект",
    "Показ объекта",
    "Property showing",
  ],
  "crm.activities.calendar.overlap": ["Ҳамдигарпӯшӣ", "Пересечение", "Overlap"],
  "crm.activities.calendar.overlapHint": [
    "Дар ҳамин фосила зиёда аз як рӯйдод ҳаст.",
    "В этом промежутке больше одного события.",
    "More than one event falls into this time range.",
  ],
  "crm.activities.calendar.createHere": [
    "Дар ин рӯз фаъолият сохтан",
    "Создать активность в этот день",
    "Create an activity on this day",
  ],
  "crm.activities.calendar.empty": [
    "Дар ин давра рӯйдод нест",
    "В этом периоде событий нет",
    "No events in this period",
  ],
  "crm.activities.calendar.emptyHint": [
    "Давраи дигарро интихоб кунед ё фаъолияти нав созед.",
    "Выберите другой период или создайте новую активность.",
    "Pick another period or create a new activity.",
  ],
  "crm.activities.calendar.keyboardHint": [
    "Бо тирчаҳо байни рӯзҳо ҳаракат кунед, бо Enter рӯзро кушоед.",
    "Стрелками переходите между днями, Enter открывает день.",
    "Use the arrow keys to move between days and Enter to open a day.",
  ],
  "crm.activities.calendar.showActivities": [
    "Фаъолиятҳоро нишон додан",
    "Показывать активности",
    "Show activities",
  ],
  "crm.activities.calendar.showShowings": [
    "Намоишҳоро нишон додан",
    "Показывать показы",
    "Show showings",
  ],
  "crm.activities.calendar.tooMany": [
    "Дар ин давра рӯйдод аз ҳадди як саҳифа зиёд аст — давраи кӯтоҳтарро интихоб кунед.",
    "В этом периоде событий больше, чем помещается на одну страницу — выберите более короткий период.",
    "This period holds more events than one page can carry — pick a shorter period.",
  ],
  "crm.activities.calendar.noAccessShowings": [
    "Барои дидани намоишҳо иҷозат надоред — тақвим танҳо фаъолиятҳоро нишон медиҳад.",
    "Нет права на просмотр показов — календарь показывает только активности.",
    "You cannot view showings — the calendar shows activities only.",
  ],

  // --- интихобкунандаҳо ------------------------------------------------------
  "crm.activities.picker.search": ["Ҷустуҷӯ", "Поиск", "Search"],
  "crm.activities.picker.searchHint": [
    "Барои ёфтани сатр ҳадди аққал ду ҳарф нависед",
    "Введите хотя бы две буквы, чтобы найти запись",
    "Type at least two characters to find a row",
  ],
  "crm.activities.picker.noResults": ["Чизе ёфт нашуд", "Ничего не найдено", "Nothing found"],
  "crm.activities.picker.clear": ["Интихобро тоза кардан", "Очистить выбор", "Clear selection"],
  "crm.activities.picker.unavailable": [
    "Рӯйхат дастрас нест — иҷозати дидани ин объектҳоро надоред.",
    "Список недоступен — нет права на просмотр этих объектов.",
    "The list is unavailable — you cannot view these objects.",
  ],
});
