// Каталоги ПЛАНҲО дар консоли платформа (11.18) — рӯйхат, муҳаррир, архив ва
// тартиб.
//
// *** ЧАРО НОМИ 14 ИМКОНИЯТ ВА 6 ҲУДУД ИН ҶО ТАКРОР НАМЕШАВАД ***
// Онҳо аллакай дар namespace-и `saas` ҳастанд (`saas.features.<code>.name`,
// `saas.limits.<code>.name`) ва аз ҳамон реестри КОДи backend
// (`feature_registry.py`/`limit_registry.py`) ном мегиранд. `translate()`
// ҳамаи доменҳоро дар ЯК луғат ҷамъ мекунад, бинобар ин консол ҳамон
// калидҳоро мустақим мехонад. Нусхаи дуюм маънои онро медошт, ки саҳифаи
// нархномаи МУШТАРӢ ва муҳаррири ОПЕРАТОР рӯзе як имкониятро ду хел меноманд
// — ва маҳз оператор он вақт плани нодурустро месохт.
//
// Ин файл ду гурӯҳи enum-и ХУДРО дорад:
//   `platform.billingPeriod.*` <- `BillingPeriod`-и `subscriptions/models.py`.
//
// *** ЧАРО «АРХИВ», НА «ҲАЗФ» ***
// Дар backend `DELETE` барои план УМУМАН вуҷуд надорад ва `Plan.delete()`
// хато мепартояд. Матни «Ҳазф кардан» ба оператор амали мавҷуднабударо ваъда
// медод; «Ба бойгонӣ» маҳз он чизест, ки рух медиҳад — обунаҳои мавҷуда
// бетағйир мемонанд.

import type { PlatformNamespace } from "./types";

