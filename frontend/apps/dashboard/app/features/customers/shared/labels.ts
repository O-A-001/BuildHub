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
