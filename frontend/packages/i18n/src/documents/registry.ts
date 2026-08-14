// Матни саҳифаи ФЕҲРИСТ — `documents.registry.*` (Phase 13).
//
// *** ДУ МАТНИ ОШКОР, КИ ИН ФАЙЛ МЕБАРАД ***
//
// 1. `indexed_at` — феҳрист аз ҷадвали ҲОСИЛАВӢ хонда мешавад ва он метавонад
//    чанд лаҳза (ҳангоми reindex-и шабона — то як шабонарӯз) ақиб бошад. Матн
//    маҳз ҳаминро мегӯяд ва ҳеҷ ваъдаи «фаврӣ» намедиҳад: корбаре, ки ҳозир
//    ҳуҷҷат бор кард ва онро дар феҳрист намебинад, бояд бифаҳмад, ки ин
//    камбудӣ нест.
//
// 2. «Кушодан дар модул» — маркази ҳуҷҷат саҳифаи детали ХУДРО НАДОРАД. Ин
//    қарори меъморист (детали ҳуҷҷат дар домени он зиндагӣ мекунад) ва матн
//    онро ошкоро мегӯяд, то корбар «саҳифаи ноқис»-ро гумон накунад.

import type { DocumentsNamespace } from "./types";

export const registry: DocumentsNamespace = {
  tg: {
    "documents.registry.title": "Феҳристи ҳуҷҷат",
    "documents.registry.subtitle":
      "Ҳуҷҷатҳои ҳамаи модулҳо дар як рӯйхат. Кушодан ҳамеша дар модули соҳиби ҳуҷҷат мешавад.",
    "documents.registry.tableCaption": "Феҳристи федератсияшудаи ҳуҷҷатҳо",
    "documents.registry.column.kind": "Навъ",
    "documents.registry.column.title": "Сарлавҳа",
    "documents.registry.column.number": "Рақам",
    "documents.registry.column.module": "Модул",
    "documents.registry.column.owner": "Соҳиб",
    "documents.registry.column.date": "Сана",
    "documents.registry.column.status": "Ҳолат",
    "documents.registry.column.confidential": "Махфият",
    "documents.registry.column.link": "Гузариш",
    "documents.registry.confidential": "Махфӣ",
    "documents.registry.notConfidential": "Оддӣ",
    "documents.registry.confidentialHint":
      "Сатри махфӣ иҷозати иловагии навъи худро талаб мекунад.",
    "documents.registry.filter.kind": "Навъи ҳуҷҷат",
    "documents.registry.filter.module": "Модул",
    "documents.registry.filter.dateFrom": "Сана аз",
    "documents.registry.filter.dateTo": "Сана то",
    "documents.registry.filter.confidentialOnly": "Танҳо махфӣ",
    "documents.registry.openInModule": "Кушодан дар модул",
    "documents.registry.noLink": "Истинод дастрас нест",
    "documents.registry.noLinkHint":
      "Шаблони роҳи ин навъ дар сервер нодуруст аст — ба дастгирӣ хабар диҳед.",
    "documents.registry.detailsLiveInModule":
      "Тафсилот, ревизия ва тасдиқ дар худи модул мемонанд: маркази ҳуҷҷат саҳифаи детали алоҳида надорад.",
    "documents.registry.indexedAt": "Индекс навсозӣ шуд",
    "documents.registry.indexNotice":
      "Феҳрист аз индекси ҳосилавӣ хонда мешавад ва метавонад аз ҳуҷҷати аслӣ каме ақиб бошад.",
    "documents.registry.kindsUnavailable":
      "Каталоги навъҳо бор нашуд — филтри навъ дар ин саҳифа кор намекунад.",
    "documents.registry.total": "Ҳамагӣ ҳуҷҷат",
  },

  ru: {
    "documents.registry.title": "Реестр документов",
    "documents.registry.subtitle":
      "Документы всех модулей в одном списке. Открытие всегда происходит в модуле-владельце.",
    "documents.registry.tableCaption": "Федеративный реестр документов",
    "documents.registry.column.kind": "Тип",
    "documents.registry.column.title": "Заголовок",
    "documents.registry.column.number": "Номер",
    "documents.registry.column.module": "Модуль",
    "documents.registry.column.owner": "Владелец",
    "documents.registry.column.date": "Дата",
    "documents.registry.column.status": "Статус",
    "documents.registry.column.confidential": "Конфиденциальность",
    "documents.registry.column.link": "Переход",
    "documents.registry.confidential": "Конфиденциально",
    "documents.registry.notConfidential": "Обычный",
    "documents.registry.confidentialHint":
      "Конфиденциальная строка требует дополнительного разрешения своего типа.",
    "documents.registry.filter.kind": "Тип документа",
    "documents.registry.filter.module": "Модуль",
    "documents.registry.filter.dateFrom": "Дата с",
    "documents.registry.filter.dateTo": "Дата по",
    "documents.registry.filter.confidentialOnly": "Только конфиденциальные",
    "documents.registry.openInModule": "Открыть в модуле",
    "documents.registry.noLink": "Ссылка недоступна",
    "documents.registry.noLinkHint":
      "Шаблон пути для этого типа на сервере некорректен — сообщите в поддержку.",
    "documents.registry.detailsLiveInModule":
      "Детали, ревизии и согласование остаются в самом модуле: у центра документов нет отдельной страницы карточки.",
    "documents.registry.indexedAt": "Индекс обновлён",
    "documents.registry.indexNotice":
      "Реестр читается из производного индекса и может немного отставать от исходного документа.",
    "documents.registry.kindsUnavailable":
      "Каталог типов не загрузился — фильтр по типу на этой странице не работает.",
    "documents.registry.total": "Всего документов",
  },

  en: {
    "documents.registry.title": "Document registry",
    "documents.registry.subtitle":
      "Documents from every module in one list. Opening always happens in the owning module.",
    "documents.registry.tableCaption": "Federated document registry",
    "documents.registry.column.kind": "Type",
    "documents.registry.column.title": "Title",
    "documents.registry.column.number": "Number",
    "documents.registry.column.module": "Module",
    "documents.registry.column.owner": "Owner",
    "documents.registry.column.date": "Date",
    "documents.registry.column.status": "Status",
    "documents.registry.column.confidential": "Confidentiality",
    "documents.registry.column.link": "Go to",
    "documents.registry.confidential": "Confidential",
    "documents.registry.notConfidential": "Standard",
    "documents.registry.confidentialHint":
      "A confidential row requires the extra permission of its own type.",
    "documents.registry.filter.kind": "Document type",
    "documents.registry.filter.module": "Module",
    "documents.registry.filter.dateFrom": "Date from",
    "documents.registry.filter.dateTo": "Date to",
    "documents.registry.filter.confidentialOnly": "Confidential only",
    "documents.registry.openInModule": "Open in module",
    "documents.registry.noLink": "Link unavailable",
    "documents.registry.noLinkHint":
      "The path template for this type is broken on the server — please tell support.",
    "documents.registry.detailsLiveInModule":
      "Details, revisions and approvals stay in the owning module: the document centre has no detail page of its own.",
    "documents.registry.indexedAt": "Index updated",
    "documents.registry.indexNotice":
      "The registry is read from a derived index and can lag slightly behind the source document.",
    "documents.registry.kindsUnavailable":
      "The type catalogue failed to load — the type filter is unavailable on this page.",
    "documents.registry.total": "Documents in total",
  },
};
