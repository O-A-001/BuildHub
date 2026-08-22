// Матнҳои домени "imports" — воридот ВА содироти CRM.
//
// Қоида: калидҳо ҲАМВОР ва бо префикси `crm.imports.`; ҳар се забон бояд
// АЙНАН ҳамон маҷмӯи калидҳоро дошта бошанд (`__tests__/parity.test.ts`).
// Матни хатоҳои `import_*`/`export_*` аллакай дар `crm.errors.*` ҳаст —
// онро такрор накунед.
//
// Калидҳои содирот низ маҳз бо `crm.imports.` сар мешаванд (зерфазои
// `crm.imports.export.*`): тести parity талаб мекунад, ки ҳар калид бо номи
// namespace-и ХУДАШ сар шавад, ва содирот дар ҳамин namespace зиндагӣ мекунад.
//
// *** ЧАРО ҶАДВАЛИ СЕСТУНА, НА СЕ ЛУҒАТИ ҶУДО ***
// Дар се луғати алоҳида калиди фаромӯшшуда дар як забон танҳо ҳангоми иҷрои
// тест маълум мешавад, ва ҳангоми илова кардани сатри нав ҳар се ҷойро дастӣ
// ёфтан лозим меояд. Дар ин ҷадвал parity САХТОРӢ аст: сатри нав ҳатман ҳар се
// тарҷумаро дорад, вагарна TypeScript худаш хато медиҳад. Натиҷа ҳамон
// `CrmNamespace`-и оддист.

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
  // --- саҳифаи воридот ---
  "crm.imports.title": ["Воридоти маълумот", "Импорт данных", "Data import"],
  "crm.imports.subtitle": [
    "Контактҳо ва lead-ҳоро аз файли CSV ё XLSX ворид кунед",
    "Импортируйте контакты и лиды из файла CSV или XLSX",
    "Import contacts and leads from a CSV or XLSX file",
  ],
  "crm.imports.newJob": ["Воридоти нав", "Новый импорт", "New import"],
  "crm.imports.history": ["Таърихи воридот", "История импорта", "Import history"],
  "crm.imports.startOver": ["Аз нав сар кардан", "Начать заново", "Start over"],
  "crm.imports.backToList": ["Ба рӯйхат", "К списку", "Back to the list"],
  "crm.imports.openJob": ["Кушодан", "Открыть", "Open"],
  "crm.imports.empty": ["Ҳанӯз ягон воридот нест", "Импортов пока нет", "No imports yet"],
  "crm.imports.emptyHint": [
    "Файлро бор кунед — сатрҳо пеш аз сабт санҷида мешаванд",
    "Загрузите файл — строки проверяются до записи",
    "Upload a file — rows are validated before anything is saved",
  ],
  "crm.imports.emptyFiltered": [
    "Бо ин филтрҳо воридот ёфт нашуд",
    "По этим фильтрам импортов нет",
    "No imports match these filters",
  ],
  "crm.imports.emptyFilteredHint": [
    "Ҳолат ё доманаро тағйир диҳед — таърих дар ҷояш аст",
    "Измените статус или домен — история никуда не пропала",
    "Change the status or the target — the history is still there",
  ],

  // --- қадамҳо ---
  "crm.imports.step.target": ["Навъи маълумот", "Тип данных", "Data type"],
  "crm.imports.step.file": ["Файл", "Файл", "File"],
  "crm.imports.step.preview": ["Пешнамоиш", "Предпросмотр", "Preview"],
  "crm.imports.step.mapping": ["Харитаи сутунҳо", "Сопоставление колонок", "Column mapping"],
  "crm.imports.step.confirm": ["Тасдиқ", "Подтверждение", "Confirmation"],
  "crm.imports.step.result": ["Натиҷа", "Результат", "Result"],
  "crm.imports.steps": ["Қадамҳои воридот", "Шаги импорта", "Import steps"],
  "crm.imports.currentStep": ["Қадами ҷорӣ", "Текущий шаг", "Current step"],

  // --- интихоби навъ ---
  "crm.imports.target": ["Чиро ворид мекунед", "Что импортируете", "What are you importing"],
  "crm.imports.targetHint": [
    "Ҳар навъ иҷозати ҷудогона дорад ва маҷмӯи сутунҳои худро мехоҳад",
    "Каждый тип требует отдельного разрешения и своего набора колонок",
    "Each type needs its own permission and its own set of columns",
  ],
  "crm.imports.target.contacts": ["Контактҳо", "Контакты", "Contacts"],
  "crm.imports.target.leads": ["Lead-ҳо", "Лиды", "Leads"],

  // --- файл ---
  "crm.imports.file": ["Файли манбаъ", "Исходный файл", "Source file"],
  "crm.imports.chooseFile": ["Файлро интихоб кунед", "Выберите файл", "Choose a file"],
  "crm.imports.fileHint": [
    "CSV ё XLSX; сатри аввал бояд сарлавҳаи сутунҳо бошад",
    "CSV или XLSX; первая строка должна содержать заголовки колонок",
    "CSV or XLSX; the first row must contain the column headers",
  ],
  "crm.imports.fileRequired": ["Аввал файлро интихоб кунед", "Сначала выберите файл", "Choose a file first"],
  "crm.imports.macroNotAllowed": [
    "Файли дорои макро (XLSM/XLSB) қабул намешавад",
    "Файлы с макросами (XLSM/XLSB) не принимаются",
    "Macro-enabled files (XLSM/XLSB) are not accepted",
  ],
  "crm.imports.uploadFile": ["Файлро бор кардан", "Загрузить файл", "Upload the file"],
  "crm.imports.uploading": ["Файл бор шуда истодааст...", "Файл загружается...", "Uploading the file..."],
  "crm.imports.uploadFailed": ["Файл бор нашуд", "Файл не загружен", "The file was not uploaded"],
  "crm.imports.fileName": ["Номи файл", "Имя файла", "File name"],

  // --- пешнамоиш ---
  "crm.imports.preview": ["Пешнамоиши сатрҳо", "Предпросмотр строк", "Row preview"],
  "crm.imports.previewHint": [
    "Даҳ сатри аввали файл — то ин ҷо ҳеҷ чиз сабт нашудааст",
    "Первые десять строк файла — пока ничего не записано",
    "The first ten rows of the file — nothing has been saved yet",
  ],
  "crm.imports.previewMissing": [
    "Пешнамоиш ҳанӯз ҳисоб нашудааст",
    "Предпросмотр ещё не рассчитан",
    "The preview has not been calculated yet",
  ],
  "crm.imports.totalRows": ["Ҳамагӣ сатр", "Всего строк", "Total rows"],
  "crm.imports.formulaWarning": [
    "Огоҳӣ: қиматҳои бо =, +, - ё @ оғозшаванда",
    "Внимание: значения, начинающиеся с =, +, - или @",
    "Warning: values starting with =, +, - or @",
  ],
  "crm.imports.formulaWarningHint": [
    "Чунин қимат метавонад дар Excel формула шавад; сервер онро безарар мекунад, вале маънои сатрро санҷед",
    "Такое значение может стать формулой в Excel; сервер его обезвреживает, но проверьте смысл строки",
    "Such a value can turn into a formula in Excel; the server neutralises it, but check the row makes sense",
  ],

  // --- харитаи сутунҳо ---
  "crm.imports.mapping": ["Харитаи сутунҳо", "Сопоставление колонок", "Column mapping"],
  "crm.imports.mappingHint": [
    "Барои ҳар сутуни файл майдони мувофиқро интихоб кунед; сутуни лозим набударо холӣ монед",
    "Для каждой колонки файла выберите подходящее поле; ненужную колонку оставьте пустой",
    "Pick a matching field for every column in the file; leave a column empty to skip it",
  ],
  "crm.imports.column": ["Сутуни файл", "Колонка файла", "File column"],
  "crm.imports.field": ["Майдони BuildHub", "Поле BuildHub", "BuildHub field"],
  "crm.imports.fieldSkip": ["— ворид накардан —", "— не импортировать —", "— do not import —"],
  "crm.imports.autoMapped": ["Худкор муайян шуд", "Определено автоматически", "Detected automatically"],
  "crm.imports.resetMapping": [
    "Пешниҳоди серверро баргардонед",
    "Вернуть предложение сервера",
    "Restore the server suggestion",
  ],
  "crm.imports.identityRequired": [
    "Ҳадди ақал як сутуни телефон ё почта ҳатмист",
    "Нужна хотя бы одна колонка с телефоном или почтой",
    "At least one phone or email column is required",
  ],
  "crm.imports.identityRequiredHint": [
    "Бе он на ҷустуҷӯи дубликат ва на пайдо кардани контакти мавҷуда имконпазир аст",
    "Без неё невозможны ни поиск дубликатов, ни привязка к существующему контакту",
    "Without it neither duplicate detection nor matching an existing contact is possible",
  ],
  "crm.imports.duplicateField": [
    "Ин майдон аллакай ба сутуни дигар вобаста шудааст",
    "Это поле уже связано с другой колонкой",
    "This field is already mapped to another column",
  ],
  "crm.imports.overwrite": [
    "Қимати пурраро иваз кардан",
    "Заменять заполненное значение",
    "Overwrite a non-empty value",
  ],
  "crm.imports.overwriteHint": [
    "Танҳо ҳангоми стратегияи «навсозии мавҷуда» кор мекунад",
    "Работает только при стратегии «обновлять существующие»",
    "Only applies with the “update existing” strategy",
  ],
  "crm.imports.mappedColumns": ["Сутунҳои вобасташуда", "Сопоставленные колонки", "Mapped columns"],

  // --- майдонҳои контакт ---
  "crm.imports.field.first_name": ["Ном", "Имя", "First name"],
  "crm.imports.field.last_name": ["Насаб", "Фамилия", "Last name"],
  "crm.imports.field.middle_name": ["Номи падар", "Отчество", "Middle name"],
  "crm.imports.field.organization_name": ["Номи ташкилот", "Название организации", "Organisation name"],
  "crm.imports.field.contact_type": ["Навъи контакт", "Тип контакта", "Contact type"],
  "crm.imports.field.primary_phone": ["Телефони асосӣ", "Основной телефон", "Primary phone"],
  "crm.imports.field.secondary_phone": ["Телефони иловагӣ", "Дополнительный телефон", "Secondary phone"],
  "crm.imports.field.email": ["Почтаи электронӣ", "Электронная почта", "Email"],
  "crm.imports.field.preferred_language": ["Забони муошират", "Язык общения", "Preferred language"],
  "crm.imports.field.tax_id": ["РМА", "ИНН", "Tax ID"],
  "crm.imports.field.registration_number": ["Рақами бақайдгирӣ", "Регистрационный номер", "Registration number"],
  "crm.imports.field.country": ["Кишвар", "Страна", "Country"],
  "crm.imports.field.region": ["Вилоят", "Область", "Region"],
  "crm.imports.field.city": ["Шаҳр", "Город", "City"],
  "crm.imports.field.district": ["Ноҳия", "Район", "District"],
  "crm.imports.field.address": ["Суроға", "Адрес", "Address"],
  "crm.imports.field.notes": ["Эзоҳ", "Заметки", "Notes"],

  // --- майдонҳои lead ---
  "crm.imports.field.title": ["Номи lead", "Название лида", "Lead title"],
  "crm.imports.field.contact_first_name": ["Номи контакт", "Имя контакта", "Contact first name"],
  "crm.imports.field.contact_last_name": ["Насаби контакт", "Фамилия контакта", "Contact last name"],
  "crm.imports.field.contact_middle_name": ["Номи падари контакт", "Отчество контакта", "Contact middle name"],
  "crm.imports.field.contact_organization_name": [
    "Ташкилоти контакт",
    "Организация контакта",
    "Contact organisation",
  ],
  "crm.imports.field.contact_phone": ["Телефони контакт", "Телефон контакта", "Contact phone"],
  "crm.imports.field.contact_email": ["Почтаи контакт", "Почта контакта", "Contact email"],
  "crm.imports.field.source": ["Манбаъ", "Источник", "Source"],
  "crm.imports.field.source_detail": ["Тавзеҳи манбаъ", "Уточнение источника", "Source detail"],
  "crm.imports.field.campaign_reference": ["Кампания", "Кампания", "Campaign"],
  "crm.imports.field.assigned_to": ["Масъул", "Ответственный", "Assignee"],
  "crm.imports.field.temperature": ["Ҳарорат", "Температура", "Temperature"],
  "crm.imports.field.priority": ["Афзалият", "Приоритет", "Priority"],
  "crm.imports.field.purchase_timeline": ["Мӯҳлати харид", "Срок покупки", "Purchase timeline"],
  "crm.imports.field.financing_type": ["Навъи маблағгузорӣ", "Тип финансирования", "Financing type"],
  "crm.imports.field.currency": ["Асъор", "Валюта", "Currency"],
  "crm.imports.field.estimated_budget_min": ["Буҷет, аз", "Бюджет, от", "Budget from"],
  "crm.imports.field.estimated_budget_max": ["Буҷет, то", "Бюджет, до", "Budget to"],
  "crm.imports.field.preferred_location": ["Ҷойгиршавии дилхоҳ", "Желаемое расположение", "Preferred location"],
  "crm.imports.field.preferred_area_min": ["Масоҳат, аз", "Площадь, от", "Area from"],
  "crm.imports.field.preferred_area_max": ["Масоҳат, то", "Площадь, до", "Area to"],
  "crm.imports.field.preferred_price_min": ["Нарх, аз", "Цена, от", "Price from"],
  "crm.imports.field.preferred_price_max": ["Нарх, то", "Цена, до", "Price to"],
  "crm.imports.field.preferred_rooms_min": ["Ҳуҷраҳо, аз", "Комнат, от", "Rooms from"],
  "crm.imports.field.preferred_rooms_max": ["Ҳуҷраҳо, то", "Комнат, до", "Rooms to"],
  "crm.imports.field.preferred_floor_min": ["Ошёна, аз", "Этаж, от", "Floor from"],
  "crm.imports.field.preferred_floor_max": ["Ошёна, то", "Этаж, до", "Floor to"],

  // --- дубликатҳо ---
  "crm.imports.duplicates": ["Дубликатҳо", "Дубликаты", "Duplicates"],
  "crm.imports.duplicatesHint": [
    "Муқоиса аз рӯи телефон ва почтаи нормализатсияшуда",
    "Сравнение по нормализованному телефону и почте",
    "Matching uses the normalised phone and email",
  ],
  "crm.imports.existingMatches": [
    "Ба контакти мавҷуда мувофиқ",
    "Совпадают с существующим контактом",
    "Match an existing contact",
  ],
  "crm.imports.inFileDuplicates": [
    "Такрор дар дохили худи файл",
    "Повторы внутри самого файла",
    "Repeated inside the file itself",
  ],
  "crm.imports.duplicatesNotAnalyzed": [
    "Таҳлил гузаронида нашуд: сутуни шиносоӣ вобаста нашудааст",
    "Анализ не выполнен: не сопоставлена колонка идентификации",
    "Not analysed: no identity column has been mapped",
  ],
  "crm.imports.duplicateSamples": ["Намунаҳо", "Примеры", "Samples"],
  "crm.imports.duplicateRow": ["Сатр", "Строка", "Row"],
  "crm.imports.strategy": ["Ҳангоми дубликат чӣ кунем", "Что делать с дубликатами", "What to do with duplicates"],
  "crm.imports.strategy.skip": ["Гузаштан", "Пропустить", "Skip"],
  "crm.imports.strategy.skipHint": [
    "Сатр гузаронида мешавад, контакти мавҷуда даст намехӯрад",
    "Строка пропускается, существующий контакт не меняется",
    "The row is skipped and the existing contact is left untouched",
  ],
  "crm.imports.strategy.update_existing": ["Навсозии мавҷуда", "Обновить существующие", "Update existing"],
  "crm.imports.strategy.update_existingHint": [
    "Майдонҳои холии контакти мавҷуда пур мешаванд",
    "Пустые поля существующего контакта заполняются",
    "Empty fields of the existing contact get filled in",
  ],
  "crm.imports.strategy.merge": ["Муттаҳид кардан", "Объединить", "Merge"],
  "crm.imports.strategy.mergeHint": [
    "Телефон ва почтаи нав ба контакти мавҷуда илова мешаванд",
    "Новые телефон и почта добавляются к существующему контакту",
    "New phones and emails are added to the existing contact",
  ],
  "crm.imports.strategy.error": ["Хато додан", "Считать ошибкой", "Treat as an error"],
  "crm.imports.strategy.errorHint": [
    "Сатр ба ҳисоботи хатоҳо меафтад ва сабт намешавад",
    "Строка попадёт в отчёт об ошибках и не будет записана",
    "The row goes to the error report and is not saved",
  ],

  // --- тасдиқ ва бекоркунӣ ---
  "crm.imports.confirm": ["Воридотро оғоз кардан", "Запустить импорт", "Start the import"],
  "crm.imports.confirmTitle": ["Воридотро оғоз мекунед?", "Запустить импорт?", "Start the import?"],
  "crm.imports.confirmHint": [
    "Пас аз оғоз сатрҳо сабт мешаванд ва бекоркунӣ дигар имконнопазир аст",
    "После запуска строки будут записаны, отмена станет невозможна",
    "Once started, rows are written and the job can no longer be cancelled",
  ],
  "crm.imports.confirming": ["Оғоз шуда истодааст...", "Запускается...", "Starting..."],
  "crm.imports.cancelJob": ["Бекор кардани воридот", "Отменить импорт", "Cancel the import"],
  "crm.imports.cancelJobTitle": ["Воридотро бекор мекунед?", "Отменить импорт?", "Cancel the import?"],
  "crm.imports.cancelJobHint": [
    "Бекоркунӣ танҳо то оғози коркард имконпазир аст",
    "Отмена возможна только до начала обработки",
    "Cancelling is only possible before processing starts",
  ],

  // --- пешрафт ва натиҷа ---
  "crm.imports.progress": ["Пешрафт", "Прогресс", "Progress"],
  "crm.imports.processedRows": ["Коркардшуда", "Обработано", "Processed"],
  "crm.imports.refreshStatus": ["Ҳолатро нав кардан", "Обновить статус", "Refresh the status"],
  "crm.imports.autoRefresh": [
    "Ҳолат худкор нав мешавад",
    "Статус обновляется автоматически",
    "The status refreshes automatically",
  ],
  "crm.imports.result": ["Натиҷаи воридот", "Результат импорта", "Import result"],
  "crm.imports.createdRows": ["Сохта шуд", "Создано", "Created"],
  "crm.imports.updatedRows": ["Навсозӣ шуд", "Обновлено", "Updated"],
  "crm.imports.skippedRows": ["Гузаронида шуд", "Пропущено", "Skipped"],
  "crm.imports.failedRows": ["Ноком", "С ошибкой", "Failed"],
  "crm.imports.errorsFile": ["Файли хатоҳо", "Файл ошибок", "Error file"],
  "crm.imports.downloadErrors": ["Хатоҳоро боргирӣ кардан", "Скачать ошибки", "Download the errors"],
  "crm.imports.noErrorsFile": [
    "Файли хатоҳо вуҷуд надорад",
    "Файла ошибок нет",
    "There is no error file",
  ],
  "crm.imports.errorNote": ["Сабаби нокомӣ", "Причина сбоя", "Failure reason"],

  // --- ҳолатҳо ---
  "crm.imports.status": ["Ҳолат", "Статус", "Status"],
  "crm.imports.status.uploaded": ["Бор шуд", "Загружен", "Uploaded"],
  "crm.imports.status.validating": ["Дар санҷиш", "Проверяется", "Validating"],
  "crm.imports.status.ready": ["Тайёр ба оғоз", "Готов к запуску", "Ready to start"],
  "crm.imports.status.processing": ["Дар коркард", "Обрабатывается", "Processing"],
  "crm.imports.status.completed": ["Анҷом ёфт", "Завершён", "Completed"],
  "crm.imports.status.completed_with_errors": [
    "Анҷом ёфт бо хато",
    "Завершён с ошибками",
    "Completed with errors",
  ],
  "crm.imports.status.failed": ["Ноком шуд", "Не удался", "Failed"],
  "crm.imports.status.cancelled": ["Бекор шуд", "Отменён", "Cancelled"],
  "crm.imports.status.expired": ["Мӯҳлаташ гузашт", "Просрочен", "Expired"],

  // --- содирот ---
  "crm.imports.export.title": ["Содироти маълумот", "Экспорт данных", "Data export"],
  "crm.imports.export.subtitle": [
    "Файл дар замина сохта мешавад ва баъд бо истиноди хусусӣ боргирӣ мешавад",
    "Файл готовится в фоне, затем скачивается по приватной ссылке",
    "The file is prepared in the background and then downloaded via a private link",
  ],
  "crm.imports.export.create": ["Содиротро оғоз кардан", "Запустить экспорт", "Start the export"],
  "crm.imports.export.creating": ["Оғоз шуда истодааст...", "Запускается...", "Starting..."],
  "crm.imports.export.history": ["Содиротҳои ман", "Мои экспорты", "My exports"],
  "crm.imports.export.historyHint": [
    "Танҳо содиротҳои худи шумо намоёнанд",
    "Видны только ваши собственные экспорты",
    "Only your own exports are visible",
  ],
  "crm.imports.export.empty": ["Ҳанӯз ягон содирот нест", "Экспортов пока нет", "No exports yet"],
  "crm.imports.export.emptyHint": [
    "Домен ва форматро интихоб кунед ва содиротро оғоз кунед",
    "Выберите домен и формат и запустите экспорт",
    "Choose a domain and a format, then start the export",
  ],
  "crm.imports.export.emptyFiltered": [
    "Бо ин филтрҳо содирот ёфт нашуд",
    "По этим фильтрам экспортов нет",
    "No exports match these filters",
  ],
  "crm.imports.export.emptyFilteredHint": [
    "Ҳолат ё доманаро тағйир диҳед — таърих дар ҷояш аст",
    "Измените статус или домен — история никуда не пропала",
    "Change the status or the target — the history is still there",
  ],
  "crm.imports.export.target": ["Чиро содир мекунед", "Что экспортируете", "What are you exporting"],
  "crm.imports.export.target.contacts": ["Контактҳо", "Контакты", "Contacts"],
  "crm.imports.export.target.leads": ["Lead-ҳо", "Лиды", "Leads"],
  "crm.imports.export.target.opportunities": ["Аҳдҳо", "Сделки", "Opportunities"],
  "crm.imports.export.target.activities": ["Фаъолиятҳо", "Активности", "Activities"],
  "crm.imports.export.target.showings": ["Намоишҳо", "Показы", "Showings"],
  "crm.imports.export.target.reservations": ["Бандҳо", "Брони", "Reservations"],
  "crm.imports.export.format": ["Формат", "Формат", "Format"],
  "crm.imports.export.format.csv": ["CSV", "CSV", "CSV"],
  "crm.imports.export.format.xlsx": ["XLSX", "XLSX", "XLSX"],
  "crm.imports.export.filters": ["Филтрҳо", "Фильтры", "Filters"],
  "crm.imports.export.filtersHint": [
    "Ҳамон филтрҳое, ки дар рӯйхати ҳамин домен кор мекунанд",
    "Те же фильтры, что работают в списке этого домена",
    "The same filters that work on that domain's list page",
  ],
  "crm.imports.export.filterKey": ["Ном", "Имя", "Name"],
  "crm.imports.export.filterValue": ["Қимат", "Значение", "Value"],
  "crm.imports.export.addFilter": ["Филтр илова кардан", "Добавить фильтр", "Add a filter"],
  "crm.imports.export.removeFilter": ["Филтрро хориҷ кардан", "Убрать фильтр", "Remove the filter"],
  "crm.imports.export.noFilters": ["Ҳамаи сатрҳо", "Все строки", "All rows"],
  "crm.imports.export.allowedFilters": [
    "Филтрҳои иҷозатдодашуда барои ин домен",
    "Допустимые фильтры для этого домена",
    "Filters allowed for this domain",
  ],
  "crm.imports.export.fromCurrentView": [
    "Филтрҳо аз суроғаи саҳифа гирифта шуданд",
    "Фильтры взяты из адреса страницы",
    "The filters were taken from the page address",
  ],
  "crm.imports.export.columns": ["Сутунҳои файл", "Колонки файла", "File columns"],
  "crm.imports.export.columnsHint": [
    "Маҷмӯи сутунҳоро сервер аз рӯи иҷозатҳои шумо муайян мекунад",
    "Набор колонок определяет сервер по вашим разрешениям",
    "The server decides the column set from your permissions",
  ],
  "crm.imports.export.sensitiveHidden": [
    "Бе иҷозати «маълумоти ҳассос» телефон ва почта ниқоб мешаванд",
    "Без разрешения на чувствительные данные телефон и почта маскируются",
    "Without the sensitive-data permission phones and emails are masked",
  ],
  "crm.imports.export.privateHidden": [
    "Фаъолияти хусусӣ бе иҷозати мувофиқ ба файл намеафтад",
    "Приватные активности без нужного разрешения в файл не попадут",
    "Private activities are omitted without the matching permission",
  ],
  "crm.imports.export.rows": ["Сатрҳо", "Строки", "Rows"],
  "crm.imports.export.fileName": ["Файл", "Файл", "File"],
  "crm.imports.export.fileSize": ["Ҳаҷм", "Размер", "Size"],
  "crm.imports.export.expiresAt": ["Мӯҳлат то", "Действует до", "Available until"],
  "crm.imports.export.expiredHint": [
    "Мӯҳлат гузашт — файл нест карда шуд, содиротро такрор кунед",
    "Срок истёк — файл удалён, повторите экспорт",
    "The link has expired — the file was removed, run the export again",
  ],
  "crm.imports.export.notReadyHint": [
    "Файл ҳанӯз тайёр нест — каме интизор шавед",
    "Файл ещё не готов — немного подождите",
    "The file is not ready yet — please wait a moment",
  ],
  "crm.imports.export.download": ["Боргирӣ", "Скачать", "Download"],
  "crm.imports.export.downloading": ["Истинод омода мешавад...", "Готовится ссылка...", "Preparing the link..."],
  "crm.imports.export.privateFileHint": [
    "Истинод кӯтоҳумр ва шахсист — онро нафиристед",
    "Ссылка короткоживущая и персональная — не пересылайте её",
    "The link is short-lived and personal — do not forward it",
  ],
  "crm.imports.export.status": ["Ҳолат", "Статус", "Status"],
  "crm.imports.export.status.pending": ["Дар навбат", "В очереди", "Queued"],
  "crm.imports.export.status.processing": ["Дар коркард", "Обрабатывается", "Processing"],
  "crm.imports.export.status.completed": ["Тайёр", "Готов", "Ready"],
  "crm.imports.export.status.failed": ["Ноком шуд", "Не удался", "Failed"],
  "crm.imports.export.status.expired": ["Мӯҳлаташ гузашт", "Просрочен", "Expired"],
};

export const imports: CrmNamespace = byLocale(ENTRIES);
