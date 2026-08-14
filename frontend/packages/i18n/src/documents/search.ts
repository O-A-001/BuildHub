// Матни саҳифаи ҶУСТУҶӮ — `documents.search.*` (Phase 13).
//
// *** МУҲИМТАРИН МАТНИ ИН ФАЙЛ ***
// `documents.search.scopeNotice` ошкоро мегӯяд, ки ҷустуҷӯ МЕТАДАННАи ҳуҷҷатро
// мепӯшонад (ном, рақам, номи файл, соҳиб), на мазмуни PDF-ро. Дар лоиҳа
// истихроҷи матн вуҷуд надорад ва `search_vector` маҳз аз ҳамон чор майдон
// сохта мешавад. Ваъдаи «ҷустуҷӯи мазмун» дурӯғ мебуд ва корбар соатҳо
// файлеро меҷуст, ки ҳеҷ гоҳ ёфт намешуд.
//
// Матни дуюми ошкор — `throttled`: сарҳад throttle-и ҶУДО дорад
// (`document_search`) ва 429 бояд паёми фаҳмо гирад, на «хатои номаълум».

import type { DocumentsNamespace } from "./types";

export const search: DocumentsNamespace = {
  tg: {
    "documents.search.title": "Ҷустуҷӯи ҳуҷҷат",
    "documents.search.subtitle": "Ҷустуҷӯ рӯи ҳамаи модулҳо, бо гурӯҳбандии натиҷа.",
    "documents.search.field": "Матни ҷустуҷӯ",
    "documents.search.placeholder": "Ном, рақам ё номи файл",
    "documents.search.scopeNotice":
      "Ҷустуҷӯ ном, рақам, номи файл ва соҳиби ҳуҷҷатро мепӯшонад. Мазмуни дохили файл (PDF, скан) ҷустуҷӯ намешавад.",
    "documents.search.prompt": "Барои оғоз чанд ҳарф нависед",
    "documents.search.promptHint": "Ҷустуҷӯ пас аз таваққуфи кӯтоҳи навиштан оғоз мешавад.",
    "documents.search.resultsCaption": "Натиҷаи ҷустуҷӯи ҳуҷҷат",
    "documents.search.matchedIn": "Мувофиқат дар",
    "documents.search.match.title": "сарлавҳа",
    "documents.search.match.number": "рақам",
    "documents.search.match.filename": "номи файл",
    "documents.search.match.owner": "соҳиб",
    "documents.search.match.none": "матни умумӣ",
    "documents.search.matchHint":
      "Мувофиқат дар мизоҷ ҳисоб мешавад ва танҳо барои роҳнамоӣ аст — тартиби натиҷа аз сервер меояд.",
    "documents.search.groupCount": "натиҷа",
    "documents.search.throttled":
      "Дархостҳои ҷустуҷӯ аз ҳад зиёданд. Каме сабр кунед ва боз кӯшиш кунед — ҳадди ҷустуҷӯ як дақиқаӣ аст.",
    "documents.search.noResultsHint":
      "Имлоро санҷед ё бо рақами ҳуҷҷат кӯшиш кунед — ҷустуҷӯ мазмуни файлро намебинад.",
  },

  ru: {
    "documents.search.title": "Поиск документов",
    "documents.search.subtitle": "Поиск по всем модулям с группировкой результатов.",
    "documents.search.field": "Строка поиска",
    "documents.search.placeholder": "Название, номер или имя файла",
    "documents.search.scopeNotice":
      "Поиск охватывает название, номер, имя файла и владельца документа. Содержимое файла (PDF, скан) не индексируется.",
    "documents.search.prompt": "Введите несколько символов, чтобы начать",
    "documents.search.promptHint": "Поиск запускается после короткой паузы в наборе.",
    "documents.search.resultsCaption": "Результаты поиска документов",
    "documents.search.matchedIn": "Совпадение в поле",
    "documents.search.match.title": "название",
    "documents.search.match.number": "номер",
    "documents.search.match.filename": "имя файла",
    "documents.search.match.owner": "владелец",
    "documents.search.match.none": "общий текст",
    "documents.search.matchHint":
      "Поле совпадения вычисляется на клиенте и служит подсказкой — порядок результатов приходит с сервера.",
    "documents.search.groupCount": "результатов",
    "documents.search.throttled":
      "Слишком много поисковых запросов. Подождите немного и повторите — лимит поиска рассчитан на минуту.",
    "documents.search.noResultsHint":
      "Проверьте написание или попробуйте номер документа — поиск не видит содержимое файла.",
  },

  en: {
    "documents.search.title": "Document search",
    "documents.search.subtitle": "Search across every module, with grouped results.",
    "documents.search.field": "Search text",
    "documents.search.placeholder": "Title, number or file name",
    "documents.search.scopeNotice":
      "Search covers the title, number, file name and owner of a document. File contents (PDF, scans) are not indexed.",
    "documents.search.prompt": "Type a few characters to start",
    "documents.search.promptHint": "The search runs after a short pause in typing.",
    "documents.search.resultsCaption": "Document search results",
    "documents.search.matchedIn": "Matched in",
    "documents.search.match.title": "title",
    "documents.search.match.number": "number",
    "documents.search.match.filename": "file name",
    "documents.search.match.owner": "owner",
    "documents.search.match.none": "general text",
    "documents.search.matchHint":
      "The matched field is computed on the client as a hint — the result order comes from the server.",
    "documents.search.groupCount": "results",
    "documents.search.throttled":
      "Too many search requests. Wait a moment and try again — the search limit is per minute.",
    "documents.search.noResultsHint":
      "Check the spelling or try the document number — search does not see file contents.",
  },
};
