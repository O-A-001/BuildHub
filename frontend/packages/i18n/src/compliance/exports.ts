// Матнҳои СОДИРОТИ МАЪЛУМОТ.
//
// Префиксҳои СОҲИБӢ: `compliance.exports.`, `compliance.exportStatus.`.
//
// *** ЧАРО «ТАНҲО СОДИРОТИ ШУМО» ЯК КАЛИДИ ҶУДО ДОРАД ***
// `DataExportJobViewSet.get_queryset` бе ҳеҷ шарт
// `filter(created_by=self.request.user)` мекунад — ҳатто соҳиби ширкат job-и
// ҳамкорашро намебинад. Рӯйхати бе ин эзоҳ маъмурро водор мекард фикр кунад,
// ки ширкат умуман содирот накардааст.

import type { ComplianceNamespace } from "./types";

export const exports: ComplianceNamespace = {
  tg: {
    "compliance.exports.title": "Содироти маълумот",
    "compliance.exports.description":
      "Архиви ZIP бо файлҳои CSV. Пас аз тайёр шудан онро боргирӣ кардан мумкин аст.",
    "compliance.exports.onlyOwn":
      "Дар ин рӯйхат танҳо содиротҳои ШУМО нишон дода мешаванд — содироти ҳамкорон дида намешавад.",
    "compliance.exports.create": "Содироти нав",
    "compliance.exports.creating": "Сохта истодааст…",
    "compliance.exports.empty": "Ҳанӯз ҳеҷ содирот нест.",
    "compliance.exports.emptyHint":
      "Тугмаи «Содироти нав»-ро пахш кунед, то нусхаи маълумоти худро гиред.",
    "compliance.exports.download": "Боргирӣ",
    "compliance.exports.downloading": "Истинод гирифта истодааст…",
    "compliance.exports.inFlight":
      "Содирот дар кор аст. Пас аз тайёр шудан тугмаи боргирӣ фаъол мешавад.",
    "compliance.exports.notReady": "Ҳанӯз тайёр нест",
    "compliance.exports.expiredHint": "Мӯҳлаташ гузашт — содироти навро созед.",
    "compliance.exports.truncated":
      "Диққат: архив НОПУРРА аст — ҳадди ақал як маҷмӯа ба ҳадди сатр расид ва бурида шуд.",
    "compliance.exports.truncatedDatasets": "Маҷмӯаҳои буридашуда",
    "compliance.exports.column.created": "Сохта шуд",
    "compliance.exports.column.scope": "Доира",
    "compliance.exports.column.status": "Ҳолат",
    "compliance.exports.column.rows": "Сатрҳо",
    "compliance.exports.column.size": "Ҳаҷм",
    "compliance.exports.column.expires": "Мӯҳлат",
    "compliance.exports.column.actions": "Амалҳо",
    "compliance.exports.errorNote": "Ёддошти хато",

    "compliance.exportStatus.pending": "Дар навбат",
    "compliance.exportStatus.processing": "Дар кор",
    "compliance.exportStatus.completed": "Тайёр",
    "compliance.exportStatus.failed": "Ноком",
    "compliance.exportStatus.expired": "Мӯҳлат гузашт",
  },
  ru: {
    "compliance.exports.title": "Экспорт данных",
    "compliance.exports.description":
      "Архив ZIP с файлами CSV. После готовности его можно скачать.",
    "compliance.exports.onlyOwn":
      "В этом списке показаны только ВАШИ экспорты — экспорты коллег не видны.",
    "compliance.exports.create": "Новый экспорт",
    "compliance.exports.creating": "Создаётся…",
    "compliance.exports.empty": "Экспортов пока нет.",
    "compliance.exports.emptyHint":
      "Нажмите «Новый экспорт», чтобы получить копию своих данных.",
    "compliance.exports.download": "Скачать",
    "compliance.exports.downloading": "Получение ссылки…",
    "compliance.exports.inFlight":
      "Экспорт выполняется. После готовности кнопка скачивания станет активной.",
    "compliance.exports.notReady": "Ещё не готов",
    "compliance.exports.expiredHint": "Срок истёк — создайте новый экспорт.",
    "compliance.exports.truncated":
      "Внимание: архив НЕПОЛНЫЙ — как минимум один набор достиг предела строк и был обрезан.",
    "compliance.exports.truncatedDatasets": "Обрезанные наборы",
    "compliance.exports.column.created": "Создан",
    "compliance.exports.column.scope": "Область",
    "compliance.exports.column.status": "Статус",
    "compliance.exports.column.rows": "Строки",
    "compliance.exports.column.size": "Размер",
    "compliance.exports.column.expires": "Срок",
    "compliance.exports.column.actions": "Действия",
    "compliance.exports.errorNote": "Примечание об ошибке",

    "compliance.exportStatus.pending": "В очереди",
    "compliance.exportStatus.processing": "Выполняется",
    "compliance.exportStatus.completed": "Готов",
    "compliance.exportStatus.failed": "Ошибка",
    "compliance.exportStatus.expired": "Срок истёк",
  },
  en: {
    "compliance.exports.title": "Data export",
    "compliance.exports.description":
      "A ZIP archive of CSV files. Once ready, it can be downloaded.",
    "compliance.exports.onlyOwn":
      "This list shows only YOUR exports — exports created by colleagues are not visible.",
    "compliance.exports.create": "New export",
    "compliance.exports.creating": "Creating…",
    "compliance.exports.empty": "No exports yet.",
    "compliance.exports.emptyHint":
      "Press “New export” to get a copy of your data.",
    "compliance.exports.download": "Download",
    "compliance.exports.downloading": "Getting the link…",
    "compliance.exports.inFlight":
      "The export is running. The download button becomes active once it is ready.",
    "compliance.exports.notReady": "Not ready yet",
    "compliance.exports.expiredHint": "It has expired — create a new export.",
    "compliance.exports.truncated":
      "Warning: the archive is INCOMPLETE — at least one dataset hit the row limit and was truncated.",
    "compliance.exports.truncatedDatasets": "Truncated datasets",
    "compliance.exports.column.created": "Created",
    "compliance.exports.column.scope": "Scope",
    "compliance.exports.column.status": "Status",
    "compliance.exports.column.rows": "Rows",
    "compliance.exports.column.size": "Size",
    "compliance.exports.column.expires": "Expires",
    "compliance.exports.column.actions": "Actions",
    "compliance.exports.errorNote": "Error note",

    "compliance.exportStatus.pending": "Queued",
    "compliance.exportStatus.processing": "Running",
    "compliance.exportStatus.completed": "Ready",
    "compliance.exportStatus.failed": "Failed",
    "compliance.exportStatus.expired": "Expired",
  },
};
