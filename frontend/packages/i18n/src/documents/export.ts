// Матни СОДИРОТи CSV — `documents.export.*` (Phase 13, W3-A).
//
// *** ЧАРО СУТУНҲО ДУ НОМ ДОРАНД ***
// Файли CSV сарлавҳаи МОШИНХОН дорад (`kind`, `title`, `number`…) — қарори
// ошкори `services_export`: файл ба скрипт/1С/Excel-и мураттабшуда меравад ва
// сарлавҳаи ба ЗАБОН вобаста ҳар тарҷумаро ба вайроншавии интегратсия табдил
// медод. Вале ҳамон корбар дар САҲИФА бояд бидонад, ки дар файл чӣ мешавад —
// ва барои ҳамин `documents.export.columns.*` вуҷуд дорад. Ду ном як маънои
// ҷудо доранд: якум қарордоди мошин, дуюм — матни одам.
//
// *** ДУ МАТНИ ОШКОРИ БУРИДАН ***
// `truncatedWarning` — вақте ки мо ВОҚЕАН медонем, ки файл бурида шуд;
// `limitNotice` — огоҳии ПЕШАКӢ, вақте ки сарлавҳаҳо нарасиданд
// (`CORS_EXPOSE_HEADERS` дар танзимот нест) ва мо танҳо аз худи файл хабар
// дорем. Ҳеҷ кадоме «ҳамааш содир шуд»-ро ваъда намедиҳад.

import type { DocumentsNamespace } from "./types";

export const exportText: DocumentsNamespace = {
  tg: {
    "documents.export.action": "Содирот ба CSV",
    "documents.export.title": "Содироти феҳрист",
    "documents.export.hint":
      "Файл ҳамон филтрҳои саҳифаи ҷориро мегирад. Сарлавҳаи CSV кодҳои мошинхон аст, то интегратсияҳо аз тарҷума вобаста набошанд.",
    "documents.export.preparing": "Файл омода мешавад…",
    "documents.export.ready": "Файл омода шуд ва бор карда шуд.",
    "documents.export.rows": "Сатрҳо дар файл",
    "documents.export.total": "Ҳамагӣ мувофиқ",
    "documents.export.rowLimit": "Ҳадди сатр",
    "documents.export.truncatedWarning":
      "Содирот БУРИДА шуд: файл ҳамаи сатрҳои мувофиқро дар бар намегирад.",
    "documents.export.truncatedHint":
      "Филтрро тангтар кунед (навъ, модул ё диапазони сана) ва содиротро такрор кунед. Сатри охирини худи файл низ ҳамин хабарро дорад.",
    "documents.export.limitNotice":
      "Содирот ҳадди сатр дорад. Агар маҷмӯа аз ҳад калон бошад, файл бурида мешавад ва ин дар сатри охирини он навишта мешавад.",
    "documents.export.headersUnavailable":
      "Браузер сарлавҳаҳои хизматии ҷавобро нахонд, бинобар ин рақамҳо аз худи файл гирифта шуданд.",
    "documents.export.throttled":
      "Содирот аз ҳад зиёд дархост шуд. Каме сабр кунед — ҳадди содирот даҳ дархост дар як дақиқа аст.",
    "documents.export.failed": "Содирот иҷро нашуд.",
    "documents.export.columns.kind": "Навъ",
    "documents.export.columns.title": "Сарлавҳа",
    "documents.export.columns.number": "Рақам",
    "documents.export.columns.module": "Модул",
    "documents.export.columns.owner": "Соҳиб",
    "documents.export.columns.document_date": "Сана",
    "documents.export.columns.is_confidential": "Махфият",
    "documents.export.columns.status": "Ҳолат",
    "documents.export.columns.url": "Истинод",
  },

  ru: {
    "documents.export.action": "Экспорт в CSV",
    "documents.export.title": "Экспорт реестра",
    "documents.export.hint":
      "Файл использует те же фильтры, что и текущая страница. Заголовок CSV — машинные коды, чтобы интеграции не зависели от перевода.",
    "documents.export.preparing": "Файл готовится…",
    "documents.export.ready": "Файл готов и загружен.",
    "documents.export.rows": "Строк в файле",
    "documents.export.total": "Всего совпадений",
    "documents.export.rowLimit": "Предел строк",
    "documents.export.truncatedWarning":
      "Экспорт ОБРЕЗАН: файл содержит не все подходящие строки.",
    "documents.export.truncatedHint":
      "Сузьте фильтр (тип, модуль или диапазон дат) и повторите экспорт. Последняя строка самого файла содержит то же сообщение.",
    "documents.export.limitNotice":
      "У экспорта есть предел строк. Если выборка слишком велика, файл будет обрезан, и об этом сообщит его последняя строка.",
    "documents.export.headersUnavailable":
      "Браузер не прочитал служебные заголовки ответа, поэтому числа взяты из самого файла.",
    "documents.export.throttled":
      "Слишком много запросов на экспорт. Подождите немного — лимит экспорта десять запросов в минуту.",
    "documents.export.failed": "Экспорт не выполнен.",
    "documents.export.columns.kind": "Тип",
    "documents.export.columns.title": "Заголовок",
    "documents.export.columns.number": "Номер",
    "documents.export.columns.module": "Модуль",
    "documents.export.columns.owner": "Владелец",
    "documents.export.columns.document_date": "Дата",
    "documents.export.columns.is_confidential": "Конфиденциальность",
    "documents.export.columns.status": "Статус",
    "documents.export.columns.url": "Ссылка",
  },

  en: {
    "documents.export.action": "Export to CSV",
    "documents.export.title": "Registry export",
    "documents.export.hint":
      "The file uses the same filters as the current page. CSV headers are machine codes so integrations do not depend on translation.",
    "documents.export.preparing": "Preparing the file…",
    "documents.export.ready": "The file is ready and has been downloaded.",
    "documents.export.rows": "Rows in the file",
    "documents.export.total": "Matching in total",
    "documents.export.rowLimit": "Row limit",
    "documents.export.truncatedWarning":
      "The export was TRUNCATED: the file does not contain every matching row.",
    "documents.export.truncatedHint":
      "Narrow the filter (type, module or date range) and export again. The last row of the file itself carries the same message.",
    "documents.export.limitNotice":
      "Export has a row limit. If the selection is too large the file is truncated, and its last row says so.",
    "documents.export.headersUnavailable":
      "The browser did not read the response service headers, so the numbers come from the file itself.",
    "documents.export.throttled":
      "Too many export requests. Wait a moment — the export limit is ten requests per minute.",
    "documents.export.failed": "The export did not run.",
    "documents.export.columns.kind": "Type",
    "documents.export.columns.title": "Title",
    "documents.export.columns.number": "Number",
    "documents.export.columns.module": "Module",
    "documents.export.columns.owner": "Owner",
    "documents.export.columns.document_date": "Date",
    "documents.export.columns.is_confidential": "Confidentiality",
    "documents.export.columns.status": "Status",
    "documents.export.columns.url": "Link",
  },
};
