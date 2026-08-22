// Номи МОДУЛҲОи журнали аудит — сарлавҳаи `<optgroup>`-и интихобкунандаи филтр.
//
// Тартиби намоиш дар backend аст (`ACTION_MODULES`), на ин ҷо: интихобкунанда
// гурӯҳҳоро бо ҳамон тартибе месозад, ки сарҳад медиҳад. Ин ҷо танҳо МАТН аст.
//
// `unknown` гурӯҳи кодҳоест, ки дар реестр нестанд, вале дар пойгоҳ ҳастанд.
// Он ҳатман намоён мемонад: пинҳон кардани чунин сатр маънои пинҳон кардани
// рӯйдоди ВОҚЕИРО дошт.

import type { AuditNamespace } from "./types";

export const auditModules: AuditNamespace = {
  tg: {
    "audit.module.access": "Дастрасӣ ва ҳисобҳо",
    "audit.module.compliance": "Риояи қонун",
    "audit.module.construction": "Сохтмон",
    "audit.module.crm": "CRM",
    "audit.module.equipment": "Таҷҳизот",
    "audit.module.executive": "Идораи роҳбарӣ",
    "audit.module.finance": "Молия",
    "audit.module.integrations": "Интегратсияҳо",
    "audit.module.inventory": "Объектҳо ва лоиҳаҳо",
    "audit.module.platform": "Платформа ва обуна",
    "audit.module.portal": "Портали муштарӣ",
    "audit.module.procurement": "Таъминот",
    "audit.module.public_site": "Сайти оммавӣ",
    "audit.module.system": "Система ва файлҳо",
    "audit.module.unknown": "Амалҳои номаълум",
    "audit.module.warehouse": "Анбор",
    "audit.module.workforce": "Қувваи корӣ",
  },
  ru: {
    "audit.module.access": "Доступ и учётные записи",
    "audit.module.compliance": "Соответствие требованиям",
    "audit.module.construction": "Строительство",
    "audit.module.crm": "CRM",
    "audit.module.equipment": "Оборудование",
    "audit.module.executive": "Руководство",
    "audit.module.finance": "Финансы",
    "audit.module.integrations": "Интеграции",
    "audit.module.inventory": "Объекты и проекты",
    "audit.module.platform": "Платформа и подписка",
    "audit.module.portal": "Клиентский портал",
    "audit.module.procurement": "Закупки",
    "audit.module.public_site": "Публичный сайт",
    "audit.module.system": "Система и файлы",
    "audit.module.unknown": "Неизвестные действия",
    "audit.module.warehouse": "Склад",
    "audit.module.workforce": "Персонал",
  },
  en: {
    "audit.module.access": "Access and accounts",
    "audit.module.compliance": "Compliance",
    "audit.module.construction": "Construction",
    "audit.module.crm": "CRM",
    "audit.module.equipment": "Equipment",
    "audit.module.executive": "Executive",
    "audit.module.finance": "Finance",
    "audit.module.integrations": "Integrations",
    "audit.module.inventory": "Properties and projects",
    "audit.module.platform": "Platform and subscription",
    "audit.module.portal": "Customer portal",
    "audit.module.procurement": "Procurement",
    "audit.module.public_site": "Public site",
    "audit.module.system": "System and files",
    "audit.module.unknown": "Unknown actions",
    "audit.module.warehouse": "Warehouse",
    "audit.module.workforce": "Workforce",
  },
};
