// Матни каталоги ҳисоботҳо (Phase 10.9 — §83, §134).
//
// *** ЧАРО НОМИ ҲИСОБОТ ИН ҶО ТАКРОР МЕШАВАД ***
// `ReportSpec.title` дар backend ҳаст, вале он ЯК забон дорад (тоҷикӣ) ва
// ҳамон сатр ба корбари русзабон мерасид. Ном ин ҷо аз рӯи `slug` гирифта
// мешавад — ҳамон қарори `finance.reportSlug`.
//
// *** ЧАРО НОМИ СУТУН НЕСТ ***
// Сутунҳо номи худро аз `executive.field.<майдон>` мегиранд, ки аллакай
// ҳамаи майдонҳои сатри лоиҳаро дорад. Он чи он ҷо нест (масалан `kpi_code`)
// ҳамчун коди мошинӣ дар `<code>` намоиш дода мешавад — он сарлавҳаи файли
// CSV аст ва маҳз ҳамон тавр ба Excel мерасад.

import type { ExecutiveNamespace } from "./types";

export const reports: ExecutiveNamespace = {
  tg: {
    "executive.reports.title": "Ҳисоботҳои роҳбарият",
    "executive.reports.subtitle":
      "Содироти маълумоти хом барои таҳлил. Ҳар боркашӣ дар сабти аудит қайд мешавад.",
    "executive.reports.format": "Формат",
    "executive.reports.columns": "Сутунҳо",
    "executive.reports.download": "Боркашӣ",
    "executive.reports.empty": "Ягон ҳисобот дастрас нест",
    "executive.reports.emptyHint":
      "Ҳар ҳисобот иҷозати домени худро талаб мекунад. Барои дастрасӣ ба маъмури система муроҷиат кунед.",
    "executive.reports.permissionHint":
      "Ҳам каталог ва ҳам боркашӣ иҷозати «executive.export»-ро талаб мекунанд.",
    "executive.reports.auditHint":
      "Дар сабт танҳо номи ҳисобот, формат, шумораи сатр ва филтрҳо мераванд — ҳеҷ мазмуни сатр.",
    "executive.reports.columnsHint":
      "Сутуни ҳассос бе иҷозат умуман нест — на бо қимати холӣ ва на дар сарлавҳа (§134).",
    "executive.reports.filtersHint":
      "Филтрҳои давра ва лоиҳа ба файл ҳамон тавр татбиқ мешаванд, ки дар экран.",
    "executive.reports.noPdf":
      "Формати PDF нест. Барои ҳуҷҷати чопӣ саҳифаи «Баррасии ҳафтагӣ»-ро истифода баред.",

    "executive.reports.format.csv": "CSV",
    "executive.reports.format.xlsx": "Ҷадвали Excel (XLSX)",

    "executive.reports.slug.executive-summary": "Ҷамъбасти роҳбарият",
    "executive.reports.slug.portfolio-review": "Баррасии портфел",
    "executive.reports.slug.project-health": "Саломатии лоиҳаҳо",
    "executive.reports.slug.sales-inventory": "Фурӯш ва фонди объектҳо",
    "executive.reports.slug.finance": "Молия аз рӯи лоиҳа",
    "executive.reports.slug.construction": "Сохтмон ва ҷадвал",
    "executive.reports.slug.risk": "Феҳристи хатар",
    "executive.reports.slug.customer-handover": "Муштариён ва супоридан",
  },

  ru: {
    "executive.reports.title": "Отчёты руководителя",
    "executive.reports.subtitle":
      "Выгрузка сырых данных для анализа. Каждая загрузка фиксируется в журнале аудита.",
    "executive.reports.format": "Формат",
    "executive.reports.columns": "Столбцы",
    "executive.reports.download": "Скачать",
    "executive.reports.empty": "Ни один отчёт не доступен",
    "executive.reports.emptyHint":
      "Каждый отчёт требует своего доменного права. За доступом обратитесь к администратору системы.",
    "executive.reports.permissionHint":
      "И каталог, и загрузка требуют права «executive.export».",
    "executive.reports.auditHint":
      "В журнал попадают только имя отчёта, формат, число строк и фильтры — без содержимого строк.",
    "executive.reports.columnsHint":
      "Чувствительный столбец без права отсутствует полностью — ни пустым значением, ни в заголовке (§134).",
    "executive.reports.filtersHint":
      "Фильтры периода и проекта применяются к файлу так же, как на экране.",
    "executive.reports.noPdf":
      "Формата PDF нет. Для печатного документа используйте страницу «Еженедельный обзор».",

    "executive.reports.format.csv": "CSV",
    "executive.reports.format.xlsx": "Таблица Excel (XLSX)",

    "executive.reports.slug.executive-summary": "Сводка руководителя",
    "executive.reports.slug.portfolio-review": "Обзор портфеля",
    "executive.reports.slug.project-health": "Здоровье проектов",
    "executive.reports.slug.sales-inventory": "Продажи и фонд объектов",
    "executive.reports.slug.finance": "Финансы по проектам",
    "executive.reports.slug.construction": "Строительство и график",
    "executive.reports.slug.risk": "Реестр рисков",
    "executive.reports.slug.customer-handover": "Клиенты и передача",
  },

  en: {
    "executive.reports.title": "Executive reports",
    "executive.reports.subtitle":
      "Raw data export for analysis. Every download is written to the audit log.",
    "executive.reports.format": "Format",
    "executive.reports.columns": "Columns",
    "executive.reports.download": "Download",
    "executive.reports.empty": "No report is available",
    "executive.reports.emptyHint":
      "Every report requires its own domain permission. Ask your system administrator for access.",
    "executive.reports.permissionHint":
      "Both the catalog and the download require the «executive.export» permission.",
    "executive.reports.auditHint":
      "The log stores only the report name, format, row count and filters — never row content.",
    "executive.reports.columnsHint":
      "A sensitive column is absent entirely without the permission — no blank value, not even a header (§134).",
    "executive.reports.filtersHint":
      "Period and project filters apply to the file exactly as they do on screen.",
    "executive.reports.noPdf":
      "There is no PDF format. Use the «Weekly review» page for a printable document.",

    "executive.reports.format.csv": "CSV",
    "executive.reports.format.xlsx": "Excel (XLSX)",

    "executive.reports.slug.executive-summary": "Executive summary",
    "executive.reports.slug.portfolio-review": "Portfolio review",
    "executive.reports.slug.project-health": "Project health",
    "executive.reports.slug.sales-inventory": "Sales and unit inventory",
    "executive.reports.slug.finance": "Finance by project",
    "executive.reports.slug.construction": "Construction and schedule",
    "executive.reports.slug.risk": "Risk register",
    "executive.reports.slug.customer-handover": "Customers and handover",
  },
};
