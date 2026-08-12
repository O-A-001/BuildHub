// Саҳифаи асосии консол — метрикаҳои §16.
//
// *** ЧАРО «MRR» ВА «ARR» ТАРҶУМА НАМЕШАВАНД ***
// Ин ду ихтисори САНОАТӢ мебошанд ва дар ҳар се забон ҳамон тавр хонда
// мешаванд. Тарҷумаи «даромади моҳонаи такроршаванда» ҳамчун НОМИ метрика
// сутунро дароз мекард ва оператори платформа (ки бо ин истилоҳ ҳар рӯз кор
// мекунад) онро шинохта наметавонист. Ба ҷои он ҳар кадом ТАВЗЕҲи ҷудо дорад.

import type { PlatformNamespace } from "./types";

export const dashboard: PlatformNamespace = {
  tg: {
    "platform.dashboard.title": "Ҳолати платформа",
    "platform.dashboard.subtitle": "Снапшоти ҷорӣ аз рӯи ҳамаи ширкатҳо",
    "platform.dashboard.generatedAt": "Ҳисоб шуд",

    // --- ширкатҳо ---
    "platform.dashboard.companies.title": "Ширкатҳо",
    "platform.dashboard.companies.total": "Ҳамагӣ",
    "platform.dashboard.companies.active": "Фаъол",
    "platform.dashboard.companies.suspended": "Боздошта",
    "platform.dashboard.companies.pending": "Дар интизор",
    "platform.dashboard.companies.archived": "Дар бойгонӣ",
    "platform.dashboard.companies.new30d": "Ширкатҳои нав (30 рӯз)",

    // --- обунаҳо ---
    "platform.dashboard.subscriptions.title": "Обунаҳо",
    "platform.dashboard.subscriptions.total": "Ҳамагӣ",
    "platform.dashboard.subscriptions.active": "Фаъол",
    "platform.dashboard.subscriptions.trial": "Санҷишӣ",
    "platform.dashboard.subscriptions.pastDue": "Пул наомад",
    "platform.dashboard.subscriptions.gracePeriod": "Давраи имтиёз",
    "platform.dashboard.subscriptions.cancelled": "Бекоршуда",
    "platform.dashboard.subscriptions.expired": "Мӯҳлат гузашт",

    // --- даромад ---
    "platform.dashboard.revenue.title": "Даромад",
    "platform.dashboard.revenue.mrr": "MRR",
    "platform.dashboard.revenue.mrrHint":
      "Даромади моҳонаи такроршаванда. Плани солона ба 12 тақсим мешавад; санҷишӣ ва «пул наомад» дохил намешаванд.",
    "platform.dashboard.revenue.arr": "ARR",
    "platform.dashboard.revenue.arrHint": "MRR × 12 — рақами сервер, бе ҳисоби иловагӣ.",
    "platform.dashboard.revenue.serverComputed":
      "Ҳарду рақам дар сервер ҳисоб мешаванд ва ин ҷо АЙНАН нишон дода мешаванд.",

    // --- истифода ---
    "platform.dashboard.usage.title": "Истифода",
    "platform.dashboard.usage.activeUsers": "Корбарони фаъол",
    "platform.dashboard.usage.activeUsersHint": "Корбарони дорои ақаллан як узвияти фаъол.",
    "platform.dashboard.usage.storage": "Ҳаҷми захира",
  },

  ru: {
    "platform.dashboard.title": "Состояние платформы",
    "platform.dashboard.subtitle": "Текущий снимок по всем компаниям",
    "platform.dashboard.generatedAt": "Рассчитано",

    "platform.dashboard.companies.title": "Компании",
    "platform.dashboard.companies.total": "Всего",
    "platform.dashboard.companies.active": "Активные",
    "platform.dashboard.companies.suspended": "Приостановленные",
    "platform.dashboard.companies.pending": "Ожидают",
    "platform.dashboard.companies.archived": "В архиве",
    "platform.dashboard.companies.new30d": "Новые компании (30 дней)",

    "platform.dashboard.subscriptions.title": "Подписки",
    "platform.dashboard.subscriptions.total": "Всего",
    "platform.dashboard.subscriptions.active": "Активные",
    "platform.dashboard.subscriptions.trial": "Пробные",
    "platform.dashboard.subscriptions.pastDue": "Просроченные",
    "platform.dashboard.subscriptions.gracePeriod": "Льготный период",
    "platform.dashboard.subscriptions.cancelled": "Отменённые",
    "platform.dashboard.subscriptions.expired": "Истёкшие",

    "platform.dashboard.revenue.title": "Выручка",
    "platform.dashboard.revenue.mrr": "MRR",
    "platform.dashboard.revenue.mrrHint":
      "Ежемесячная повторяющаяся выручка. Годовой план делится на 12; пробные и просроченные не учитываются.",
    "platform.dashboard.revenue.arr": "ARR",
    "platform.dashboard.revenue.arrHint": "MRR × 12 — число с сервера, без пересчёта.",
    "platform.dashboard.revenue.serverComputed":
      "Оба числа считаются на сервере и показываются здесь БЕЗ изменений.",

    "platform.dashboard.usage.title": "Использование",
    "platform.dashboard.usage.activeUsers": "Активные пользователи",
    "platform.dashboard.usage.activeUsersHint":
      "Пользователи хотя бы с одним активным членством.",
    "platform.dashboard.usage.storage": "Объём хранилища",
  },

  en: {
    "platform.dashboard.title": "Platform health",
    "platform.dashboard.subtitle": "Current snapshot across all companies",
    "platform.dashboard.generatedAt": "Computed at",

    "platform.dashboard.companies.title": "Companies",
    "platform.dashboard.companies.total": "Total",
    "platform.dashboard.companies.active": "Active",
    "platform.dashboard.companies.suspended": "Suspended",
    "platform.dashboard.companies.pending": "Pending",
    "platform.dashboard.companies.archived": "Archived",
    "platform.dashboard.companies.new30d": "New companies (30 days)",

    "platform.dashboard.subscriptions.title": "Subscriptions",
    "platform.dashboard.subscriptions.total": "Total",
    "platform.dashboard.subscriptions.active": "Active",
    "platform.dashboard.subscriptions.trial": "Trial",
    "platform.dashboard.subscriptions.pastDue": "Past due",
    "platform.dashboard.subscriptions.gracePeriod": "Grace period",
    "platform.dashboard.subscriptions.cancelled": "Cancelled",
    "platform.dashboard.subscriptions.expired": "Expired",

    "platform.dashboard.revenue.title": "Revenue",
    "platform.dashboard.revenue.mrr": "MRR",
    "platform.dashboard.revenue.mrrHint":
      "Monthly recurring revenue. Annual plans are divided by 12; trial and past-due are excluded.",
    "platform.dashboard.revenue.arr": "ARR",
    "platform.dashboard.revenue.arrHint": "MRR × 12 — the server value, never recomputed.",
    "platform.dashboard.revenue.serverComputed":
      "Both figures are computed on the server and shown here EXACTLY as received.",

    "platform.dashboard.usage.title": "Usage",
    "platform.dashboard.usage.activeUsers": "Active users",
    "platform.dashboard.usage.activeUsersHint":
      "Users with at least one active membership.",
    "platform.dashboard.usage.storage": "Storage volume",
  },
};
