// Бахши 5.2 — тақвими корӣ, ҷадвал, сатрҳои ҷадвал, марраҳо, вобастагиҳо ва
// baseline.
//
// Манбаи номи майдонҳо: `backend/apps/construction/serializers_schedule.py`
// (`WorkingCalendarSerializer`, `NonWorkingDaySerializer`,
// `WorkingCalendarPreviewSerializer`, `ConstructionScheduleSerializer`,
// `ScheduleEntrySerializer`, `ConstructionMilestoneSerializer`,
// `TaskDependencySerializer`, `ScheduleBaselineSerializer`).
//
// Муқоисаи baseline ва роҳи критикӣ ба `analytics.ts` рафтанд: онҳо ҳисоботанд,
// на сабтҳои таҳриршаванда, ва экрани ҷудогона доранд.

import type { ConstructionNamespace } from "./types";

export const schedule: ConstructionNamespace = {
  tg: {
    // --- тақвими корӣ ---
    "construction.schedule.calendar.title": "Тақвимҳои корӣ",
    "construction.schedule.calendar.subtitle":
      "Рӯзҳои корӣ, идҳо ва истисноҳо барои ҳисоби мӯҳлат",
    "construction.schedule.calendar.createTitle": "Тақвими нав",
    "construction.schedule.calendar.editTitle": "Таҳрири тақвим",
    "construction.schedule.calendar.field.code": "Код",
    "construction.schedule.calendar.field.name": "Ном",
    "construction.schedule.calendar.field.timezone": "Минтақаи вақт",
    "construction.schedule.calendar.field.workingDays": "Рӯзҳои корӣ",
    "construction.schedule.calendar.field.isDefault": "Тақвими пешфарз",
    "construction.schedule.calendar.field.description": "Тавсиф",
    "construction.schedule.calendar.emptyTitle": "Тақвим сохта нашудааст",
    "construction.schedule.calendar.emptyHint":
      "Бе тақвим мӯҳлатҳо бо рӯзҳои тақвимӣ ҳисоб мешаванд, на бо рӯзҳои корӣ.",

    // --- истиснои тақвим ---
    "construction.schedule.exception.title": "Истиснои тақвим",
    "construction.schedule.exception.addTitle": "Илова кардани истисно",
    "construction.schedule.exception.field.day": "Сана",
    "construction.schedule.exception.field.name": "Ном",
    "construction.schedule.exception.field.kind": "Навъ",
    "construction.schedule.exception.field.isWorking": "Ин рӯз корӣ аст",
    "construction.schedule.exception.field.note": "Эзоҳ",
    "construction.schedule.exception.hint":
      "«Ин рӯз корӣ аст» рӯзи истироҳатро корӣ мекунад (масалан шанбеи ҷуброн).",

    // --- пешнамоиши тақвим ---
    "construction.schedule.preview.title": "Пешнамоиши тақвим",
    "construction.schedule.preview.subtitle":
      "Ҳамон чизе, ки ҳисобкунаки мӯҳлат мебинад",
    "construction.schedule.preview.field.today": "Имрӯз",
    "construction.schedule.preview.field.workingDays": "Рӯзҳои ҳафтаи корӣ",
    "construction.schedule.preview.field.holidays": "Рӯзҳои ғайрикорӣ",
    "construction.schedule.preview.field.extraWorking": "Рӯзҳои иловагии корӣ",

    // --- ҷадвал ---
    "construction.schedule.title": "Ҷадвали корҳо",
    "construction.schedule.subtitle": "Санаҳои нақшавӣ ва воқеии корҳо",
    "construction.schedule.createTitle": "Ҷадвали нав",
    "construction.schedule.editTitle": "Таҳрири ҷадвал",
    "construction.schedule.field.name": "Номи ҷадвал",
    "construction.schedule.field.status": "Ҳолати ҷадвал",
    "construction.schedule.field.calendar": "Тақвими корӣ",
    "construction.schedule.field.dataDate": "Санаи маълумот",
    "construction.schedule.field.notes": "Эзоҳҳо",
    "construction.schedule.field.entryCount": "Шумораи сатрҳо",
    "construction.schedule.field.activeBaseline": "Baseline-и фаъол",
    "construction.schedule.hint.dataDate":
      "Санаи маълумот сарҳади «то ин ҷо иҷро шуд» аст — пешбинӣ аз ҳамин сана меравад.",
    "construction.schedule.hint.locked":
      "Ҷадвали қулфшуда таҳрир намешавад; барои тағйир аввал онро кушоед.",
    "construction.schedule.emptyTitle": "Ҷадвал сохта нашудааст",
    "construction.schedule.emptyHint": "Ҷадвал созед ва ба гиреҳҳои WBS сана диҳед.",

    // --- сатри ҷадвал ---
    "construction.schedule.entry.title": "Сатрҳои ҷадвал",
    "construction.schedule.entry.createTitle": "Сатри нав",
    "construction.schedule.entry.editTitle": "Таҳрири сатр",
    "construction.schedule.entry.field.node": "Гиреҳи WBS",
    "construction.schedule.entry.field.nodeCode": "Коди гиреҳ",
    "construction.schedule.entry.field.nodeName": "Номи гиреҳ",
    "construction.schedule.entry.field.plannedStart": "Оғози нақшавӣ",
    "construction.schedule.entry.field.plannedEnd": "Анҷоми нақшавӣ",
    "construction.schedule.entry.field.actualStart": "Оғози воқеӣ",
    "construction.schedule.entry.field.actualEnd": "Анҷоми воқеӣ",
    "construction.schedule.entry.field.forecastEnd": "Анҷоми пешбинишуда",
    "construction.schedule.entry.field.deadline": "Мӯҳлати ниҳоӣ",
    "construction.schedule.entry.field.durationDays": "Давомнокӣ (рӯзи корӣ)",

    // --- марра ---
    "construction.schedule.milestone.title": "Марраҳо",
    "construction.schedule.milestone.subtitle": "Нуқтаҳои калидии лоиҳа",
    "construction.schedule.milestone.createTitle": "Марраи нав",
    "construction.schedule.milestone.editTitle": "Таҳрири марра",
    "construction.schedule.milestone.statusTitle": "Тағйири ҳолати марра",
    "construction.schedule.milestone.field.code": "Код",
    "construction.schedule.milestone.field.name": "Ном",
    "construction.schedule.milestone.field.description": "Тавсиф",
    "construction.schedule.milestone.field.node": "Гиреҳи вобаста",
    "construction.schedule.milestone.field.plannedDate": "Санаи нақшавӣ",
    "construction.schedule.milestone.field.actualDate": "Санаи воқеӣ",
    "construction.schedule.milestone.field.owner": "Соҳиби марра",
    "construction.schedule.milestone.field.isCritical": "Марраи критикӣ",
    "construction.schedule.milestone.field.evidence": "Далел",
    "construction.schedule.milestone.emptyTitle": "Марра сабт нашудааст",
    "construction.schedule.milestone.emptyHint":
      "Марраҳо ба роҳбарият нишон медиҳанд, ки лоиҳа дар кадом нуқта аст.",

    // --- вобастагӣ ---
    "construction.schedule.dependency.title": "Вобастагиҳо",
    "construction.schedule.dependency.subtitle": "Кадом кор баъди кадом кор меояд",
    "construction.schedule.dependency.createTitle": "Вобастагии нав",
    "construction.schedule.dependency.field.predecessor": "Кори пешин",
    "construction.schedule.dependency.field.successor": "Кори баъдӣ",
    "construction.schedule.dependency.field.dependencyType": "Навъи вобастагӣ",
    "construction.schedule.dependency.field.lagDays": "Таъхир (рӯз)",
    "construction.schedule.dependency.field.notes": "Эзоҳҳо",
    "construction.schedule.dependency.hint.lag":
      "Таъхир метавонад манфӣ бошад — он гоҳ кори баъдӣ пеш аз анҷоми пешин оғоз мешавад.",
    "construction.schedule.dependency.emptyTitle": "Вобастагӣ нест",
    "construction.schedule.dependency.emptyHint":
      "Бе вобастагӣ роҳи критикӣ ҳисоб намешавад.",

    // --- baseline ---
    "construction.schedule.baseline.title": "Baseline-ҳо",
    "construction.schedule.baseline.subtitle": "Нусхаи собити нақша барои муқоиса",
    "construction.schedule.baseline.captureTitle": "Гирифтани baseline",
    "construction.schedule.baseline.captureAction": "Baseline гирифтан",
    "construction.schedule.baseline.field.name": "Ном",
    "construction.schedule.baseline.field.reason": "Сабаб",
    "construction.schedule.baseline.field.isActive": "Фаъол",
    "construction.schedule.baseline.field.capturedAt": "Санаи гирифтан",
    "construction.schedule.baseline.field.capturedBy": "Гирифтааст",
    "construction.schedule.baseline.field.entryCount": "Шумораи сатрҳо",
    "construction.schedule.baseline.field.supersededAt": "Иваз шуд",
    "construction.schedule.baseline.hint":
      "Baseline тағйирнопазир аст: нақшаи имрӯза сабт мешавад ва баъдтар танҳо бо он муқоиса мекунанд.",
    "construction.schedule.baseline.emptyTitle": "Baseline гирифта нашудааст",
    "construction.schedule.baseline.emptyHint":
      "Пеш аз оғози корҳо baseline гиред, вагарна таъхирро бо чизе муқоиса карда наметавонед.",
    "construction.schedule.baseline.compareTitle": "Муқоиса бо нақшаи собит",
    "construction.schedule.baseline.compareAction": "Муқоиса кардан",
    "construction.schedule.baseline.compareOff": "Бе муқоиса",

    // --- намуди намоиш (§28: график ВА ҷадвал) ---
    "construction.schedule.view.label": "Намуди намоиш",
    "construction.schedule.view.timeline": "График",
    "construction.schedule.view.table": "Ҷадвал",
    "construction.schedule.timelineTitle": "Тасмаи вақт",
    // Матни ҷуфти график: маҳз он чизе, ки корбари screen reader ба ҷои
    // росткунҷаҳо мехонад.
    "construction.schedule.timelineHint":
      "График танҳо намоиши визуалист; ҳамон маълумот дар намуди ҷадвал пурра дастрас аст.",
    "construction.schedule.timelineScale": "Шкалаи санаҳо",
    "construction.schedule.todayMarker": "Имрӯз",

    // --- хатари сатр ---
    "construction.schedule.risk.label": "Хатар",
    "construction.schedule.risk.overdue": "Мӯҳлат гузашт",
    "construction.schedule.risk.at_risk": "Зери хатар",
    "construction.schedule.risk.on_track": "Мувофиқи нақша",
    "construction.schedule.risk.unknown": "Сана нест",
    "construction.schedule.riskOnly": "Танҳо сатрҳои хатарнок",
    "construction.schedule.criticalOnly": "Танҳо роҳи критикӣ",
    "construction.schedule.summary.overdue": "Мӯҳлатгузашта",
    "construction.schedule.summary.atRisk": "Зери хатар",
    "construction.schedule.summary.critical": "Дар роҳи критикӣ",

    // --- ҳазфҳо ---
    "construction.schedule.entry.deleteTitle": "Ҳазфи сатри ҷадвал",
    "construction.schedule.dependency.deleteTitle": "Ҳазфи вобастагӣ",
    "construction.schedule.milestone.deleteTitle": "Ҳазфи марра",
  },

  ru: {
    // --- рабочий календарь ---
    "construction.schedule.calendar.title": "Рабочие календари",
    "construction.schedule.calendar.subtitle":
      "Рабочие дни, праздники и исключения для расчёта сроков",
    "construction.schedule.calendar.createTitle": "Новый календарь",
    "construction.schedule.calendar.editTitle": "Редактирование календаря",
    "construction.schedule.calendar.field.code": "Код",
    "construction.schedule.calendar.field.name": "Название",
    "construction.schedule.calendar.field.timezone": "Часовой пояс",
    "construction.schedule.calendar.field.workingDays": "Рабочие дни недели",
    "construction.schedule.calendar.field.isDefault": "Календарь по умолчанию",
    "construction.schedule.calendar.field.description": "Описание",
    "construction.schedule.calendar.emptyTitle": "Календарь не создан",
    "construction.schedule.calendar.emptyHint":
      "Без календаря сроки считаются календарными днями, а не рабочими.",

    // --- исключение календаря ---
    "construction.schedule.exception.title": "Исключение календаря",
    "construction.schedule.exception.addTitle": "Добавить исключение",
    "construction.schedule.exception.field.day": "Дата",
    "construction.schedule.exception.field.name": "Название",
    "construction.schedule.exception.field.kind": "Тип",
    "construction.schedule.exception.field.isWorking": "Этот день рабочий",
    "construction.schedule.exception.field.note": "Заметка",
    "construction.schedule.exception.hint":
      "«Этот день рабочий» делает выходной рабочим (например отработочная суббота).",

    // --- предпросмотр календаря ---
    "construction.schedule.preview.title": "Предпросмотр календаря",
    "construction.schedule.preview.subtitle": "То же, что видит расчёт сроков",
    "construction.schedule.preview.field.today": "Сегодня",
    "construction.schedule.preview.field.workingDays": "Рабочие дни недели",
    "construction.schedule.preview.field.holidays": "Нерабочие дни",
    "construction.schedule.preview.field.extraWorking": "Дополнительные рабочие дни",

    // --- график ---
    "construction.schedule.title": "График работ",
    "construction.schedule.subtitle": "Плановые и фактические даты работ",
    "construction.schedule.createTitle": "Новый график",
    "construction.schedule.editTitle": "Редактирование графика",
    "construction.schedule.field.name": "Название графика",
    "construction.schedule.field.status": "Статус графика",
    "construction.schedule.field.calendar": "Рабочий календарь",
    "construction.schedule.field.dataDate": "Дата данных",
    "construction.schedule.field.notes": "Заметки",
    "construction.schedule.field.entryCount": "Количество строк",
    "construction.schedule.field.activeBaseline": "Активный baseline",
    "construction.schedule.hint.dataDate":
      "Дата данных — граница «сделано до сюда»; прогноз считается от неё.",
    "construction.schedule.hint.locked":
      "Заблокированный график не редактируется; чтобы изменить, сначала разблокируйте его.",
    "construction.schedule.emptyTitle": "График не создан",
    "construction.schedule.emptyHint": "Создайте график и задайте даты узлам WBS.",

    // --- строка графика ---
    "construction.schedule.entry.title": "Строки графика",
    "construction.schedule.entry.createTitle": "Новая строка",
    "construction.schedule.entry.editTitle": "Редактирование строки",
    "construction.schedule.entry.field.node": "Узел WBS",
    "construction.schedule.entry.field.nodeCode": "Код узла",
    "construction.schedule.entry.field.nodeName": "Название узла",
    "construction.schedule.entry.field.plannedStart": "Плановое начало",
    "construction.schedule.entry.field.plannedEnd": "Плановое окончание",
    "construction.schedule.entry.field.actualStart": "Фактическое начало",
    "construction.schedule.entry.field.actualEnd": "Фактическое окончание",
    "construction.schedule.entry.field.forecastEnd": "Прогнозное окончание",
    "construction.schedule.entry.field.deadline": "Крайний срок",
    "construction.schedule.entry.field.durationDays": "Длительность (рабочих дней)",

    // --- веха ---
    "construction.schedule.milestone.title": "Вехи",
    "construction.schedule.milestone.subtitle": "Ключевые точки проекта",
    "construction.schedule.milestone.createTitle": "Новая веха",
    "construction.schedule.milestone.editTitle": "Редактирование вехи",
    "construction.schedule.milestone.statusTitle": "Изменение статуса вехи",
    "construction.schedule.milestone.field.code": "Код",
    "construction.schedule.milestone.field.name": "Название",
    "construction.schedule.milestone.field.description": "Описание",
    "construction.schedule.milestone.field.node": "Связанный узел",
    "construction.schedule.milestone.field.plannedDate": "Плановая дата",
    "construction.schedule.milestone.field.actualDate": "Фактическая дата",
    "construction.schedule.milestone.field.owner": "Владелец вехи",
    "construction.schedule.milestone.field.isCritical": "Критическая веха",
    "construction.schedule.milestone.field.evidence": "Подтверждение",
    "construction.schedule.milestone.emptyTitle": "Вехи не заданы",
    "construction.schedule.milestone.emptyHint":
      "Вехи показывают руководству, в какой точке находится проект.",

    // --- зависимости ---
    "construction.schedule.dependency.title": "Зависимости",
    "construction.schedule.dependency.subtitle": "Какая работа идёт после какой",
    "construction.schedule.dependency.createTitle": "Новая зависимость",
    "construction.schedule.dependency.field.predecessor": "Предшествующая работа",
    "construction.schedule.dependency.field.successor": "Последующая работа",
    "construction.schedule.dependency.field.dependencyType": "Тип зависимости",
    "construction.schedule.dependency.field.lagDays": "Задержка (дней)",
    "construction.schedule.dependency.field.notes": "Заметки",
    "construction.schedule.dependency.hint.lag":
      "Задержка может быть отрицательной — тогда следующая работа начинается до окончания предыдущей.",
    "construction.schedule.dependency.emptyTitle": "Зависимостей нет",
    "construction.schedule.dependency.emptyHint":
      "Без зависимостей критический путь не рассчитывается.",

    // --- baseline ---
    "construction.schedule.baseline.title": "Базовые планы",
    "construction.schedule.baseline.subtitle": "Зафиксированная копия плана для сравнения",
    "construction.schedule.baseline.captureTitle": "Снятие базового плана",
    "construction.schedule.baseline.captureAction": "Снять базовый план",
    "construction.schedule.baseline.field.name": "Название",
    "construction.schedule.baseline.field.reason": "Причина",
    "construction.schedule.baseline.field.isActive": "Активный",
    "construction.schedule.baseline.field.capturedAt": "Дата снятия",
    "construction.schedule.baseline.field.capturedBy": "Снял",
    "construction.schedule.baseline.field.entryCount": "Количество строк",
    "construction.schedule.baseline.field.supersededAt": "Заменён",
    "construction.schedule.baseline.hint":
      "Базовый план неизменяем: сегодняшний план фиксируется и дальше только сравнивается с ним.",
    "construction.schedule.baseline.emptyTitle": "Базовый план не снят",
    "construction.schedule.baseline.emptyHint":
      "Снимите базовый план до начала работ, иначе отставание не с чем будет сравнить.",
    "construction.schedule.baseline.compareTitle": "Сравнение с базовым планом",
    "construction.schedule.baseline.compareAction": "Сравнить",
    "construction.schedule.baseline.compareOff": "Без сравнения",

    // --- вид отображения ---
    "construction.schedule.view.label": "Вид отображения",
    "construction.schedule.view.timeline": "График",
    "construction.schedule.view.table": "Таблица",
    "construction.schedule.timelineTitle": "Лента времени",
    "construction.schedule.timelineHint":
      "График — только визуальное представление; те же данные полностью доступны в виде таблицы.",
    "construction.schedule.timelineScale": "Шкала дат",
    "construction.schedule.todayMarker": "Сегодня",

    // --- риск строки ---
    "construction.schedule.risk.label": "Риск",
    "construction.schedule.risk.overdue": "Срок нарушен",
    "construction.schedule.risk.at_risk": "Под угрозой",
    "construction.schedule.risk.on_track": "По плану",
    "construction.schedule.risk.unknown": "Дат нет",
    "construction.schedule.riskOnly": "Только рискованные строки",
    "construction.schedule.criticalOnly": "Только критический путь",
    "construction.schedule.summary.overdue": "Просрочено",
    "construction.schedule.summary.atRisk": "Под угрозой",
    "construction.schedule.summary.critical": "На критическом пути",

    // --- удаления ---
    "construction.schedule.entry.deleteTitle": "Удаление строки графика",
    "construction.schedule.dependency.deleteTitle": "Удаление зависимости",
    "construction.schedule.milestone.deleteTitle": "Удаление вехи",
  },

  en: {
    // --- working calendar ---
    "construction.schedule.calendar.title": "Working calendars",
    "construction.schedule.calendar.subtitle":
      "Working days, holidays and exceptions used for duration maths",
    "construction.schedule.calendar.createTitle": "New calendar",
    "construction.schedule.calendar.editTitle": "Edit calendar",
    "construction.schedule.calendar.field.code": "Code",
    "construction.schedule.calendar.field.name": "Name",
    "construction.schedule.calendar.field.timezone": "Time zone",
    "construction.schedule.calendar.field.workingDays": "Working weekdays",
    "construction.schedule.calendar.field.isDefault": "Default calendar",
    "construction.schedule.calendar.field.description": "Description",
    "construction.schedule.calendar.emptyTitle": "No calendar yet",
    "construction.schedule.calendar.emptyHint":
      "Without a calendar durations are counted in calendar days, not working days.",

    // --- calendar exception ---
    "construction.schedule.exception.title": "Calendar exception",
    "construction.schedule.exception.addTitle": "Add exception",
    "construction.schedule.exception.field.day": "Date",
    "construction.schedule.exception.field.name": "Name",
    "construction.schedule.exception.field.kind": "Kind",
    "construction.schedule.exception.field.isWorking": "This day is a working day",
    "construction.schedule.exception.field.note": "Note",
    "construction.schedule.exception.hint":
      "«This day is a working day» turns a day off into a working day (for example a make-up Saturday).",

    // --- calendar preview ---
    "construction.schedule.preview.title": "Calendar preview",
    "construction.schedule.preview.subtitle": "Exactly what the duration maths sees",
    "construction.schedule.preview.field.today": "Today",
    "construction.schedule.preview.field.workingDays": "Working weekdays",
    "construction.schedule.preview.field.holidays": "Non-working days",
    "construction.schedule.preview.field.extraWorking": "Extra working days",

    // --- schedule ---
    "construction.schedule.title": "Schedule",
    "construction.schedule.subtitle": "Planned and actual dates of the work",
    "construction.schedule.createTitle": "New schedule",
    "construction.schedule.editTitle": "Edit schedule",
    "construction.schedule.field.name": "Schedule name",
    "construction.schedule.field.status": "Schedule status",
    "construction.schedule.field.calendar": "Working calendar",
    "construction.schedule.field.dataDate": "Data date",
    "construction.schedule.field.notes": "Notes",
    "construction.schedule.field.entryCount": "Entries",
    "construction.schedule.field.activeBaseline": "Active baseline",
    "construction.schedule.hint.dataDate":
      "The data date is the «done up to here» boundary; the forecast runs from it.",
    "construction.schedule.hint.locked":
      "A locked schedule cannot be edited; unlock it first to make changes.",
    "construction.schedule.emptyTitle": "No schedule yet",
    "construction.schedule.emptyHint": "Create a schedule and give the WBS nodes dates.",

    // --- schedule entry ---
    "construction.schedule.entry.title": "Schedule entries",
    "construction.schedule.entry.createTitle": "New entry",
    "construction.schedule.entry.editTitle": "Edit entry",
    "construction.schedule.entry.field.node": "WBS node",
    "construction.schedule.entry.field.nodeCode": "Node code",
    "construction.schedule.entry.field.nodeName": "Node name",
    "construction.schedule.entry.field.plannedStart": "Planned start",
    "construction.schedule.entry.field.plannedEnd": "Planned finish",
    "construction.schedule.entry.field.actualStart": "Actual start",
    "construction.schedule.entry.field.actualEnd": "Actual finish",
    "construction.schedule.entry.field.forecastEnd": "Forecast finish",
    "construction.schedule.entry.field.deadline": "Deadline",
    "construction.schedule.entry.field.durationDays": "Duration (working days)",

    // --- milestone ---
    "construction.schedule.milestone.title": "Milestones",
    "construction.schedule.milestone.subtitle": "The key points of the project",
    "construction.schedule.milestone.createTitle": "New milestone",
    "construction.schedule.milestone.editTitle": "Edit milestone",
    "construction.schedule.milestone.statusTitle": "Change milestone status",
    "construction.schedule.milestone.field.code": "Code",
    "construction.schedule.milestone.field.name": "Name",
    "construction.schedule.milestone.field.description": "Description",
    "construction.schedule.milestone.field.node": "Linked node",
    "construction.schedule.milestone.field.plannedDate": "Planned date",
    "construction.schedule.milestone.field.actualDate": "Actual date",
    "construction.schedule.milestone.field.owner": "Milestone owner",
    "construction.schedule.milestone.field.isCritical": "Critical milestone",
    "construction.schedule.milestone.field.evidence": "Evidence",
    "construction.schedule.milestone.emptyTitle": "No milestones yet",
    "construction.schedule.milestone.emptyHint":
      "Milestones show management where the project actually stands.",

    // --- dependencies ---
    "construction.schedule.dependency.title": "Dependencies",
    "construction.schedule.dependency.subtitle": "Which work follows which",
    "construction.schedule.dependency.createTitle": "New dependency",
    "construction.schedule.dependency.field.predecessor": "Predecessor",
    "construction.schedule.dependency.field.successor": "Successor",
    "construction.schedule.dependency.field.dependencyType": "Dependency type",
    "construction.schedule.dependency.field.lagDays": "Lag (days)",
    "construction.schedule.dependency.field.notes": "Notes",
    "construction.schedule.dependency.hint.lag":
      "The lag may be negative — then the successor starts before the predecessor finishes.",
    "construction.schedule.dependency.emptyTitle": "No dependencies",
    "construction.schedule.dependency.emptyHint":
      "Without dependencies the critical path cannot be computed.",

    // --- baseline ---
    "construction.schedule.baseline.title": "Baselines",
    "construction.schedule.baseline.subtitle": "A frozen copy of the plan to compare against",
    "construction.schedule.baseline.captureTitle": "Capture baseline",
    "construction.schedule.baseline.captureAction": "Capture baseline",
    "construction.schedule.baseline.field.name": "Name",
    "construction.schedule.baseline.field.reason": "Reason",
    "construction.schedule.baseline.field.isActive": "Active",
    "construction.schedule.baseline.field.capturedAt": "Captured at",
    "construction.schedule.baseline.field.capturedBy": "Captured by",
    "construction.schedule.baseline.field.entryCount": "Entries",
    "construction.schedule.baseline.field.supersededAt": "Superseded at",
    "construction.schedule.baseline.hint":
      "A baseline is immutable: today's plan is frozen and from then on only compared against.",
    "construction.schedule.baseline.emptyTitle": "No baseline captured",
    "construction.schedule.baseline.emptyHint":
      "Capture a baseline before the work starts, otherwise there is nothing to measure the slip against.",
    "construction.schedule.baseline.compareTitle": "Compare against the baseline",
    "construction.schedule.baseline.compareAction": "Compare",
    "construction.schedule.baseline.compareOff": "No comparison",

    // --- display mode ---
    "construction.schedule.view.label": "Display mode",
    "construction.schedule.view.timeline": "Timeline",
    "construction.schedule.view.table": "Table",
    "construction.schedule.timelineTitle": "Timeline",
    "construction.schedule.timelineHint":
      "The chart is a visual aid only; the same data is fully available in the table view.",
    "construction.schedule.timelineScale": "Date scale",
    "construction.schedule.todayMarker": "Today",

    // --- row risk ---
    "construction.schedule.risk.label": "Risk",
    "construction.schedule.risk.overdue": "Overdue",
    "construction.schedule.risk.at_risk": "At risk",
    "construction.schedule.risk.on_track": "On track",
    "construction.schedule.risk.unknown": "No dates",
    "construction.schedule.riskOnly": "Only rows at risk",
    "construction.schedule.criticalOnly": "Only the critical path",
    "construction.schedule.summary.overdue": "Overdue",
    "construction.schedule.summary.atRisk": "At risk",
    "construction.schedule.summary.critical": "On the critical path",

    // --- deletions ---
    "construction.schedule.entry.deleteTitle": "Delete schedule entry",
    "construction.schedule.dependency.deleteTitle": "Delete dependency",
    "construction.schedule.milestone.deleteTitle": "Delete milestone",
  },
};