export const plans: PlatformNamespace = {
  tg: {
    // --- рӯйхат ---
    "platform.plans.title": "Планҳо",
    "platform.plans.subtitle": "Каталоги нархномаи платформа — ҳамаи планҳо, бойгонӣ ҳам",
    "platform.plans.searchLabel": "Ҷустуҷӯ",
    "platform.plans.searchPlaceholder": "Код ё номи план",
    "platform.plans.filter.archived": "Танҳо бойгонӣ",
    "platform.plans.filter.isPublic": "Танҳо оммавӣ",
    "platform.plans.empty": "Ҳоло ягон план нест",

    // --- сутунҳо ---
    "platform.plans.column.code": "Код",
    "platform.plans.column.name": "Ном",
    "platform.plans.column.monthlyPrice": "Нархи моҳона",
    "platform.plans.column.annualPrice": "Нархи солона",
    "platform.plans.column.trialDays": "Рӯзи санҷишӣ",
    "platform.plans.column.visibility": "Намоён",
    "platform.plans.column.state": "Ҳолат",
    "platform.plans.column.features": "Имкониятҳо",
    "platform.plans.column.limits": "Ҳудудҳо",
    "platform.plans.column.sortOrder": "Тартиб",
    "platform.plans.column.activeSubscriptions": "Обунаҳои фаъол",

    // --- нишонаҳои ҳолат ---
    "platform.plans.badge.public": "Оммавӣ",
    "platform.plans.badge.internal": "Дохилӣ",
    "platform.plans.badge.active": "Фаъол",
    "platform.plans.badge.inactive": "Ғайрифаъол",
    "platform.plans.badge.archived": "Дар бойгонӣ",

    // --- амалҳо ---
    "platform.plans.action.create": "План сохтан",
    "platform.plans.action.edit": "Таҳрир",
    "platform.plans.action.archive": "Ба бойгонӣ",
    "platform.plans.action.moveUp": "Ба боло",
    "platform.plans.action.moveDown": "Ба поён",
    "platform.plans.action.saveOrder": "Тартибро нигоҳ доштан",
    "platform.plans.reorder.hint":
      "Тартиб маънои НАМОИШ дорад: каталоги оммавӣ планҳоро маҳз бо ҳамин пайдарпаӣ мекашад.",
    "platform.plans.reorder.success": "Тартиби каталог нав шуд.",
    "platform.plans.reorder.pending": "Тартиб иваз шуд — онро нигоҳ доред.",

    // --- диалоги архив ---
    "platform.plans.archive.title": "Планро ба бойгонӣ бурдан",
    "platform.plans.archive.question": "План аз каталог бароварда мешавад. Тасдиқ мекунед?",
    "platform.plans.archive.notice":
      "Ҳазфи физикӣ вуҷуд НАДОРАД — план дар бойгонӣ мемонад ва баъдтар дида мешавад.",
    "platform.plans.archive.subscriptionsWarning":
      "ДИҚҚАТ: ин план обунаҳои ФАЪОЛ дорад. Онҳо бетағйир кор мекунанд, вале муштарии нав планро дигар интихоб карда наметавонад.",
    "platform.plans.archive.reasonLabel": "Сабаб (ихтиёрӣ)",
    "platform.plans.archive.success": "План ба бойгонӣ бурда шуд.",

    // --- муҳаррир ---
    "platform.plan.new.title": "Плани нав",
    "platform.plan.edit.title": "Таҳрири план",
    "platform.plan.notFound": "Чунин план ёфт нашуд.",
    "platform.plan.backToList": "Ба рӯйхати планҳо",
    "platform.plan.field.code": "Код",
    "platform.plan.field.codeHint":
      "Ҳарф, рақам ва тире. Пас аз сохтан ТАҒЙИР НАМЕЁБАД.",
    "platform.plan.field.codeLocked":
      "Код пас аз сохтан тағйирнопазир аст: обунаҳо ва ҳисобномаҳо нусхаи онро нигоҳ медоранд.",
    "platform.plan.field.name": "Ном",
    "platform.plan.field.description": "Тавсиф",
    "platform.plan.field.billingPeriod": "Давраи ҳисоб",
    "platform.plan.field.monthlyPrice": "Нархи моҳона",
    "platform.plan.field.annualPrice": "Нархи солона",
    "platform.plan.field.currency": "Асъор",
    "platform.plan.field.trialDays": "Рӯзҳои санҷишӣ",
    "platform.plan.field.isPublic": "Дар каталоги оммавӣ намоён",
    "platform.plan.field.isActive": "Фаъол",
    "platform.plan.field.sortOrder": "Тартиб",
    "platform.plan.section.pricing": "Нарх ва давра",
    "platform.plan.section.entitlements": "Имкониятҳо",
    "platform.plan.section.entitlementsHint":
      "Танҳо имкониятҳои қайдшуда ба ширкат дода мешаванд. Рӯйхат аз реестри код меояд.",
    "platform.plan.section.limits": "Ҳудудҳо",
    "platform.plan.section.limitsHint":
      "Майдони холӣ маънои БЕМАҲДУДИЯТ дорад. Сифр маънои «тамоман манъ» — ин ду ҳолати ҶУДОанд.",
    "platform.plan.limit.unlimited": "Бемаҳдудият",
    "platform.plan.limit.valueLabel": "Ҳад",
    "platform.plan.action.save": "Нигоҳ доштан",
    "platform.plan.action.create": "Сохтан",
    "platform.plan.created": "План сохта шуд.",
    "platform.plan.updated": "План нав шуд.",
    "platform.plan.error.codeRequired": "Коди план ҳатмист.",
    "platform.plan.error.nameRequired": "Номи план ҳатмист.",

    // --- enum: давраи ҳисоб ---
    "platform.billingPeriod.monthly": "Моҳона",
    "platform.billingPeriod.annual": "Солона",
  },

  ru: {
    "platform.plans.title": "Планы",
    "platform.plans.subtitle": "Каталог тарифов платформы — все планы, включая архив",
    "platform.plans.searchLabel": "Поиск",
    "platform.plans.searchPlaceholder": "Код или название плана",
    "platform.plans.filter.archived": "Только архив",
    "platform.plans.filter.isPublic": "Только публичные",
    "platform.plans.empty": "Планов пока нет",

    "platform.plans.column.code": "Код",
    "platform.plans.column.name": "Название",
    "platform.plans.column.monthlyPrice": "Цена в месяц",
    "platform.plans.column.annualPrice": "Цена в год",
    "platform.plans.column.trialDays": "Пробных дней",
    "platform.plans.column.visibility": "Видимость",
    "platform.plans.column.state": "Состояние",
    "platform.plans.column.features": "Возможности",
    "platform.plans.column.limits": "Лимиты",
    "platform.plans.column.sortOrder": "Порядок",
    "platform.plans.column.activeSubscriptions": "Активные подписки",

    "platform.plans.badge.public": "Публичный",
    "platform.plans.badge.internal": "Внутренний",
    "platform.plans.badge.active": "Активен",
    "platform.plans.badge.inactive": "Неактивен",
    "platform.plans.badge.archived": "В архиве",

    "platform.plans.action.create": "Создать план",
    "platform.plans.action.edit": "Редактировать",
    "platform.plans.action.archive": "В архив",
    "platform.plans.action.moveUp": "Выше",
    "platform.plans.action.moveDown": "Ниже",
    "platform.plans.action.saveOrder": "Сохранить порядок",
    "platform.plans.reorder.hint":
      "Порядок влияет на ОТОБРАЖЕНИЕ: публичный каталог показывает планы именно в этой последовательности.",
    "platform.plans.reorder.success": "Порядок каталога обновлён.",
    "platform.plans.reorder.pending": "Порядок изменён — сохраните его.",

    "platform.plans.archive.title": "Отправить план в архив",
    "platform.plans.archive.question": "План будет убран из каталога. Подтверждаете?",
    "platform.plans.archive.notice":
      "Физического удаления НЕТ — план остаётся в архиве и его можно посмотреть позже.",
    "platform.plans.archive.subscriptionsWarning":
      "ВНИМАНИЕ: у плана есть АКТИВНЫЕ подписки. Они продолжат работать, но новый клиент выбрать план уже не сможет.",
    "platform.plans.archive.reasonLabel": "Причина (необязательно)",
    "platform.plans.archive.success": "План отправлен в архив.",

    "platform.plan.new.title": "Новый план",
    "platform.plan.edit.title": "Редактирование плана",
    "platform.plan.notFound": "Такой план не найден.",
    "platform.plan.backToList": "К списку планов",
    "platform.plan.field.code": "Код",
    "platform.plan.field.codeHint":
      "Буквы, цифры и дефис. После создания НЕ МЕНЯЕТСЯ.",
    "platform.plan.field.codeLocked":
      "Код неизменяем после создания: подписки и счета хранят его копию.",
    "platform.plan.field.name": "Название",
    "platform.plan.field.description": "Описание",
    "platform.plan.field.billingPeriod": "Период оплаты",
    "platform.plan.field.monthlyPrice": "Цена в месяц",
    "platform.plan.field.annualPrice": "Цена в год",
    "platform.plan.field.currency": "Валюта",
    "platform.plan.field.trialDays": "Пробных дней",
    "platform.plan.field.isPublic": "Виден в публичном каталоге",
    "platform.plan.field.isActive": "Активен",
    "platform.plan.field.sortOrder": "Порядок",
    "platform.plan.section.pricing": "Цена и период",
    "platform.plan.section.entitlements": "Возможности",
    "platform.plan.section.entitlementsHint":
      "Компания получает только отмеченные возможности. Список приходит из реестра кода.",
    "platform.plan.section.limits": "Лимиты",
    "platform.plan.section.limitsHint":
      "Пустое поле означает БЕЗ ОГРАНИЧЕНИЙ. Ноль означает «полностью запрещено» — это разные состояния.",
    "platform.plan.limit.unlimited": "Без ограничений",
    "platform.plan.limit.valueLabel": "Лимит",
    "platform.plan.action.save": "Сохранить",
    "platform.plan.action.create": "Создать",
    "platform.plan.created": "План создан.",
    "platform.plan.updated": "План обновлён.",
    "platform.plan.error.codeRequired": "Код плана обязателен.",
    "platform.plan.error.nameRequired": "Название плана обязательно.",

    "platform.billingPeriod.monthly": "Ежемесячно",
    "platform.billingPeriod.annual": "Ежегодно",
  },

  en: {
    "platform.plans.title": "Plans",
    "platform.plans.subtitle": "The platform price list — every plan, archive included",
    "platform.plans.searchLabel": "Search",
    "platform.plans.searchPlaceholder": "Plan code or name",
    "platform.plans.filter.archived": "Archived only",
    "platform.plans.filter.isPublic": "Public only",
    "platform.plans.empty": "No plans yet",

    "platform.plans.column.code": "Code",
    "platform.plans.column.name": "Name",
    "platform.plans.column.monthlyPrice": "Monthly price",
    "platform.plans.column.annualPrice": "Annual price",
    "platform.plans.column.trialDays": "Trial days",
    "platform.plans.column.visibility": "Visibility",
    "platform.plans.column.state": "State",
    "platform.plans.column.features": "Features",
    "platform.plans.column.limits": "Limits",
    "platform.plans.column.sortOrder": "Order",
    "platform.plans.column.activeSubscriptions": "Active subscriptions",

    "platform.plans.badge.public": "Public",
    "platform.plans.badge.internal": "Internal",
    "platform.plans.badge.active": "Active",
    "platform.plans.badge.inactive": "Inactive",
    "platform.plans.badge.archived": "Archived",

    "platform.plans.action.create": "Create plan",
    "platform.plans.action.edit": "Edit",
    "platform.plans.action.archive": "Archive",
    "platform.plans.action.moveUp": "Move up",
    "platform.plans.action.moveDown": "Move down",
    "platform.plans.action.saveOrder": "Save order",
    "platform.plans.reorder.hint":
      "Order drives DISPLAY: the public catalogue lists plans in exactly this sequence.",
    "platform.plans.reorder.success": "Catalogue order updated.",
    "platform.plans.reorder.pending": "Order changed — save it.",

    "platform.plans.archive.title": "Archive the plan",
    "platform.plans.archive.question": "The plan will leave the catalogue. Confirm?",
    "platform.plans.archive.notice":
      "There is NO hard delete — the plan stays in the archive and can be reviewed later.",
    "platform.plans.archive.subscriptionsWarning":
      "WARNING: this plan has ACTIVE subscriptions. They keep working, but new customers can no longer pick it.",
    "platform.plans.archive.reasonLabel": "Reason (optional)",
    "platform.plans.archive.success": "The plan was archived.",

    "platform.plan.new.title": "New plan",
    "platform.plan.edit.title": "Edit plan",
    "platform.plan.notFound": "No such plan.",
    "platform.plan.backToList": "Back to plans",
    "platform.plan.field.code": "Code",
    "platform.plan.field.codeHint": "Letters, digits and dashes. IMMUTABLE after creation.",
    "platform.plan.field.codeLocked":
      "The code is immutable after creation: subscriptions and invoices keep a frozen copy of it.",
    "platform.plan.field.name": "Name",
    "platform.plan.field.description": "Description",
    "platform.plan.field.billingPeriod": "Billing period",
    "platform.plan.field.monthlyPrice": "Monthly price",
    "platform.plan.field.annualPrice": "Annual price",
    "platform.plan.field.currency": "Currency",
    "platform.plan.field.trialDays": "Trial days",
    "platform.plan.field.isPublic": "Visible in the public catalogue",
    "platform.plan.field.isActive": "Active",
    "platform.plan.field.sortOrder": "Order",
    "platform.plan.section.pricing": "Price and period",
    "platform.plan.section.entitlements": "Features",
    "platform.plan.section.entitlementsHint":
      "A company gets only the ticked features. The list comes from the code registry.",
    "platform.plan.section.limits": "Limits",
    "platform.plan.section.limitsHint":
      "An empty field means UNLIMITED. Zero means «fully blocked» — these are two different states.",
    "platform.plan.limit.unlimited": "Unlimited",
    "platform.plan.limit.valueLabel": "Limit",
    "platform.plan.action.save": "Save",
    "platform.plan.action.create": "Create",
    "platform.plan.created": "The plan was created.",
    "platform.plan.updated": "The plan was updated.",
    "platform.plan.error.codeRequired": "The plan code is required.",
    "platform.plan.error.nameRequired": "The plan name is required.",

    "platform.billingPeriod.monthly": "Monthly",
    "platform.billingPeriod.annual": "Annual",
  },
};
