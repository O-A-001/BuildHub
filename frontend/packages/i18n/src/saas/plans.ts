// Матни КАТАЛОГИ ПЛАНҲО (Phase 11): номи планҳо, ИМКОНИЯТҲО ва давраи ҳисоб.
//
// *** ЧАРО НОМИ ПЛАН ДАР ЛУҒАТ АСТ, ГАРЧАНДЕ BACKEND `Plan.name` ДОРАД ***
// `Plan.name` майдони як забона аст ва аз панели маъмур пур мешавад. Каталоги
// оммавӣ бошад дар се забон дида мешавад. Қоидаи UI ин аст: агар барои
// `plan.code` калиди `saas.plan.<code>` мавҷуд бошад — ҳамон гирифта мешавад;
// вагарна `plan.name`-и сервер. Ҳамин тавр плани нави маъмур ҳам номи худро
// мегирад ва панҷ плани СТАНДАРТӢ дар ҳар се забон дуруст мемонанд.
//
// *** ШАКЛИ КАЛИДИ ИМКОНИЯТ АЗ BACKEND МЕОЯД, НА АЗ МО ***
// `apps/subscriptions/feature_registry.py` калидҳоро аз рӯи ҚОИДА месозад:
// `saas.features.<code>.name` ва `saas.features.<code>.description`. Мо маҳз
// ҳамон шаклро такрор мекунем — дар акси ҳол `name_key`-и сервер ба ҳеҷ
// тарҷума намерасид ва корбар коди хомро медид (§127).
//
// 14 код АЙНАН аз `FEATURE_CODES`-и ҳамон файл гирифта шудаанд, бо ҳамон
// тартиб (аз модулҳои асосӣ ба имкониятҳои платформавӣ).

import type { SaasNamespace } from "./types";

