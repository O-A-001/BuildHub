// Матни ҷустуҷӯи умумӣ (Phase 10.9 — §87, §90, §135).
//
// Ҳар навъи натиҷа номи ХУДРО дорад: рӯйхати гурӯҳбандишуда бе сарлавҳа
// маънои надошт — «Tower A» ва «PO-114» дар як рӯйхат ҳамчун ду сатри
// баробар дида мешуданд.
//
// Навъе, ки корбар иҷозат надорад, УМУМАН намеояд ва сарлавҳаи он низ render
// намешавад — бинобар ин ин ҷо ҳеҷ матни «дастрасӣ манъ» нест.

import type { ExecutiveNamespace } from "./types";

export const search: ExecutiveNamespace = {
  tg: {
    "executive.search.label": "Ҷустуҷӯи умумӣ",
    "executive.search.placeholder": "Лоиҳа, объект, шартнома, фармоиш…",
    "executive.search.hint": "На камтар аз ду аломат ворид кунед",
    "executive.search.searching": "Ҷустуҷӯ идома дорад",
    "executive.search.results": "Натиҷаҳои ҷустуҷӯ",
    "executive.search.noResults": "Чизе ёфт нашуд",
    "executive.search.noResultsHint": "Матни дигарро санҷед ё имлоро тафтиш кунед.",
    "executive.search.tooShort": "Матни ҷустуҷӯ хеле кӯтоҳ аст",
    "executive.search.truncated":
      "Рӯйхат бурида шудааст — барои рӯйхати пурра ба саҳифаи домен гузаред.",
    "executive.search.count": "Ёфт шуд",
    "executive.search.close": "Пӯшидани натиҷаҳо",

    "executive.search.type.project": "Лоиҳаҳо",
    "executive.search.type.customer": "Муштариён",
    "executive.search.type.unit": "Объектҳо",
    "executive.search.type.supplier": "Таъминкунандагон",
    "executive.search.type.worker": "Кормандон",
    "executive.search.type.contract": "Шартномаҳо",
    "executive.search.type.po": "Фармоишҳои харид",
    "executive.search.type.invoice": "Ҳисобномаҳо",
    "executive.search.type.risk": "Хатарҳо",
  },

  ru: {
    "executive.search.label": "Общий поиск",
    "executive.search.placeholder": "Проект, объект, договор, заказ…",
    "executive.search.hint": "Введите не менее двух символов",
    "executive.search.searching": "Идёт поиск",
    "executive.search.results": "Результаты поиска",
    "executive.search.noResults": "Ничего не найдено",
    "executive.search.noResultsHint": "Попробуйте другой текст или проверьте написание.",
    "executive.search.tooShort": "Слишком короткий запрос",
    "executive.search.truncated":
      "Список обрезан — за полным перечнем перейдите на страницу домена.",
    "executive.search.count": "Найдено",
    "executive.search.close": "Закрыть результаты",

    "executive.search.type.project": "Проекты",
    "executive.search.type.customer": "Клиенты",
    "executive.search.type.unit": "Объекты",
    "executive.search.type.supplier": "Поставщики",
    "executive.search.type.worker": "Сотрудники",
    "executive.search.type.contract": "Договоры",
    "executive.search.type.po": "Заказы на закупку",
    "executive.search.type.invoice": "Счета",
    "executive.search.type.risk": "Риски",
  },

  en: {
    "executive.search.label": "Global search",
    "executive.search.placeholder": "Project, unit, contract, order…",
    "executive.search.hint": "Type at least two characters",
    "executive.search.searching": "Searching",
    "executive.search.results": "Search results",
    "executive.search.noResults": "Nothing found",
    "executive.search.noResultsHint": "Try a different term or check the spelling.",
    "executive.search.tooShort": "The query is too short",
    "executive.search.truncated":
      "The list is truncated — open the domain page for the full listing.",
    "executive.search.count": "Found",
    "executive.search.close": "Close results",

    "executive.search.type.project": "Projects",
    "executive.search.type.customer": "Customers",
    "executive.search.type.unit": "Units",
    "executive.search.type.supplier": "Suppliers",
    "executive.search.type.worker": "Workers",
    "executive.search.type.contract": "Contracts",
    "executive.search.type.po": "Purchase orders",
    "executive.search.type.invoice": "Invoices",
    "executive.search.type.risk": "Risks",
  },
};
