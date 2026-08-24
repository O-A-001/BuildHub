"use client";

// Луғати МАҲАЛЛИИ мизи кории муштариён (Phase 9, гурӯҳи W5-frontend-B).
//
// *** ЧАРО ЛУҒАТ ДАР ХУДИ DASHBOARD, НА ДАР `@buildhub/i18n` ***
// Дар ҳамин мавҷ агенти дигар ба `packages/i18n/src/customerPortal/*` менависад
// (сарҳади МУШТАРӢ). Ду агент дар як файл = бархӯрди merge. Бинобар ин ҳамаи
// матнҳои КОРМАНД муваққатан ин ҷо зиндагӣ мекунанд, бо ҳамон қоидаҳо:
//
//   * се забон ҲАТМӢ (tg/ru/en) — сохтори `[tg, ru, en]` парити калидҳоро
//     сохторан кафолат медиҳад, ҳеҷ тести parity лозим нест;
//   * ҳеҷ матни сахткодшуда дар компонент;
//   * калиде, ки ин ҷо НЕСТ, ба `@buildhub/i18n` меафтад — маҳз ҳамин тавр
//     ҳамаи нишонаҳои ҳолат (`customerPortal.contracts.status.*` ва ғ.) аз
//     луғати аллакай мавҷуда гирифта мешаванд ва такрор намешаванд.
//
// ҚАРЗИ ОШКОР: мавҷи оянда ин файлро ба `packages/i18n/src/customerPortal/
// staff.ts` бо префикси `customers.` мекӯчонад ва `ct` ба `t`-и оддӣ табдил
// меёбад. Имзои `ct(key)` маҳз барои ҳамин ҳаракат ягона нигоҳ дошта шудааст.

import { useCallback, useMemo } from "react";
import { DEFAULT_LOCALE, LOCALES, translate, type Locale } from "@buildhub/i18n";
import { useLocale } from "../../../locale";

type Triple = readonly [tg: string, ru: string, en: string];

/**
 * Ҳамаи матнҳои маҳаллӣ. Тартиби қиматҳо — `LOCALES` (`tg`, `ru`, `en`).
 * Калид ҳамеша аз `customers.` сар мешавад, то бо ҳеҷ namespace-и мавҷуда
 * бархӯрд накунад.
 */
