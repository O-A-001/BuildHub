// Номи 12 ДОИРАи калиди API + номи модулҳои гурӯҳбандӣ (Phase 12).
//
// Калидҳо аз `scope_registry._read`/`_write` меоянд:
// `integrations.scopes.<code>.name` ва `…​.description`. Ин ҷо ҲАРДУ ҳастанд —
// фарқ аз каталоги рӯйдодҳо, ки танҳо `name` дорад: доираҳо ҳамагӣ 12-таанд ва
// маҳз тавсиф ба маъмур мегӯяд, ки калид ЧӢ хонда метавонад. Ин ҷумлаи дуюм
// дар экрани сохтани калид қарори бехатарӣ мегирад, на ороиш аст.

import type { IntegrationsNamespace } from "./types";

export const scopes: IntegrationsNamespace = {
  tg: {
    "integrations.scopes.projects.read.name": "Лоиҳаҳо — хондан",
    "integrations.scopes.projects.read.description":
      "Рӯйхат ва тафсилоти лоиҳаҳо, бе ҳуқуқи тағйир.",
    "integrations.scopes.properties.read.name": "Объектҳо — хондан",
    "integrations.scopes.properties.read.description":
      "Бино, блок ва хонаҳо: ҳолат, масоҳат ва нарх.",
    "integrations.scopes.crm.read.name": "CRM — хондан",
    "integrations.scopes.crm.read.description":
      "Лидҳо, аҳдҳо ва тамосҳо — танҳо хониш.",
    "integrations.scopes.crm.write.name": "CRM — навиштан",
    "integrations.scopes.crm.write.description":
      "Сохтани лид аз сайт ё системаи беруна. Маълумотро ТАҒЙИР медиҳад.",
    "integrations.scopes.construction.read.name": "Сохтмон — хондан",
    "integrations.scopes.construction.read.description":
      "Вазифаҳо ва пешрафти иҷрои корҳо.",
    "integrations.scopes.procurement.read.name": "Таъминот — хондан",
    "integrations.scopes.procurement.read.description":
      "Фармоишҳои харид ва таъминкунандагон.",
    "integrations.scopes.warehouse.read.name": "Анбор — хондан",
    "integrations.scopes.warehouse.read.description": "Бақияи захира ва ҳаракати маводд.",
    "integrations.scopes.finance.read.name": "Молия — хондан",
    "integrations.scopes.finance.read.description": "Ҳисобномаҳо ва пардохтҳо.",
    "integrations.scopes.workforce.read.name": "Кадрҳо — хондан",
    "integrations.scopes.workforce.read.description": "Кормандон ва ҳозирӣ дар объект.",
    "integrations.scopes.customers.read.name": "Муштариён — хондан",
    "integrations.scopes.customers.read.description": "Профили муштариёни портал.",
    "integrations.scopes.webhooks.read.name": "Webhook — хондан",
    "integrations.scopes.webhooks.read.description":
      "Дидани танзимоти webhook-ҳо аз системаи беруна.",
    "integrations.scopes.webhooks.manage.name": "Webhook — идора",
    "integrations.scopes.webhooks.manage.description":
      "Тағйири обуна ва суроғаи webhook. Доираи хатари БАЛАНД.",

    "integrations.scopeModule.projects": "Лоиҳаҳо",
    "integrations.scopeModule.properties": "Объектҳо",
    "integrations.scopeModule.crm": "CRM",
    "integrations.scopeModule.construction": "Сохтмон",
    "integrations.scopeModule.procurement": "Таъминот",
    "integrations.scopeModule.warehouse": "Анбор",
    "integrations.scopeModule.finance": "Молия",
    "integrations.scopeModule.workforce": "Кадрҳо",
    "integrations.scopeModule.customers": "Муштариён",
    "integrations.scopeModule.webhooks": "Webhook",
  },

  ru: {
    "integrations.scopes.projects.read.name": "Проекты — чтение",
    "integrations.scopes.projects.read.description":
      "Список и карточки проектов, без права изменения.",
    "integrations.scopes.properties.read.name": "Объекты — чтение",
    "integrations.scopes.properties.read.description":
      "Дома, блоки и квартиры: статус, площадь и цена.",
    "integrations.scopes.crm.read.name": "CRM — чтение",
    "integrations.scopes.crm.read.description": "Лиды, сделки и контакты — только чтение.",
    "integrations.scopes.crm.write.name": "CRM — запись",
    "integrations.scopes.crm.write.description":
      "Создание лида с сайта или из внешней системы. ИЗМЕНЯЕТ данные.",
    "integrations.scopes.construction.read.name": "Строительство — чтение",
    "integrations.scopes.construction.read.description": "Задачи и ход выполнения работ.",
    "integrations.scopes.procurement.read.name": "Закупки — чтение",
    "integrations.scopes.procurement.read.description": "Заказы на закупку и поставщики.",
    "integrations.scopes.warehouse.read.name": "Склад — чтение",
    "integrations.scopes.warehouse.read.description": "Остатки и движение материалов.",
    "integrations.scopes.finance.read.name": "Финансы — чтение",
    "integrations.scopes.finance.read.description": "Счета и платежи.",
    "integrations.scopes.workforce.read.name": "Кадры — чтение",
    "integrations.scopes.workforce.read.description": "Сотрудники и посещаемость объектов.",
    "integrations.scopes.customers.read.name": "Клиенты — чтение",
    "integrations.scopes.customers.read.description": "Профили клиентов портала.",
    "integrations.scopes.webhooks.read.name": "Webhook — чтение",
    "integrations.scopes.webhooks.read.description":
      "Просмотр настроек webhook-ов из внешней системы.",
    "integrations.scopes.webhooks.manage.name": "Webhook — управление",
    "integrations.scopes.webhooks.manage.description":
      "Изменение подписок и адреса webhook. Область ВЫСОКОГО риска.",

    "integrations.scopeModule.projects": "Проекты",
    "integrations.scopeModule.properties": "Объекты",
    "integrations.scopeModule.crm": "CRM",
    "integrations.scopeModule.construction": "Строительство",
    "integrations.scopeModule.procurement": "Закупки",
    "integrations.scopeModule.warehouse": "Склад",
    "integrations.scopeModule.finance": "Финансы",
    "integrations.scopeModule.workforce": "Кадры",
    "integrations.scopeModule.customers": "Клиенты",
    "integrations.scopeModule.webhooks": "Webhook",
  },

  en: {
    "integrations.scopes.projects.read.name": "Projects — read",
    "integrations.scopes.projects.read.description":
      "Project list and details, without the right to change them.",
    "integrations.scopes.properties.read.name": "Properties — read",
    "integrations.scopes.properties.read.description":
      "Buildings, blocks and units: status, area and price.",
    "integrations.scopes.crm.read.name": "CRM — read",
    "integrations.scopes.crm.read.description": "Leads, deals and contacts — read only.",
    "integrations.scopes.crm.write.name": "CRM — write",
    "integrations.scopes.crm.write.description":
      "Create a lead from a website or an external system. CHANGES data.",
    "integrations.scopes.construction.read.name": "Construction — read",
    "integrations.scopes.construction.read.description": "Tasks and work progress.",
    "integrations.scopes.procurement.read.name": "Procurement — read",
    "integrations.scopes.procurement.read.description": "Purchase orders and suppliers.",
    "integrations.scopes.warehouse.read.name": "Warehouse — read",
    "integrations.scopes.warehouse.read.description": "Stock balances and material movements.",
    "integrations.scopes.finance.read.name": "Finance — read",
    "integrations.scopes.finance.read.description": "Invoices and payments.",
    "integrations.scopes.workforce.read.name": "Workforce — read",
    "integrations.scopes.workforce.read.description": "Employees and site attendance.",
    "integrations.scopes.customers.read.name": "Customers — read",
    "integrations.scopes.customers.read.description": "Customer portal profiles.",
    "integrations.scopes.webhooks.read.name": "Webhooks — read",
    "integrations.scopes.webhooks.read.description":
      "View webhook configuration from an external system.",
    "integrations.scopes.webhooks.manage.name": "Webhooks — manage",
    "integrations.scopes.webhooks.manage.description":
      "Change webhook subscriptions and target URL. HIGH risk scope.",

    "integrations.scopeModule.projects": "Projects",
    "integrations.scopeModule.properties": "Properties",
    "integrations.scopeModule.crm": "CRM",
    "integrations.scopeModule.construction": "Construction",
    "integrations.scopeModule.procurement": "Procurement",
    "integrations.scopeModule.warehouse": "Warehouse",
    "integrations.scopeModule.finance": "Finance",
    "integrations.scopeModule.workforce": "Workforce",
    "integrations.scopeModule.customers": "Customers",
    "integrations.scopeModule.webhooks": "Webhooks",
  },
};