export const plans: SaasNamespace = {
  tg: {
    // --- панҷ плани стандартӣ ---
    "saas.plan.trial": "Санҷишӣ",
    "saas.plan.starter": "Оғозӣ",
    "saas.plan.professional": "Касбӣ",
    "saas.plan.business": "Тиҷоратӣ",
    "saas.plan.enterprise": "Корпоративӣ",

    // --- каталог ---
    "saas.plan.catalogTitle": "Планҳо",
    "saas.plan.catalogSubtitle": "Планро мувофиқи ҳаҷми ширкат интихоб кунед.",
    "saas.plan.current": "Плани ҷорӣ",
    "saas.plan.recommended": "Тавсияшуда",
    "saas.plan.choose": "Интихоб кардан",
    "saas.plan.price": "Нарх",
    "saas.plan.free": "Ройгон",
    "saas.plan.contactSales": "Бо шӯъбаи фурӯш тамос гиред",
    "saas.plan.features": "Имкониятҳо",
    "saas.plan.limits": "Ҳудудҳо",
    "saas.plan.trialDays": "Мӯҳлати санҷишӣ",
    "saas.plan.compare": "Муқоисаи планҳо",
    "saas.plan.archived": "Аз каталог бароварда шуд",
    "saas.plan.notPublic": "Плани шартномавӣ",

    // --- давраи ҳисоб (`BillingPeriod`) ---
    "saas.billingPeriod.monthly": "Моҳона",
    "saas.billingPeriod.annual": "Солона",

    // --- 14 имконияти `feature_registry.FEATURE_CODES` ---
    "saas.features.crm.name": "CRM ва фурӯш",
    "saas.features.crm.description": "Тамосҳо, lead-ҳо, аҳдҳо, тақвим ва қубури фурӯш.",
    "saas.features.construction.name": "Идораи сохтмон",
    "saas.features.construction.description": "WBS, ҷадвал, пешрафт, нуқсонҳо ва ҳисоботи рӯзона.",
    "saas.features.procurement.name": "Таъминот",
    "saas.features.procurement.description": "Дархост, тендер, шартнома ва таъминкунандагон.",
    "saas.features.warehouse.name": "Анбор",
    "saas.features.warehouse.description": "Қабул, ҳаракат, инвентаризатсия ва бақияи мавод.",
    "saas.features.equipment.name": "Техника",
    "saas.features.equipment.description": "Мошинолот, хизматрасонӣ ва соатҳои кор.",
    "saas.features.finance.name": "Молияи лоиҳа",
    "saas.features.finance.description": "Буҷет, харҷ, ҳисобнома, пардохт ва пешбинии пул.",
    "saas.features.workforce.name": "Қувваи корӣ",
    "saas.features.workforce.description": "Кормандон, дастаҳо, ҳозирӣ, корвақт ва рухсатӣ.",
    "saas.features.executive.name": "Маркази идораи роҳбарӣ",
    "saas.features.executive.description": "Нишондиҳандаҳои ширкат, портфел, хавфҳо ва огоҳиномаҳо.",
    "saas.features.customer_portal.name": "Портали муштарӣ",
    "saas.features.customer_portal.description": "Кабинети харидор: шартнома, пардохт ва ҳуҷҷатҳо.",
    "saas.features.public_website.name": "Сомонаи оммавӣ",
    "saas.features.public_website.description": "Каталоги оммавии объектҳо ва саҳифаҳои мазмун.",
    "saas.features.custom_domain.name": "Домейни худӣ",
    "saas.features.custom_domain.description": "Сомонаи оммавӣ дар суроғаи худи ширкат.",
    "saas.features.api_access.name": "Дастрасӣ ба API",
    "saas.features.api_access.description": "Пайвасти системаҳои беруна тавассути API-и платформа.",
    "saas.features.exports.name": "Содироти маълумот",
    "saas.features.exports.description": "Боргирии рӯйхатҳо ва ҳисоботҳо дар CSV ва Excel.",
    "saas.features.advanced_analytics.name": "Таҳлили амиқ",
    "saas.features.advanced_analytics.description": "Тамоюлҳо, муқоисаи давраҳо ва ҳисоботҳои сохташаванда.",
  },

  ru: {
    "saas.plan.trial": "Пробный",
    "saas.plan.starter": "Начальный",
    "saas.plan.professional": "Профессиональный",
    "saas.plan.business": "Бизнес",
    "saas.plan.enterprise": "Корпоративный",

    "saas.plan.catalogTitle": "Планы",
    "saas.plan.catalogSubtitle": "Выберите план по размеру компании.",
    "saas.plan.current": "Текущий план",
    "saas.plan.recommended": "Рекомендуем",
    "saas.plan.choose": "Выбрать",
    "saas.plan.price": "Цена",
    "saas.plan.free": "Бесплатно",
    "saas.plan.contactSales": "Свяжитесь с отделом продаж",
    "saas.plan.features": "Возможности",
    "saas.plan.limits": "Лимиты",
    "saas.plan.trialDays": "Пробный период",
    "saas.plan.compare": "Сравнение планов",
    "saas.plan.archived": "Выведен из каталога",
    "saas.plan.notPublic": "Договорной план",

    "saas.billingPeriod.monthly": "Ежемесячно",
    "saas.billingPeriod.annual": "Ежегодно",

    "saas.features.crm.name": "CRM и продажи",
    "saas.features.crm.description": "Контакты, лиды, сделки, календарь и воронка продаж.",
    "saas.features.construction.name": "Управление стройкой",
    "saas.features.construction.description": "WBS, график, прогресс, дефекты и ежедневные отчёты.",
    "saas.features.procurement.name": "Снабжение",
    "saas.features.procurement.description": "Заявки, тендеры, договоры и поставщики.",
    "saas.features.warehouse.name": "Склад",
    "saas.features.warehouse.description": "Приёмка, перемещение, инвентаризация и остатки материалов.",
    "saas.features.equipment.name": "Техника",
    "saas.features.equipment.description": "Машины и механизмы, обслуживание и моточасы.",
    "saas.features.finance.name": "Финансы проекта",
    "saas.features.finance.description": "Бюджет, затраты, счета, платежи и прогноз денег.",
    "saas.features.workforce.name": "Персонал",
    "saas.features.workforce.description": "Сотрудники, бригады, посещаемость, табели и отпуска.",
    "saas.features.executive.name": "Центр управления",
    "saas.features.executive.description": "Показатели компании, портфель, риски и уведомления.",
    "saas.features.customer_portal.name": "Портал клиента",
    "saas.features.customer_portal.description": "Кабинет покупателя: договор, платежи и документы.",
    "saas.features.public_website.name": "Публичный сайт",
    "saas.features.public_website.description": "Публичный каталог объектов и контентные страницы.",
    "saas.features.custom_domain.name": "Свой домен",
    "saas.features.custom_domain.description": "Публичный сайт на собственном адресе компании.",
    "saas.features.api_access.name": "Доступ к API",
    "saas.features.api_access.description": "Подключение внешних систем через API платформы.",
    "saas.features.exports.name": "Экспорт данных",
    "saas.features.exports.description": "Выгрузка списков и отчётов в CSV и Excel.",
    "saas.features.advanced_analytics.name": "Расширенная аналитика",
    "saas.features.advanced_analytics.description": "Тренды, сравнение периодов и конструктор отчётов.",
  },

  en: {
    "saas.plan.trial": "Trial",
    "saas.plan.starter": "Starter",
    "saas.plan.professional": "Professional",
    "saas.plan.business": "Business",
    "saas.plan.enterprise": "Enterprise",

    "saas.plan.catalogTitle": "Plans",
    "saas.plan.catalogSubtitle": "Pick the plan that matches your company size.",
    "saas.plan.current": "Current plan",
    "saas.plan.recommended": "Recommended",
    "saas.plan.choose": "Choose",
    "saas.plan.price": "Price",
    "saas.plan.free": "Free",
    "saas.plan.contactSales": "Contact sales",
    "saas.plan.features": "Features",
    "saas.plan.limits": "Limits",
    "saas.plan.trialDays": "Trial period",
    "saas.plan.compare": "Compare plans",
    "saas.plan.archived": "Removed from the catalogue",
    "saas.plan.notPublic": "Contract plan",

    "saas.billingPeriod.monthly": "Monthly",
    "saas.billingPeriod.annual": "Annual",

    "saas.features.crm.name": "CRM and sales",
    "saas.features.crm.description": "Contacts, leads, deals, calendar and the sales pipeline.",
    "saas.features.construction.name": "Construction management",
    "saas.features.construction.description": "WBS, schedule, progress, defects and daily reports.",
    "saas.features.procurement.name": "Procurement",
    "saas.features.procurement.description": "Requests, tenders, contracts and suppliers.",
    "saas.features.warehouse.name": "Warehouse",
    "saas.features.warehouse.description": "Receipts, transfers, stocktaking and material balances.",
    "saas.features.equipment.name": "Equipment",
    "saas.features.equipment.description": "Machinery, servicing and operating hours.",
    "saas.features.finance.name": "Project finance",
    "saas.features.finance.description": "Budget, costs, invoices, payments and cash forecast.",
    "saas.features.workforce.name": "Workforce",
    "saas.features.workforce.description": "Workers, teams, attendance, timesheets and leave.",
    "saas.features.executive.name": "Executive control center",
    "saas.features.executive.description": "Company KPIs, portfolio, risks and alerts.",
    "saas.features.customer_portal.name": "Customer portal",
    "saas.features.customer_portal.description": "Buyer cabinet: contract, payments and documents.",
    "saas.features.public_website.name": "Public website",
    "saas.features.public_website.description": "Public unit catalogue and content pages.",
    "saas.features.custom_domain.name": "Custom domain",
    "saas.features.custom_domain.description": "The public site on the company's own address.",
    "saas.features.api_access.name": "API access",
    "saas.features.api_access.description": "Connect external systems through the platform API.",
    "saas.features.exports.name": "Data export",
    "saas.features.exports.description": "Download lists and reports as CSV and Excel.",
    "saas.features.advanced_analytics.name": "Advanced analytics",
    "saas.features.advanced_analytics.description": "Trends, period comparison and a report builder.",
  },
};