const MESSAGES: Readonly<Record<string, Triple>> = {
  // --- модул ва навигатсия ---------------------------------------------------
  "customers.common.moduleName": ["Муштариён", "Клиенты", "Customers"],
  "customers.common.subtitle": [
    "Профилҳои портал, шартномаҳо, қистҳо ва дархостҳо",
    "Профили портала, договоры, рассрочки и обращения",
    "Portal profiles, contracts, instalments and requests",
  ],

  // --- ҳолатҳои умумии саҳифа ------------------------------------------------
  "customers.common.loading": ["Боркунӣ…", "Загрузка…", "Loading…"],
  "customers.common.empty": ["Ҳанӯз сабте нест", "Записей пока нет", "No records yet"],
  "customers.common.emptyHint": [
    "Вақте сабти нав пайдо шавад, он ин ҷо намоён мешавад.",
    "Как только появится новая запись, она отобразится здесь.",
    "New records will appear here.",
  ],
  "customers.common.noResults": ["Ҳеҷ чиз ёфт нашуд", "Ничего не найдено", "Nothing found"],
  "customers.common.noResultsHint": [
    "Филтрҳоро тағйир диҳед ё тоза кунед.",
    "Измените или очистите фильтры.",
    "Change or clear the filters.",
  ],
  "customers.common.error": ["Хатогӣ рух дод", "Произошла ошибка", "Something went wrong"],
  "customers.common.errorHint": [
    "Кӯшиш кунед, ки амалро такрор кунед.",
    "Попробуйте повторить действие.",
    "Try the action again.",
  ],
  "customers.common.forbidden": ["Дастрасӣ нест", "Нет доступа", "Access denied"],
  "customers.common.forbiddenHint": [
    "Барои ин бахш иҷозати лозима надоред.",
    "У вас нет нужного разрешения для этого раздела.",
    "You do not have the required permission for this section.",
  ],
  "customers.common.notFound": ["Ёфт нашуд", "Не найдено", "Not found"],
  "customers.common.notFoundHint": [
    "Сабт нест ё дар ин ширкат дастрас нест.",
    "Записи нет или она недоступна в этой компании.",
    "The record does not exist or is not available in this company.",
  ],
  "customers.common.reportHint": [
    "Маълумотро тағйир диҳед — такрори ҳамон дархост ҳамон натиҷаро медиҳад.",
    "Измените данные — повтор того же запроса даст тот же результат.",
    "Change the data — repeating the same request gives the same result.",
  ],
  "customers.common.requiredPermission": ["Иҷозати лозима", "Требуется разрешение", "Required permission"],
  "customers.common.requestId": ["Рамзи дархост", "Идентификатор запроса", "Request ID"],

  // --- амалҳои умумӣ ---------------------------------------------------------
  "customers.common.action.retry": ["Такрор", "Повторить", "Retry"],
  "customers.common.action.open": ["Кушодан", "Открыть", "Open"],
  "customers.common.action.copy": ["Нусхабардорӣ", "Скопировать", "Copy"],
  "customers.common.action.copied": ["Нусха гирифта шуд", "Скопировано", "Copied"],
  "customers.common.cancel": ["Бекор", "Отмена", "Cancel"],
  "customers.common.confirm": ["Тасдиқ", "Подтвердить", "Confirm"],
  "customers.common.saving": ["Нигоҳ дошта истодааст…", "Сохранение…", "Saving…"],
  "customers.common.back": ["Бозгашт", "Назад", "Back"],
  "customers.common.breadcrumbs": ["Роҳи навигатсия", "Навигация", "Breadcrumbs"],
  "customers.common.filters": ["Филтрҳо", "Фильтры", "Filters"],
  "customers.common.activeFilters": ["Филтрҳои фаъол", "Активные фильтры", "Active filters"],
  "customers.common.clearFilters": ["Тоза кардани филтрҳо", "Очистить фильтры", "Clear filters"],
  "customers.common.search": ["Ҷустуҷӯ", "Поиск", "Search"],
  "customers.common.searchHint": [
    "Аз рӯи рақами муштарӣ ва номи контакт (телефон ва почта ҷустуҷӯ намешаванд).",
    "По номеру клиента и имени контакта (телефон и почта не ищутся).",
    "By customer number and contact name (phone and e-mail are not searched).",
  ],
  "customers.common.page": ["Саҳифа", "Страница", "Page"],
  "customers.common.showing": ["Нишон дода шуд", "Показано", "Showing"],
  "customers.common.of": ["аз", "из", "of"],
  "customers.common.previous": ["Қаблӣ", "Назад", "Previous"],
  "customers.common.next": ["Навбатӣ", "Вперёд", "Next"],
  "customers.common.required": ["ҳатмӣ", "обязательно", "required"],
  "customers.common.all": ["Ҳама", "Все", "All"],
  "customers.common.none": ["—", "—", "—"],
  "customers.common.unknown": ["Номаълум", "Неизвестно", "Unknown"],
  "customers.common.yes": ["Ҳа", "Да", "Yes"],
  "customers.common.no": ["Не", "Нет", "No"],
  "customers.common.masked": ["Пинҳон", "Скрыто", "Hidden"],
  "customers.common.maskedHint": [
    "Қимати пурра иҷозати `customers.view_sensitive`-ро талаб мекунад.",
    "Полное значение требует разрешения `customers.view_sensitive`.",
    "The full value requires the `customers.view_sensitive` permission.",
  ],
  "customers.common.submitInProgress": ["Дархост фиристода шуд…", "Запрос отправлен…", "Request in progress…"],
  "customers.common.confirmIrreversible": [
    "Ин амал бебозгашт аст.",
    "Это действие необратимо.",
    "This action cannot be undone.",
  ],

  // --- ихтилофи версия -------------------------------------------------------
  "customers.common.conflictTitle": ["Нусхаи шумо кӯҳна аст", "Ваша копия устарела", "Your copy is out of date"],
  "customers.common.conflictHint": [
    "Касе сабтро пеш аз шумо тағйир дод. Маълумотро аз нав бор кунед ва амалро такрор кунед.",
    "Кто-то изменил запись раньше вас. Перезагрузите данные и повторите действие.",
    "Someone changed the record before you. Reload the data and repeat the action.",
  ],
  "customers.common.reload": ["Аз нав бор кардан", "Перезагрузить", "Reload"],
  "customers.common.unsavedChanges": [
    "Тағйироти нигоҳ надоштаи шумо гум мешавад.",
    "Ваши несохранённые изменения будут потеряны.",
    "Your unsaved changes will be lost.",
  ],
  "customers.common.leaveWithoutSaving": ["Бе нигоҳдорӣ бор кардан", "Загрузить без сохранения", "Reload without saving"],
  "customers.common.stayOnPage": ["Дар саҳифа мондан", "Остаться на странице", "Stay on the page"],

  // --- майдонҳои умумӣ -------------------------------------------------------
  "customers.field.customerNumber": ["Рақами муштарӣ", "Номер клиента", "Customer number"],
  "customers.field.name": ["Ном", "Имя", "Name"],
  "customers.field.portalStatus": ["Ҳолати портал", "Статус портала", "Portal status"],
  "customers.field.propertiesCount": ["Объектҳо", "Объекты", "Properties"],
  "customers.field.phone": ["Телефон", "Телефон", "Phone"],
  "customers.field.email": ["Почтаи электронӣ", "Электронная почта", "E-mail"],
  "customers.field.language": ["Забон", "Язык", "Language"],
  "customers.field.notes": ["Ёддошти дохилӣ", "Внутренняя заметка", "Internal note"],
  "customers.field.status": ["Ҳолат", "Статус", "Status"],
  "customers.field.actions": ["Амалҳо", "Действия", "Actions"],
  "customers.field.createdAt": ["Сохта шуд", "Создано", "Created"],
  "customers.field.reason": ["Сабаб", "Причина", "Reason"],
  "customers.field.amount": ["Маблағ", "Сумма", "Amount"],
  "customers.field.date": ["Сана", "Дата", "Date"],
  "customers.field.lastLogin": ["Вуруди охирин", "Последний вход", "Last login"],
  "customers.field.phoneVerified": ["Телефон тасдиқшуда", "Телефон подтверждён", "Phone verified"],
  "customers.field.emailVerified": ["Почта тасдиқшуда", "Почта подтверждена", "E-mail verified"],
  "customers.field.unit": ["Квартира", "Квартира", "Unit"],
  "customers.field.project": ["Лоиҳа", "Проект", "Project"],
  "customers.field.role": ["Нақш", "Роль", "Role"],
  "customers.field.share": ["Ҳисса, %", "Доля, %", "Share, %"],
  "customers.field.toStatus": ["Ҳолати нав", "Новый статус", "New status"],

  // --- ҳолати портал (`PortalStatus`) ---------------------------------------
  "customers.portalStatus.invited": ["Даъватшуда", "Приглашён", "Invited"],
  "customers.portalStatus.active": ["Фаъол", "Активен", "Active"],
  "customers.portalStatus.suspended": ["Муваққатан баста", "Приостановлен", "Suspended"],
  "customers.portalStatus.disabled": ["Хомӯш", "Отключён", "Disabled"],
  "customers.portalStatus.archived": ["Бойгонӣ", "В архиве", "Archived"],

  // --- рӯйхати муштариён -----------------------------------------------------
  "customers.list.title": ["Муштариён", "Клиенты", "Customers"],
  "customers.list.caption": [
    "Рӯйхати муштариёни портал",
    "Список клиентов портала",
    "Portal customers list",
  ],
  "customers.list.progressLink": ["Нашри пешрафт", "Публикации прогресса", "Progress publications"],

  // --- саҳифаи тафсилот ва табҳо --------------------------------------------
  "customers.detail.caption": ["Тафсилоти муштарӣ", "Карточка клиента", "Customer detail"],
  "customers.tab.overview": ["Умумӣ", "Общее", "Overview"],
  "customers.tab.properties": ["Объектҳо", "Объекты", "Properties"],
  "customers.tab.contracts": ["Шартномаҳо", "Договоры", "Contracts"],
  "customers.tab.installments": ["Қистҳо", "Рассрочки", "Instalments"],
  "customers.tab.payments": ["Пардохтҳо", "Платежи", "Payments"],
  "customers.tab.documents": ["Ҳуҷҷатҳо", "Документы", "Documents"],
  "customers.tab.requests": ["Дархостҳо", "Обращения", "Requests"],
  "customers.tabs.label": ["Бахшҳои муштарӣ", "Разделы клиента", "Customer sections"],

  // --- Умумӣ -----------------------------------------------------------------
  "customers.overview.profile": ["Профили портал", "Профиль портала", "Portal profile"],
  "customers.overview.edit": ["Таҳрири профил", "Редактировать профиль", "Edit profile"],
  "customers.overview.invite": ["Даъват ба портал", "Пригласить в портал", "Invite to portal"],
  "customers.overview.inviteChannel": ["Канали даъват", "Канал приглашения", "Invitation channel"],
  "customers.overview.channel.email": ["Почтаи электронӣ", "Электронная почта", "E-mail"],
  "customers.overview.channel.phone": ["SMS", "SMS", "SMS"],
  "customers.overview.inviteTtl": ["Мӯҳлат, соат", "Срок, часов", "Lifetime, hours"],
  "customers.overview.inviteSent": ["Даъватнома фиристода шуд", "Приглашение отправлено", "Invitation sent"],
  "customers.overview.inviteExpires": ["Мӯҳлат то", "Действует до", "Valid until"],
  "customers.overview.activationLink": ["Линки фаъолсозӣ", "Ссылка активации", "Activation link"],
  "customers.overview.activationHidden": [
    "Дар production линк дар ҷавоб намеояд — он аз SMS ё почта мерасад.",
    "В production ссылка не возвращается — она приходит по SMS или почте.",
    "In production the link is not returned — it is delivered by SMS or e-mail.",
  ],
  "customers.overview.changeStatus": ["Тағйири ҳолати портал", "Изменить статус портала", "Change portal status"],
  "customers.overview.reasonHint": [
    "Сабаб дар таърихи ҳолат сабт мешавад.",
    "Причина сохраняется в истории статусов.",
    "The reason is recorded in the status history.",
  ],

  // --- Объектҳо --------------------------------------------------------------
  "customers.properties.title": ["Объектҳои муштарӣ", "Объекты клиента", "Customer properties"],
  "customers.properties.caption": ["Алоқаҳои муштарӣ ↔ объект", "Связи клиент ↔ объект", "Customer ↔ property links"],
  "customers.properties.add": ["Бастани объект", "Привязать объект", "Link a property"],
  "customers.properties.unitId": ["ID-и квартира", "ID квартиры", "Unit ID"],
  "customers.properties.transition": ["Тағйири ҳолат", "Сменить статус", "Change status"],
  "customers.properties.needManage": [
    "Барои дидани объектҳо иҷозати `customers.manage` лозим аст.",
    "Для просмотра объектов нужно разрешение `customers.manage`.",
    "Viewing properties requires the `customers.manage` permission.",
  ],

  // --- Шартномаҳо ------------------------------------------------------------
  "customers.contracts.title": ["Шартномаҳо", "Договоры", "Contracts"],
  "customers.contracts.caption": ["Шартномаҳои муштарӣ", "Договоры клиента", "Customer contracts"],
  "customers.contracts.number": ["Рақами шартнома", "Номер договора", "Contract number"],
  "customers.contracts.type": ["Навъ", "Тип", "Type"],
  "customers.contracts.value": ["Маблағ", "Сумма", "Value"],
  "customers.contracts.version": ["Версия", "Версия", "Version"],
  "customers.contracts.transition": ["Гузариши ҳолат", "Смена статуса", "Change status"],
  "customers.contracts.newVersion": ["Версияи нав", "Новая версия", "New version"],
  "customers.contracts.versionReasonHint": [
    "Сабаб ҳатмист — он ба таърихи версия меафтад.",
    "Причина обязательна — она попадает в историю версий.",
    "The reason is mandatory — it goes into the version history.",
  ],
  "customers.contracts.documents": ["Ҳуҷҷатҳо", "Документы", "Documents"],
  "customers.contracts.signedDate": ["Санаи имзо", "Дата подписания", "Signed date"],

  // --- Қистҳо ----------------------------------------------------------------
  "customers.plans.title": ["Нақшаҳои қистҳо", "Планы рассрочки", "Instalment plans"],
  "customers.plans.caption": ["Нақшаҳои қистҳои муштарӣ", "Планы рассрочки клиента", "Customer instalment plans"],
  "customers.plans.empty": [
    "Ин муштарӣ нақшаи қист надорад",
    "У этого клиента нет планов рассрочки",
    "This customer has no instalment plans",
  ],
  "customers.plans.emptyHint": [
    "Нақша аз шартнома сохта мешавад — пас аз он ҷадвал ва фаъолсозӣ ҳамин ҷо дастрас мешаванд.",
    "План создаётся из договора — после этого график и активация доступны здесь.",
    "A plan is created from a contract — the schedule and activation appear here afterwards.",
  ],
  "customers.plans.number": ["Рақами нақша", "Номер плана", "Plan number"],
  "customers.plans.total": ["Маблағи умумӣ", "Общая сумма", "Total amount"],
  "customers.plans.downPayment": ["Пешпардохт", "Первый взнос", "Down payment"],
  "customers.plans.itemsCount": ["Сатрҳо", "Строки", "Items"],
  "customers.plans.frequency": ["Даврият", "Периодичность", "Frequency"],
  "customers.plans.create": ["Нақшаи нав", "Новый план", "New plan"],
  "customers.plans.fromContract": ["Шартнома", "Договор", "Contract"],
  "customers.plans.startDate": ["Санаи оғоз", "Дата начала", "Start date"],
  "customers.plans.createSubmit": ["Сохтан", "Создать", "Create"],
  "customers.plans.createHint": [
    "Маблағи умумӣ ва объект аз шартнома гирифта мешаванд.",
    "Общая сумма и объект берутся из договора.",
    "The total amount and the property come from the contract.",
  ],
  "customers.plans.generate": ["Тавлиди ҷадвал", "Сгенерировать график", "Generate schedule"],
  "customers.plans.generateCount": ["Шумораи қистҳо", "Количество взносов", "Number of instalments"],
  "customers.plans.firstDueDate": ["Санаи қисти аввал", "Дата первого взноса", "First due date"],
  "customers.plans.activate": ["Фаъолсозӣ", "Активировать", "Activate"],
  "customers.plans.activateHint": [
    "Пас аз фаъолсозӣ ҷадвал ба муштарӣ намоён мешавад.",
    "После активации график становится виден клиенту.",
    "After activation the schedule becomes visible to the customer.",
  ],
  "customers.plans.restructure": ["Реструктуризатсия", "Реструктуризация", "Restructure"],
  "customers.plans.restructureHint": [
    "Сабаб ҲАТМист; нақшаи НАВ сохта мешавад, ҳамин нақша `restructured` мешавад.",
    "Причина ОБЯЗАТЕЛЬНА; создаётся НОВЫЙ план, текущий станет `restructured`.",
    "The reason is MANDATORY; a NEW plan is created and this one becomes `restructured`.",
  ],
  "customers.plans.rows": ["Сатрҳои ҷадвали нав", "Строки нового графика", "New schedule rows"],
  "customers.plans.rowsHint": [
    "Ҳар сатр: сана ва маблағ. Сатри нав бо тугмаи «Илова» гузошта мешавад.",
    "Каждая строка: дата и сумма. Новая строка добавляется кнопкой «Добавить».",
    "Each row: date and amount. Add a new row with the “Add” button.",
  ],
  "customers.plans.addRow": ["Илова кардани сатр", "Добавить строку", "Add row"],
  "customers.plans.removeRow": ["Хориҷ кардани сатр", "Удалить строку", "Remove row"],
  "customers.plans.schedule": ["Ҷадвали пардохт", "График платежей", "Payment schedule"],
  "customers.plans.scheduleCaption": ["Сатрҳои ҷадвали қистҳо", "Строки графика рассрочки", "Instalment schedule rows"],
  "customers.plans.sequence": ["№", "№", "#"],
  "customers.plans.dueDate": ["Санаи қист", "Дата взноса", "Due date"],
  "customers.plans.paid": ["Пардохтшуда", "Оплачено", "Paid"],
  "customers.plans.outstanding": ["Боқимонда", "Остаток", "Outstanding"],

  // --- Пардохтҳо -------------------------------------------------------------
  "customers.payments.title": ["Пардохтҳо", "Платежи", "Payments"],
  "customers.payments.caption": ["Пардохтҳои муштарӣ", "Платежи клиента", "Customer payments"],
  "customers.payments.number": ["Рақами пардохт", "Номер платежа", "Payment number"],
  "customers.payments.method": ["Усул", "Способ", "Method"],
  "customers.payments.reference": ["Рақами супоришнома", "Номер поручения", "Reference"],
  "customers.payments.register": ["Сабти пардохт", "Зарегистрировать платёж", "Register a payment"],
  "customers.payments.plan": ["Нақшаи қистҳо", "План рассрочки", "Instalment plan"],
  "customers.payments.autoAllocate": ["Тақсими худкор аз рӯи ҷадвал", "Автораспределение по графику", "Auto-allocate against the schedule"],
  "customers.payments.allocate": ["Тақсим", "Распределить", "Allocate"],
  "customers.payments.allocationTotal": ["Тақсимшуда", "Распределено", "Allocated"],
  "customers.payments.confirm": ["Тасдиқ", "Подтвердить", "Confirm"],
  "customers.payments.reject": ["Рад", "Отклонить", "Reject"],
  "customers.payments.reverse": ["Сторно", "Сторно", "Reverse"],
  "customers.payments.confirmHint": [
    "Тасдиқ тавозунро тағйир медиҳад ва расидро худкор месозад.",
    "Подтверждение меняет баланс и автоматически создаёт квитанцию.",
    "Confirmation changes the balance and issues a receipt automatically.",
  ],
  "customers.payments.needConfirmPermission": [
    "Иҷозати `customers.confirm_payments` лозим аст.",
    "Требуется разрешение `customers.confirm_payments`.",
    "The `customers.confirm_payments` permission is required.",
  ],
  "customers.payments.reverseHint": [
    "Сторно тавозунро бармегардонад; сабаб ҲАТМист.",
    "Сторно возвращает баланс; причина ОБЯЗАТЕЛЬНА.",
    "A reversal rolls the balance back; the reason is MANDATORY.",
  ],
  "customers.proofs.title": ["Далелҳои пардохт", "Подтверждения оплаты", "Payment proofs"],
  "customers.proofs.caption": ["Далелҳои пардохти муштарӣ", "Подтверждения оплаты клиента", "Customer payment proofs"],
  "customers.proofs.empty": [
    "Ҳанӯз далели пардохт нест",
    "Подтверждений оплаты пока нет",
    "No payment proofs yet",
  ],
  "customers.proofs.emptyHint": [
    "Далелро худи муштарӣ дар портал бор мекунад — ин ҷо он барои баррасӣ пайдо мешавад.",
    "Подтверждение загружает сам клиент в портале — здесь оно появится для рассмотрения.",
    "The customer uploads a proof in the portal — it shows up here for review.",
  ],
  "customers.proofs.claimed": ["Маблағи эълоншуда", "Заявленная сумма", "Claimed amount"],
  "customers.proofs.paidAt": ["Санаи эълоншуда", "Заявленная дата", "Claimed date"],
  "customers.proofs.review": ["Баррасӣ", "Рассмотреть", "Review"],
  "customers.proofs.decision": ["Қарор", "Решение", "Decision"],
  "customers.proofs.note": ["Эзоҳи баррасӣ", "Комментарий рассмотрения", "Review note"],
  "customers.proofs.createPayment": ["Пардохти `pending` сохта шавад", "Создать платёж в статусе `pending`", "Create a `pending` payment"],
  "customers.proofs.createPaymentHint": [
    "Далел ба тасдиқи МОЛИЯВӢ баробар нест — пардохт бо ҳолати `pending` месозад.",
    "Подтверждение не равно ФИНАНСОВОМУ подтверждению — создаётся платёж со статусом `pending`.",
    "A proof is not a FINANCIAL confirmation — it creates a payment with the `pending` status.",
  ],

  // --- Ҳуҷҷатҳо --------------------------------------------------------------
  "customers.documents.title": ["Ҳуҷҷатҳо", "Документы", "Documents"],
  "customers.documents.caption": ["Ҳуҷҷатҳои муштарӣ", "Документы клиента", "Customer documents"],
  "customers.documents.name": ["Сарлавҳа", "Заголовок", "Title"],
  "customers.documents.type": ["Навъ", "Тип", "Type"],
  "customers.documents.visibility": ["Намоёнӣ", "Видимость", "Visibility"],
  "customers.documents.changeVisibility": ["Тағйири намоёнӣ", "Изменить видимость", "Change visibility"],
  "customers.documents.upload": ["Ҳуҷҷати нав", "Новый документ", "New document"],
  "customers.documents.uploadFile": ["Файл", "Файл", "File"],
  "customers.documents.uploadContract": [
    "Шартнома (ихтиёрӣ)",
    "Договор (необязательно)",
    "Contract (optional)",
  ],
  "customers.documents.uploadNoContract": ["Бе шартнома", "Без договора", "No contract"],
  "customers.documents.uploadSubmit": ["Бор кардан", "Загрузить", "Upload"],
  "customers.documents.uploadDone": ["Ҳуҷҷат бор шуд.", "Документ загружен.", "The document was uploaded."],
  "customers.documents.uploadFailed": [
    "Боркунии ҳуҷҷат ноком шуд.",
    "Не удалось загрузить документ.",
    "Document upload failed.",
  ],
  "customers.documents.visibilityHint": [
    "`internal` танҳо барои корманд; `customer_visible` дар портал намоён мешавад.",
    "`internal` — только для сотрудника; `customer_visible` появится в портале.",
    "`internal` is staff-only; `customer_visible` appears in the portal.",
  ],

  // --- Дархостҳо -------------------------------------------------------------
  "customers.requests.title": ["Дархостҳо", "Обращения", "Requests"],
  "customers.requests.caption": ["Дархостҳои муштарӣ", "Обращения клиента", "Customer requests"],
  "customers.requests.number": ["Рақами дархост", "Номер обращения", "Request number"],
  "customers.requests.subject": ["Мавзӯъ", "Тема", "Subject"],
  "customers.requests.priority": ["Муҳиммӣ", "Приоритет", "Priority"],
  "customers.requests.unread": ["Хонданашуда", "Непрочитанные", "Unread"],
  "customers.requests.messages": ["Мукотиба", "Переписка", "Messages"],
  "customers.requests.reply": ["Ҷавоб", "Ответить", "Reply"],
  "customers.requests.messageBody": ["Матни ҷавоб", "Текст ответа", "Reply text"],
  "customers.requests.assign": ["Таъинот", "Назначить", "Assign"],
  "customers.requests.assignee": ["ID-и корманд", "ID сотрудника", "Staff ID"],
  "customers.requests.assigneeHint": [
    "Холӣ гузоред, то таъинот гирифта шавад.",
    "Оставьте пустым, чтобы снять назначение.",
    "Leave empty to clear the assignment.",
  ],
  "customers.requests.transition": ["Гузариши ҳолат", "Смена статуса", "Change status"],
  "customers.requests.author.customer": ["Муштарӣ", "Клиент", "Customer"],
  "customers.requests.author.staff": ["Корманд", "Сотрудник", "Staff"],
  "customers.requests.author.system": ["Система", "Система", "System"],
  "customers.requests.needManage": [
    "Барои дидани мукотиба иҷозати `customers.manage_requests` лозим аст.",
    "Для просмотра переписки нужно разрешение `customers.manage_requests`.",
    "Viewing the conversation requires the `customers.manage_requests` permission.",
  ],

  // --- Нашри пешрафт ---------------------------------------------------------
  "customers.progress.title": ["Нашри пешрафти сохтмон", "Публикации хода строительства", "Construction progress publications"],
  "customers.progress.subtitle": [
    "Он чи муштарӣ дар бахши «Пешрафт»-и портал мебинад",
    "То, что клиент видит в разделе «Прогресс» портала",
    "What the customer sees in the portal’s “Progress” section",
  ],
  "customers.progress.caption": ["Рӯйхати нашрҳои пешрафт", "Список публикаций прогресса", "Progress publications list"],
  "customers.progress.create": ["Нашри нав", "Новая публикация", "New publication"],
  "customers.progress.projectId": ["ID-и лоиҳа", "ID проекта", "Project ID"],
  "customers.progress.buildingId": ["ID-и бино", "ID здания", "Building ID"],
  "customers.progress.name": ["Сарлавҳа", "Заголовок", "Title"],
  "customers.progress.period": ["Давра", "Период", "Period"],
  "customers.progress.asOfDate": ["Ба ҳолати сана", "По состоянию на", "As of date"],
  "customers.progress.publishedAt": ["Нашр шуд", "Опубликовано", "Published at"],
  "customers.progress.media": ["Медиа", "Медиа", "Media"],
  "customers.progress.addMedia": ["Илова кардани акс", "Добавить фото", "Add a photo"],
  "customers.progress.fileId": ["ID-и файл", "ID файла", "File ID"],
  "customers.progress.mediaCaption": ["Тавзеҳ", "Подпись", "Caption"],
  "customers.progress.private": ["Файли шахсӣ", "Приватный файл", "Private file"],
  "customers.progress.removeMedia": ["Хориҷ кардани акс", "Удалить фото", "Remove photo"],
  "customers.progress.blockers": ["Монеаҳои нашр", "Блокеры публикации", "Publish blockers"],
  "customers.progress.blockersEmpty": ["Монеа нест — нашр мумкин аст.", "Блокеров нет — публикация возможна.", "No blockers — publishing is possible."],
  "customers.progress.publish": ["Нашр", "Опубликовать", "Publish"],
  "customers.progress.unpublish": ["Бекор кардани нашр", "Снять с публикации", "Unpublish"],
  "customers.progress.unpublishHint": [
    "Сабаб ихтиёрист, вале дар таърих сабт мешавад.",
    "Причина необязательна, но сохраняется в истории.",
    "The reason is optional but is recorded in the history.",
  ],
  "customers.progress.showPercent": ["Нишон додани фоиз", "Показывать процент", "Show percentage"],
  "customers.progress.showMilestones": ["Нишон додани маррагузорҳо", "Показывать вехи", "Show milestones"],
  "customers.progress.showPhotos": ["Нишон додани аксҳо", "Показывать фото", "Show photos"],
  "customers.progress.showForecast": ["Нишон додани моҳи пешбинӣ", "Показывать прогнозный месяц", "Show forecast month"],
  "customers.publicationStatus.draft": ["Лоиҳа", "Черновик", "Draft"],
  "customers.publicationStatus.published": ["Нашршуда", "Опубликовано", "Published"],
  "customers.publicationStatus.unpublished": ["Аз нашр гирифташуда", "Снято с публикации", "Unpublished"],

  // --- Қабул (супоридани квартира) -------------------------------------------
  // Ҳолатҳо, натиҷаи checklist ва кодҳои blocker аз луғати МАВҶУДА гирифта
  // мешаванд (`customerPortal.handover.*`) — ин ҷо танҳо матни АМАЛҲОи корманд.
  "customers.tab.handover": ["Қабул", "Приёмка", "Handover"],
  "customers.handover.title": ["Раванди супоридан", "Процесс приёмки", "Handover process"],
  "customers.handover.caption": ["Равандҳои супоридани муштарӣ", "Процессы приёмки клиента", "Customer handover processes"],
  "customers.handover.create": ["Раванди нав", "Новый процесс", "New process"],
  "customers.handover.propertyId": ["ID-и алоқаи объект", "ID связи объекта", "Property link ID"],
  "customers.handover.readiness": ["Омодагӣ", "Готовность", "Readiness"],
  "customers.handover.warnings": ["Огоҳиҳо", "Предупреждения", "Warnings"],
  "customers.handover.schedule": ["Таъини вохӯрӣ", "Назначить встречу", "Schedule a meeting"],
  "customers.handover.scheduledAt": ["Санаву вақт", "Дата и время", "Date and time"],
  "customers.handover.location": ["Ҷои вохӯрӣ", "Место встречи", "Location"],
  "customers.handover.appointments": ["Вохӯриҳо", "Встречи", "Appointments"],
  "customers.handover.checklist": ["Рӯйхати санҷиш", "Чек-лист", "Checklist"],
  "customers.handover.createChecklist": ["Сохтани рӯйхат", "Создать чек-лист", "Create the checklist"],
  "customers.handover.checklistMissing": [
    "Рӯйхат ҳанӯз сохта нашудааст.",
    "Чек-лист ещё не создан.",
    "The checklist has not been created yet.",
  ],
  "customers.handover.result": ["Натиҷа", "Результат", "Result"],
  "customers.handover.setResult": ["Гузоштани натиҷа", "Проставить результат", "Set the result"],
  "customers.handover.reading": ["Нишондоди ҳисобкунак", "Показание счётчика", "Meter reading"],
  "customers.handover.transition": ["Гузариши ҳолат", "Смена статуса", "Change status"],
  "customers.handover.accept": ["Қабули корманд", "Приёмка сотрудником", "Staff acceptance"],
  "customers.handover.acceptHint": [
    "Санад ДУТАРАФА аст: то тасдиқи муштарӣ раванд ба `accepted` намегузарад.",
    "Акт ДВУСТОРОННИЙ: до подтверждения клиента процесс не перейдёт в `accepted`.",
    "The act is TWO-SIDED: without the customer’s confirmation the process will not reach `accepted`.",
  ],
  "customers.handover.customerAccepted": ["Муштарӣ тасдиқ кард", "Клиент подтвердил", "Customer confirmed"],
  "customers.handover.staffAccepted": ["Корманд тасдиқ кард", "Сотрудник подтвердил", "Staff confirmed"],
  "customers.handover.acceptanceMissing": [
    "Санади қабул ҳанӯз нест.",
    "Акта приёмки ещё нет.",
    "There is no acceptance act yet.",
  ],
  "customers.handover.needManage": [
    "Барои рӯйхати санҷиш иҷозати `customers.manage_handover` лозим аст.",
    "Для чек-листа нужно разрешение `customers.manage_handover`.",
    "The checklist requires the `customers.manage_handover` permission.",
  ],

  // --- Сиёсати супоридани ШИРКАТ (`/settings/handover`) -----------------------
  //
  // Ин экран ба ЯК муштарӣ тааллуқ надорад — он танзими сатҳи ширкат аст.
  // Матнҳо ошкоро мегӯянд, ки ҳар калид ЧӢ КОР мекунад, зеро ҳар яке
  // дарвозаи воқеии супоридани квартираро мекушояд ё мебандад.
  "customers.handoverPolicy.title": [
    "Сиёсати супоридани объект",
    "Политика передачи объекта",
    "Handover policy",
  ],
  "customers.handoverPolicy.subtitle": [
    "Кай калиди квартира дода мешавад — қарори тиҷоратии ширкати шумо",
    "Когда выдаются ключи — коммерческое решение вашей компании",
    "When keys are handed over — your company's commercial decision",
  ],
  "customers.handoverPolicy.gates": ["Дарвозаҳои омодагӣ", "Ворота готовности", "Readiness gates"],
  "customers.handoverPolicy.warranty": ["Кафолати худкор", "Автогарантия", "Automatic warranty"],
  "customers.handoverPolicy.save": ["Нигоҳ доштан", "Сохранить", "Save"],
  "customers.handoverPolicy.saving": ["Нигоҳ дошта истодааст…", "Сохранение…", "Saving…"],
  "customers.handoverPolicy.saved": ["Сиёсат нигоҳ дошта шуд", "Политика сохранена", "Policy saved"],
  "customers.handoverPolicy.readOnly": [
    "Барои тағйир иҷозати `customers.manage_handover` лозим аст.",
    "Для изменения нужно разрешение `customers.manage_handover`.",
    "Changing this requires the `customers.manage_handover` permission.",
  ],

  "customers.handoverPolicy.paymentPolicy": [
    "Дарвозаи пардохт",
    "Ворота оплаты",
    "Payment gate",
  ],
  "customers.handoverPolicy.paymentPolicyHint": [
    "Оё қарзи муштарӣ супоридани объектро мебандад.",
    "Блокирует ли долг клиента передачу объекта.",
    "Whether the customer's debt blocks the handover.",
  ],
  // Се қимати `HandoverPaymentPolicy`. Онҳо дар луғати `customerPortal.*`
  // НЕСТАНД ва набояд бошанд: муштарӣ сиёсати ширкатро ҳеҷ гоҳ намебинад —
  // танҳо натиҷаи онро («омода/омода не»).
  "customers.handoverPolicy.payment.none": [
    "Қарз халал намерасонад",
    "Долг не мешает",
    "Debt does not block",
  ],
  "customers.handoverPolicy.payment.no_overdue": [
    "Танҳо қисти муҳлатгузашта мебандад",
    "Блокирует только просроченный платёж",
    "Only an overdue instalment blocks",
  ],
  "customers.handoverPolicy.payment.fully_paid": [
    "Танҳо пас аз пардохти пурра",
    "Только после полной оплаты",
    "Only after full payment",
  ],

  "customers.handoverPolicy.threshold": [
    "Ҳадди фоизи нашршудаи сохтмон",
    "Порог опубликованного прогресса стройки",
    "Published construction progress threshold",
  ],
  "customers.handoverPolicy.thresholdHint": [
    "0..100. Қимати 0 ин дарвозаро ПУРРА хомӯш мекунад — онро ширкате истифода мебарад, ки пешрафти сохтмонро дар система нашр намекунад.",
    "0..100. Значение 0 ПОЛНОСТЬЮ отключает это условие — его используют компании, которые не публикуют прогресс стройки в системе.",
    "0..100. A value of 0 turns this gate OFF entirely — for companies that do not publish construction progress in the system.",
  ],
  "customers.handoverPolicy.requireDocuments": [
    "Ҳуҷҷатҳои ҳатмии шартнома пур бошанд",
    "Обязательные документы договора заполнены",
    "Required contract documents are complete",
  ],
  "customers.handoverPolicy.blockOnDefects": [
    "Нуқси кушода супоридани объектро мебандад",
    "Открытый дефект блокирует передачу",
    "An open defect blocks the handover",
  ],
  "customers.handoverPolicy.blockOnDefectsHint": [
    "Ин дарвоза ҳам ба оғози раванд ва ҳам ба гузариш «омода барои қабул» ва худи қабул васл аст.",
    "Это условие действует и на начало процесса, и на переход «готово к приёмке», и на саму приёмку.",
    "This gate applies to the start of the process, to the \"ready for acceptance\" transition and to the acceptance itself.",
  ],
  "customers.handoverPolicy.autoStartWarranty": [
    "Пас аз анҷоми супоридан кафолатро худкор оғоз кун",
    "После завершения передачи запускать гарантию автоматически",
    "Start the warranty automatically once the handover completes",
  ],
  "customers.handoverPolicy.warrantyMonths": [
    "Давомнокии кафолат (моҳ)",
    "Длительность гарантии (мес.)",
    "Warranty duration (months)",
  ],
  "customers.handoverPolicy.warrantyMonthsHint": [
    "Ҳадди ақал 1 моҳ. Кафолати сифр-моҳа маънои надорад — онро бо хомӯш кардани оғози худкор ифода кунед.",
    "Минимум 1 месяц. Нулевая гарантия не имеет смысла — выключите автозапуск.",
    "At least 1 month. A zero-month warranty is meaningless — switch the automatic start off instead.",
  ],
  "customers.handoverPolicy.warrantyType": ["Навъи кафолат", "Тип гарантии", "Warranty type"],
  "customers.handoverPolicy.warrantyTerms": ["Шартҳои кафолат", "Условия гарантии", "Warranty terms"],
  "customers.handoverPolicy.warrantyTermsHint": [
    "Айнан он матне, ки дар шартномаи ширкати шумо навишта шудааст. Система онро ТАФСИР намекунад.",
    "Ровно тот текст, что записан в договоре вашей компании. Система его НЕ интерпретирует.",
    "Exactly the text written in your company's contract. The system does not interpret it.",
  ],

  // --- Шаблони рӯйхати санҷиши супоридан --------------------------------------
  //
  // *** ЧАРО ИН БЛОК УМУМАН ПАЙДО ШУД ***
  // `HandoverChecklistTemplate` ТАНҲО аз `seed_portal` сохта мешуд: на
  // endpoint, на экран. Дар ҳар ширкати ВОҚЕӢ `POST …/checklist/` бо 201
  // ҷавоб медод ва рӯйхати ХОЛӢ месохт — санҷиши супоридан маънои худро гум
  // мекард.
  "customers.handoverTemplate.title": [
    "Шаблони рӯйхати санҷиш",
    "Шаблон чек-листа приёмки",
    "Handover checklist template",
  ],
  "customers.handoverTemplate.subtitle": [
    "Бандҳое, ки ба ҳар супоридани НАВ нусхабардорӣ мешаванд",
    "Пункты, которые копируются в каждую НОВУЮ приёмку",
    "The items copied into every NEW handover",
  ],
  "customers.handoverTemplate.snapshotHint": [
    "Тағйири шаблон ба рӯйхатҳои АЛЛАКАЙ сохташуда дахл надорад: ҳар супоридан нусхаи ҷудогонаи худро мегирад.",
    "Изменение шаблона не затрагивает УЖЕ созданные чек-листы: каждая приёмка получает собственную копию.",
    "Changing the template does not touch checklists that already exist: every handover keeps its own copy.",
  ],
  "customers.handoverTemplate.readOnly": [
    "Барои тағйири шаблон иҷозати `customers.manage_handover` лозим аст.",
    "Для изменения шаблона нужно разрешение `customers.manage_handover`.",
    "Changing the template requires the `customers.manage_handover` permission.",
  ],
  "customers.handoverTemplate.caption": [
    "Шаблонҳои рӯйхати санҷиши ин ширкат",
    "Шаблоны чек-листа приёмки этой компании",
    "Handover checklist templates of this company",
  ],
  "customers.handoverTemplate.empty": [
    "Ҳанӯз ягон шаблон нест",
    "Шаблонов пока нет",
    "No template yet",
  ],
  "customers.handoverTemplate.emptyHint": [
    "То он даме ки шаблон нест, ҳар супоридани нав рӯйхати санҷиши ХОЛӢ мегирад ва нуқс ёфта намешавад.",
    "Пока шаблона нет, каждая новая приёмка получает ПУСТОЙ чек-лист и дефекты не находятся.",
    "Until a template exists, every new handover gets an EMPTY checklist and no defect is ever found.",
  ],

  "customers.handoverTemplate.column.name": ["Ном", "Название", "Name"],
  "customers.handoverTemplate.column.code": ["Рамз", "Код", "Code"],
  "customers.handoverTemplate.column.scope": ["Доира", "Область", "Scope"],
  "customers.handoverTemplate.column.items": ["Бандҳо", "Пункты", "Items"],
  "customers.handoverTemplate.column.state": ["Ҳолат", "Состояние", "State"],
  "customers.handoverTemplate.column.actions": ["Амалҳо", "Действия", "Actions"],

  "customers.handoverTemplate.scope.company": ["Тамоми ширкат", "Вся компания", "Whole company"],
  "customers.handoverTemplate.state.default": ["Пешфарз", "По умолчанию", "Default"],
  "customers.handoverTemplate.state.active": ["Фаъол", "Активен", "Active"],
  "customers.handoverTemplate.state.archived": ["Дар бойгонӣ", "В архиве", "Archived"],

  "customers.handoverTemplate.action.create": ["Шаблони нав", "Новый шаблон", "New template"],
  "customers.handoverTemplate.action.addItem": ["Илова кардани банд", "Добавить пункт", "Add item"],
  "customers.handoverTemplate.action.archive": ["Ба бойгонӣ", "В архив", "Archive"],
  "customers.handoverTemplate.action.restore": ["Аз бойгонӣ", "Из архива", "Restore"],
  "customers.handoverTemplate.action.delete": ["Нест кардан", "Удалить", "Delete"],
  "customers.handoverTemplate.action.makeDefault": [
    "Пешфарз кардан",
    "Сделать основным",
    "Make default",
  ],
  "customers.handoverTemplate.action.up": ["Боло", "Вверх", "Up"],
  "customers.handoverTemplate.action.down": ["Поён", "Вниз", "Down"],
  "customers.handoverTemplate.action.select": ["Кушодани шаблон", "Открыть шаблон", "Open template"],

  "customers.handoverTemplate.field.name": ["Номи шаблон", "Название шаблона", "Template name"],
  "customers.handoverTemplate.field.code": ["Рамз", "Код", "Code"],
  "customers.handoverTemplate.field.codeHint": [
    "Шиносаи МОШИНӢ дар доираи ширкат — ҳарф, рақам ва аломатҳои `-`, `_`, `.`.",
    "МАШИННЫЙ идентификатор в пределах компании — буквы, цифры и знаки `-`, `_`, `.`.",
    "A MACHINE identifier, unique per company — letters, digits and `-`, `_`, `.`.",
  ],
  "customers.handoverTemplate.field.description": ["Тавсиф", "Описание", "Description"],
  "customers.handoverTemplate.field.default": [
    "Ин шаблонро ПЕШФАРЗ кун",
    "Сделать шаблон ОСНОВНЫМ",
    "Make this the DEFAULT template",
  ],
  "customers.handoverTemplate.field.defaultHint": [
    "Маҳз ҳамин шаблон ба ҳар супоридани нав меафтад. Дар як доира як пешфарз мешавад — қаблӣ худкор паст мешавад.",
    "Именно этот шаблон попадает в каждую новую приёмку. В одной области один основной — предыдущий понижается автоматически.",
    "This is the template every new handover picks up. One default per scope — the previous one is demoted automatically.",
  ],
  "customers.handoverTemplate.field.itemKey": ["Калид", "Ключ", "Key"],
  "customers.handoverTemplate.field.itemKeyHint": [
    "Ҳарфи хурд, рақам ва `_` — калид дар доираи шаблон ягона аст.",
    "Строчные буквы, цифры и `_` — ключ уникален в пределах шаблона.",
    "Lower-case letters, digits and `_` — the key is unique within the template.",
  ],
  "customers.handoverTemplate.field.itemTitle": ["Матни банд", "Текст пункта", "Item text"],
  "customers.handoverTemplate.field.requiresReading": [
    "Нишондоди ҳисобкунакро талаб мекунад",
    "Требует показания счётчика",
    "Requires a meter reading",
  ],

  "customers.handoverTemplate.dialog.create": [
    "Шаблони нави рӯйхати санҷиш",
    "Новый шаблон чек-листа",
    "New checklist template",
  ],
  "customers.handoverTemplate.dialog.addItem": [
    "Банди нави шаблон",
    "Новый пункт шаблона",
    "New template item",
  ],
  "customers.handoverTemplate.dialog.archive": [
    "Шаблонро ба бойгонӣ барем?",
    "Отправить шаблон в архив?",
    "Archive the template?",
  ],
  "customers.handoverTemplate.dialog.archiveHint": [
    "Шаблони бойгонишуда ба супоридани нав дигар намеафтад. Рӯйхатҳои аллакай сохташуда бетағйир мемонанд.",
    "Архивный шаблон больше не попадает в новые приёмки. Уже созданные чек-листы не меняются.",
    "An archived template is no longer picked up by new handovers. Existing checklists are untouched.",
  ],
  "customers.handoverTemplate.dialog.delete": [
    "Шаблонро нест кунем?",
    "Удалить шаблон?",
    "Delete the template?",
  ],
  "customers.handoverTemplate.dialog.deleteHint": [
    "Шаблони ПЕШФАРЗ нест карда намешавад — аввал шаблони дигарро пешфарз кунед ё инро ба бойгонӣ баред.",
    "ОСНОВНОЙ шаблон удалить нельзя — сначала назначьте основным другой или отправьте этот в архив.",
    "The DEFAULT template cannot be deleted — make another one default first, or archive this one.",
  ],

  "customers.handoverTemplate.items.caption": [
    "Бандҳои шаблон бо тартиби иҷро",
    "Пункты шаблона в порядке выполнения",
    "Template items in execution order",
  ],
  "customers.handoverTemplate.items.empty": [
    "Шаблон ҳаст, вале ягон банд надорад",
    "Шаблон есть, но в нём нет ни одного пункта",
    "The template exists but has no items",
  ],
  "customers.handoverTemplate.items.emptyHint": [
    "Рӯйхати санҷиш сохта мешавад, вале ХОЛӢ мемонад — банд илова кунед.",
    "Чек-лист создастся, но останется ПУСТЫМ — добавьте пункты.",
    "The checklist will be created but stay EMPTY — add items.",
  ],

  // --- Кафолат (Phase 9.8) ----------------------------------------------------
  //
  // Кодҳои enum (навъ, ҳолат, мавзӯъ) ин ҷо НЕСТАНД — онҳо аз
  // `customerPortal.warranty.*`-и `@buildhub/i18n` гирифта мешаванд
  // (ниг. `CUSTOMERS_NAMESPACES`). Ин ҷо танҳо матнҳои худи МИЗИ КОРӢ.
  "customers.tab.warranty": ["Кафолат", "Гарантия", "Warranty"],
  "customers.warranty.periods.title": ["Давраҳои кафолат", "Гарантийные сроки", "Warranty periods"],
  "customers.warranty.periods.caption": [
    "Давраҳои кафолати объектҳои ин муштарӣ",
    "Гарантийные сроки по объектам этого клиента",
    "Warranty periods for this customer's properties",
  ],
  "customers.warranty.periods.empty": [
    "Барои объектҳои ин муштарӣ давраи кафолат сабт нашудааст",
    "По объектам этого клиента гарантийные сроки не заведены",
    "No warranty period is recorded for this customer's properties",
  ],
  "customers.warranty.periods.emptyHint": [
    "Давра ҳангоми анҷоми супоридан худкор сохта мешавад; онро дастӣ низ илова кардан мумкин аст.",
    "Срок создаётся автоматически при завершении приёмки; его можно добавить и вручную.",
    "A period is created automatically when the handover completes; it can also be added manually.",
  ],
  "customers.warranty.periods.needLinks": [
    "Барои дидани давраҳои кафолат иҷозати `customers.manage` лозим аст — рӯйхати объектҳои муштарӣ маҳз бо ҳамон иҷозат кушода мешавад.",
    "Чтобы увидеть гарантийные сроки, нужно разрешение `customers.manage` — список объектов клиента открывается именно им.",
    "Viewing warranty periods requires the `customers.manage` permission — the customer's property list is gated by it.",
  ],
  "customers.warranty.requests.title": ["Даъвоҳои кафолатӣ", "Гарантийные обращения", "Warranty claims"],
  "customers.warranty.requests.caption": [
    "Даъвоҳои кафолатии муштарӣ аз навтарин ба кӯҳна",
    "Гарантийные обращения клиента от новых к старым",
    "Customer warranty claims, newest first",
  ],
  "customers.warranty.requests.empty": [
    "Ин муштарӣ ҳанӯз даъвои кафолатӣ надорад",
    "У этого клиента пока нет гарантийных обращений",
    "This customer has no warranty claims yet",
  ],
  "customers.warranty.requests.emptyHint": [
    "Даъво аз портали харидор ё аз мизи кории корманд сохта мешавад.",
    "Обращение создаётся из портала покупателя или с рабочего места сотрудника.",
    "A claim is created from the buyer portal or from the staff workspace.",
  ],
  "customers.warranty.field.type": ["Навъи кафолат", "Вид гарантии", "Warranty type"],
  "customers.warranty.field.startsAt": ["Оғоз", "Начало", "Starts"],
  "customers.warranty.field.endsAt": ["Анҷом", "Окончание", "Ends"],
  "customers.warranty.field.scope": ["Доира", "Область", "Scope"],
  "customers.warranty.field.terms": ["Шартҳо", "Условия", "Terms"],
  "customers.warranty.field.number": ["Рақами даъво", "Номер обращения", "Claim number"],
  "customers.warranty.field.category": ["Мавзӯъ", "Тема", "Category"],
  "customers.warranty.field.scheduledAt": ["Санаи ташриф", "Дата визита", "Visit date"],
  "customers.warranty.field.property": ["Объекти муштарӣ", "Объект клиента", "Customer property"],
  "customers.warranty.state.active": ["Амал мекунад", "Действует", "Active"],
  "customers.warranty.state.expired": ["Мӯҳлат гузашт", "Срок истёк", "Expired"],
  "customers.warranty.state.future": ["Ҳанӯз оғоз нашуд", "Ещё не началась", "Not started yet"],
  "customers.warranty.scope.unit": ["Квартира", "Квартира", "Unit"],
  "customers.warranty.scope.project": ["Тамоми лоиҳа", "Весь проект", "Whole project"],
  "customers.warranty.create": ["Сохтани давра", "Создать срок", "Create a period"],
  "customers.warranty.createHint": [
    "Давра барои ЯК объекти муштарӣ сабт мешавад. Санаҳоро аз шартнома гиред — система мӯҳлатро аз қонун ҳисоб намекунад.",
    "Срок заводится для ОДНОГО объекта клиента. Даты берите из договора — система не рассчитывает срок по закону.",
    "A period is recorded for ONE customer property. Take the dates from the contract — the system does not derive them from law.",
  ],
  "customers.warranty.noProperties": [
    "Ин муштарӣ ягон объект надорад — давраи кафолат ба чизе баста намешавад.",
    "У клиента нет ни одного объекта — гарантийный срок не к чему привязать.",
    "The customer has no properties — there is nothing to attach a warranty period to.",
  ],

  // --- Timeline (§77) ---------------------------------------------------------
  "customers.tab.timeline": ["Timeline", "Timeline", "Timeline"],
  "customers.timeline.title": ["Ҳикояи муштарӣ", "История клиента", "Customer story"],
  "customers.timeline.caption": ["Рӯйдодҳои муштарӣ аз навтарин ба кӯҳна", "События клиента от новых к старым", "Customer events, newest first"],
  "customers.timeline.hint": [
    "Сатрҳо аз ҷадвалҳои ДОМЕН ҷамъ мешаванд, на аз аудит — ин ҳикояи корӣ аст, на протокол.",
    "Строки собираются из ДОМЕННЫХ таблиц, а не из аудита — это рабочая история, а не протокол.",
    "Rows come from DOMAIN tables, not from the audit log — this is a working story, not a protocol.",
  ],
  "customers.timeline.kind": ["Навъ", "Тип", "Kind"],
  "customers.timeline.event": ["Рӯйдод", "Событие", "Event"],
  "customers.timeline.reference": ["Рақам", "Номер", "Reference"],
  "customers.timelineKind.contract": ["Шартнома", "Договор", "Contract"],
  "customers.timelineKind.payment": ["Пардохт", "Платёж", "Payment"],
  "customers.timelineKind.document": ["Ҳуҷҷат", "Документ", "Document"],
  "customers.timelineKind.request": ["Дархост", "Обращение", "Request"],
  "customers.timelineKind.handover": ["Қабул", "Приёмка", "Handover"],
  "customers.timelineKind.warranty": ["Кафолат", "Гарантия", "Warranty"],
};

function buildDict(index: number): Record<string, string> {
  const dict: Record<string, string> = {};
  for (const [key, triple] of Object.entries(MESSAGES)) dict[key] = triple[index] ?? triple[0];
  return dict;
}

/** Се луғати ҲАМВОР; калидҳо сохторан якхелаанд (як манбаъ — `MESSAGES`). */
export const CUSTOMERS_LOCAL_MESSAGES: Readonly<Record<Locale, Record<string, string>>> = {
  tg: buildDict(LOCALES.indexOf("tg")),
  ru: buildDict(LOCALES.indexOf("ru")),
  en: buildDict(LOCALES.indexOf("en")),
};

/**
 * Матни калид барои забони додашуда — функсияи СОФ.
 *
 * Тартиб: луғати маҳаллии забон -> луғати маҳаллии `tg` -> `@buildhub/i18n`.
 * Ҳамин зинаи охирин имкон медиҳад, ки `ct("customerPortal.contracts.status.draft")`
 * бе ҳеҷ такрор кор кунад.
 */
export function customersText(locale: Locale, key: string): string {
  const local = CUSTOMERS_LOCAL_MESSAGES[locale]?.[key] ?? CUSTOMERS_LOCAL_MESSAGES[DEFAULT_LOCALE][key];
  if (local !== undefined) return local;
  return translate(locale, key);
}

export interface CustomersTextState {
  locale: Locale;
  /** `ct` = customers translate. Имзо ҳамон имзои `t`-и глобалист. */
  ct: (key: string) => string;
}

/** Матнҳои модул барои забони ҶОРӢ. */
export function useCustomersText(): CustomersTextState {
  const { locale } = useLocale();
  const ct = useCallback((key: string) => customersText(locale, key), [locale]);
  return useMemo(() => ({ locale, ct }), [ct, locale]);
}
