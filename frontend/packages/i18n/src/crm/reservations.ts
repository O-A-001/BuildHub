// Матнҳои домени "reservations" (банди объект).
//
// Қоида: калидҳо ҲАМВОР ва бо префикси `crm.reservations.`; ҳар се забон бояд
// АЙНАН ҳамон маҷмӯи калидҳоро дошта бошанд (`__tests__/parity.test.ts`).
// Ҳолати банд ва навъи он аз `/crm/meta/enums/` меоянд — на аз ин ҷо.
//
// ЯГОН PLACEHOLDER (`{count}`) НЕСТ: пакет функсияи интерполятсия надорад ва
// чунин матн ба корбар бо қавс мерасид. Ҷои рақам дар JSX ҷамъ карда мешавад
// («2 » + матни воҳид), на дар луғат.
//
// ЯГОН НОМИ ҲОЛАТ ин ҷо нест ва набояд пайдо шавад: `active`, `confirmed`,
// `soft_hold` ва ғ. аз `/crm/meta/enums/` меоянд. Дар ин ҷо танҳо матни
// интерфейс аст — сарлавҳа, тавзеҳ, огоҳӣ.

import type { CrmNamespace } from "./types";

export const reservations: CrmNamespace = {
  tg: {
    // --- саҳифаҳо ---
    "crm.reservations.title": "Бандҳои объект",
    "crm.reservations.subtitle":
      "Банди муваққатӣ ва банди тасдиқшудаи объектҳо: мӯҳлат, нарх ва масъул.",
    "crm.reservations.listCaption": "Ҷадвали бандҳои объект",
    "crm.reservations.emptyTitle": "Ҳанӯз ягон банд нест",
    "crm.reservations.emptyHint":
      "Банди аввалро гузоред — объект то анҷоми мӯҳлат барои муштариёни дигар пешниҳод намешавад.",
    "crm.reservations.emptyFilteredTitle": "Бо ин филтрҳо банд ёфт нашуд",
    "crm.reservations.emptyFilteredHint":
      "Ҳолат, лоиҳа ё ҷустуҷӯро тағйир диҳед — бандҳо дар ҷояшон ҳастанд.",
    "crm.reservations.searchPlaceholder": "Рақами банд, эзоҳ ё ёддошт",
    "crm.reservations.backToList": "Бозгашт ба рӯйхати бандҳо",
    "crm.reservations.newHold": "Банди нав",
    "crm.reservations.newTitle": "Банди нави объект",
    "crm.reservations.newSubtitle":
      "Муштарӣ ва объектро интихоб кунед, мӯҳлатро муайян намоед ва бандро тасдиқ кунед.",
    "crm.reservations.detailFallbackTitle": "Банди объект",

    // --- сутунҳои ҷадвал ---
    "crm.reservations.column.number": "Рақами банд",
    "crm.reservations.column.status": "Ҳолат",
    "crm.reservations.column.type": "Навъ",
    "crm.reservations.column.contact": "Муштарӣ",
    "crm.reservations.column.unit": "Объект",
    "crm.reservations.column.agent": "Масъул",
    "crm.reservations.column.expiresAt": "Мӯҳлат то",
    "crm.reservations.column.price": "Нархи қайдшуда",
    "crm.reservations.column.createdAt": "Сохта шуд",

    // --- филтрҳо ---
    "crm.reservations.filter.status": "Ҳолати банд",
    "crm.reservations.filter.type": "Навъи банд",
    "crm.reservations.filter.depositStatus": "Ҳолати пешпардохт",
    "crm.reservations.filter.project": "Лоиҳа",
    "crm.reservations.filter.unit": "Объект",
    "crm.reservations.filter.contact": "Муштарӣ",
    "crm.reservations.filter.agent": "Масъул",
    "crm.reservations.filter.lifecycle": "Марҳила",
    "crm.reservations.filter.lifecycleActive": "Фаъол (объектро нигоҳ медорад)",
    "crm.reservations.filter.lifecycleFinished": "Хотимаёфта",
    "crm.reservations.filter.expiresFrom": "Мӯҳлат аз",
    "crm.reservations.filter.expiresTo": "Мӯҳлат то",
    "crm.reservations.filter.idHelp": "Шиносаи (UUID) сатр — аз саҳифаи он нусхабардорӣ кунед.",

    // --- ҳисоби мӯҳлат ---
    "crm.reservations.countdown.label": "То анҷоми мӯҳлат",
    "crm.reservations.countdown.approximate":
      "Ҳисоби тахминӣ аз рӯи соати дастгоҳи шумо. Қарори ниҳоиро сервер мебарорад.",
    "crm.reservations.countdown.expired": "Мӯҳлат гузашт",
    "crm.reservations.countdown.expiredHint":
      "Объект аз нигоҳи бизнес озод аст. Барои идома аввал мӯҳлатро дароз кунед.",
    "crm.reservations.countdown.none": "Мӯҳлат муайян нашудааст",
    "crm.reservations.countdown.checking": "Ҳолат аз сервер тафтиш карда мешавад",
    "crm.reservations.countdown.unitDay": "рӯз",
    "crm.reservations.countdown.unitHour": "соат",
    "crm.reservations.countdown.unitMinute": "дақиқа",
    "crm.reservations.countdown.unitSecond": "сония",

    // --- бахшҳои саҳифаи тафсилот ---
    "crm.reservations.section.customer": "Муштарӣ ва манбаъ",
    "crm.reservations.section.unit": "Объект",
    "crm.reservations.section.price": "Нархи қайдшуда",
    "crm.reservations.section.timing": "Мӯҳлат ва ҳолат",
    "crm.reservations.section.deposit": "Пешпардохт",
    "crm.reservations.section.notes": "Эзоҳҳо",
    "crm.reservations.section.history": "Таърихи ҳолат",

    // --- майдонҳо ---
    "crm.reservations.field.lead": "Lead",
    "crm.reservations.field.opportunity": "Deal",
    "crm.reservations.field.unitCurrentStatus": "Ҳолати ҶОРИИ объект",
    "crm.reservations.field.holdStartedAt": "Оғози банд",
    "crm.reservations.field.confirmedAt": "Тасдиқ шуд",
    "crm.reservations.field.cancelledAt": "Бекор шуд",
    "crm.reservations.field.expiredAt": "Мӯҳлаташ гузашт",
    "crm.reservations.field.releasedAt": "Озод шуд",
    "crm.reservations.field.agent": "Масъул",
    "crm.reservations.field.basePrice": "Нархи асосӣ",
    "crm.reservations.field.discount": "Тахфиф",
    "crm.reservations.field.finalPrice": "Нархи ниҳоӣ",
    "crm.reservations.field.capturedAt": "Нарх кай қайд шуд",
    "crm.reservations.field.depositRequired": "Пешпардохт лозим аст",
    "crm.reservations.field.depositAmount": "Маблағи пешпардохт",
    "crm.reservations.field.depositStatus": "Ҳолати пешпардохт",
    "crm.reservations.field.customerComment": "Эзоҳи муштарӣ",
    "crm.reservations.field.internalNote": "Ёддошти дохилӣ",
    "crm.reservations.field.reason": "Сабаби амали охирин",
    "crm.reservations.field.expectedUnitVersion": "Версияи объект ҳангоми банд",
    "crm.reservations.field.rowVersion": "Версияи банд",

    // --- огоҳиҳо ва тавзеҳот ---
    "crm.reservations.note.depositInfoOnly":
      "Дар ин марҳила пешпардохт танҳо иттилоотист: система пардохтро қабул намекунад ва шартнома тавлид намекунад.",
    "crm.reservations.note.priceSnapshotExplained":
      "Ин рақамҳо дар лаҳзаи банд қайд шудаанд. Тағйири баъдии нархи объект ба онҳо таъсир намекунад.",
    "crm.reservations.note.unitChangedSinceHold":
      "Объект баъди банд тағйир ёфтааст: нарх ё ҳолати он дигар шудааст. Пеш аз тасдиқ маълумоти ҷориро санҷед.",
    "crm.reservations.note.serverTimeAuthority":
      "Мӯҳлатро сервер ҳисоб мекунад. Агар соати дастгоҳи шумо нодуруст бошад, ҳисоби намоишӣ фарқ мекунад.",
    "crm.reservations.note.historyEmpty": "Ҳанӯз ягон гузариши ҳолат сабт нашудааст.",
    "crm.reservations.note.staleReservation":
      "Маълумоти ин банд кӯҳна шуд. Саҳифаро нав кунед, то амали дуруст дастрас шавад.",

    // --- амалҳо ---
    "crm.reservations.action.confirm": "Тасдиқ кардан",
    "crm.reservations.action.extend": "Дароз кардан",
    "crm.reservations.action.cancel": "Бекор кардани банд",
    "crm.reservations.action.release": "Озод кардани объект",
    "crm.reservations.action.convert": "Сохтани шартнома",
    "crm.reservations.action.openUnit": "Кушодани саҳифаи объект",

    // --- диалогҳо ---
    "crm.reservations.dialog.confirmTitle": "Тасдиқи банд",
    "crm.reservations.dialog.confirmMessage":
      "Банд ба ҳолати тасдиқшуда мегузарад ва нархи ниҳоӣ дар ҳамин лаҳза қайд мешавад.",
    "crm.reservations.dialog.confirmPriceLock":
      "Тасдиқ танҳо он гоҳ мегузарад, ки нархи объект баъди дидани шумо тағйир наёфта бошад.",
    "crm.reservations.dialog.extendTitle": "Дарозкунии мӯҳлат",
    "crm.reservations.dialog.extendMessage":
      "Соатҳои иловагиро нишон диҳед. Ҳадди умумӣ аз оғози банд ҳисоб мешавад ва дар сервер муайян шудааст.",
    "crm.reservations.dialog.extendHours": "Соатҳои иловагӣ",
    "crm.reservations.dialog.extendHoursHelp": "Рақами бутуни аз 1 калон.",
    "crm.reservations.dialog.cancelTitle": "Бекоркунии банд",
    "crm.reservations.dialog.cancelMessage":
      "Объект ба бозор бармегардад. Ин амал бебозгашт аст.",
    "crm.reservations.dialog.convertTitle": "Сохтани шартнома аз банд",
    "crm.reservations.dialog.convertMessage":
      "Аз ҳамин банд шартномаи лоиҳавӣ сохта мешавад: объект, муштарӣ ва нархи тасдиқшуда худкор мегузаранд. Банд баста мешавад, вале объект дар бозор барнамегардад.",
    "crm.reservations.dialog.releaseTitle": "Озодкунии объект",
    "crm.reservations.dialog.releaseMessage":
      "Банд хотима меёбад ва объект фавран барои муштариёни дигар дастрас мешавад.",
    "crm.reservations.dialog.reason": "Сабаб",
    "crm.reservations.dialog.reasonHelp": "Сабаб дар таърих мемонад ва баъдтар савол намемонад.",
    "crm.reservations.dialog.reasonOptional": "Сабаб ихтиёрист.",
    "crm.reservations.dialog.customerMissingHint":
      "Шартнома ба профили муштарӣ мебандад — онро ҳозир сохтан мумкин аст.",
    "crm.reservations.dialog.createCustomerRetry": "Профили муштарӣ сохтан ва такрор кардан",

    // --- шакли банди нав ---
    "crm.reservations.form.contact": "Муштарӣ",
    "crm.reservations.form.contactHelp": "Тамосеро интихоб кунед, ки объект барои ӯ банд мешавад.",
    "crm.reservations.form.contactSearch": "Ҷустуҷӯи тамос",
    "crm.reservations.form.contactEmpty": "Ягон тамос ёфт нашуд.",
    "crm.reservations.form.change": "Иваз кардан",
    "crm.reservations.form.unit": "Объект",
    "crm.reservations.form.unitHelp":
      "Объектро аз рӯи рақам ё ном ёбед. Баъди интихоб ҳолат ва нархи ҶОРИИ он бор карда мешавад.",
    "crm.reservations.form.unitSearch": "Ҷустуҷӯи объект",
    "crm.reservations.form.unitEmpty": "Ягон объект ёфт нашуд.",
    "crm.reservations.form.unitStatus": "Ҳолати ҷорӣ",
    "crm.reservations.form.unitPrice": "Нархи ҷорӣ",
    "crm.reservations.form.unitVersionHelp":
      "Банд бо версияи ҳамин маълумот фиристода мешавад. Агар объект дар ин фосила тағйир ёбад, сервер дархостро рад мекунад.",
    "crm.reservations.form.duration": "Мӯҳлат бо соат",
    "crm.reservations.form.durationHelp":
      "Холӣ гузоред, то мӯҳлати пешфарзи сервер гирифта шавад. Ҳадди боло низ дар сервер аст.",
    "crm.reservations.form.durationServerDefault": "Пешфарзи сервер",
    "crm.reservations.form.endsAt": "Анҷоми тахминии мӯҳлат",
    "crm.reservations.form.endsAtHelp":
      "Ҳисоби намоишӣ аз рӯи соати дастгоҳи шумо. Вақти дақиқро сервер муайян мекунад.",
    "crm.reservations.form.comment": "Эзоҳи муштарӣ",
    "crm.reservations.form.commentHelp": "То 512 аломат; метавонад ба ҳуҷҷат афтад.",
    "crm.reservations.form.internalNote": "Ёддошти дохилӣ",
    "crm.reservations.form.internalNoteHelp": "То 512 аломат; танҳо барои даста.",
    "crm.reservations.form.depositRequired": "Пешпардохтро талаб кардан",
    "crm.reservations.form.depositAmount": "Маблағи пешпардохт",
    "crm.reservations.form.depositHelp":
      "Рақам бо ду рақами касрӣ. Система пардохтро қабул намекунад — ин танҳо қайди шарт аст.",
    "crm.reservations.form.linkedLead": "Lead-и вобаста",
    "crm.reservations.form.linkedOpportunity": "Deal-и вобаста",
    "crm.reservations.form.linkedHelp":
      "Аз саҳифаи қаблӣ гирифта шуд ва бо банд нигоҳ дошта мешавад.",
    "crm.reservations.form.submit": "Бандро гузоштан",
    "crm.reservations.form.submitting": "Банд гузошта шуда истодааст",
    "crm.reservations.form.pickContactFirst": "Аввал муштариро интихоб кунед.",
    "crm.reservations.form.pickUnitFirst": "Аввал объектро интихоб кунед.",
    "crm.reservations.form.unitNotLoaded":
      "Маълумоти объект бор нашуд. Бе версияи ҷорӣ банд гузоштан мумкин нест.",

    // --- ихтилофҳо ---
    "crm.reservations.conflict.title": "Объект банд карда нашуд",
    "crm.reservations.conflict.unitTaken":
      "Ин объект аллакай банди фаъол дорад. Дар як лаҳза танҳо як банд иҷозат дода мешавад.",
    "crm.reservations.conflict.openRival": "Кушодани банди мавҷуда",
    "crm.reservations.conflict.concurrent":
      "Ду дархост дар як лаҳза омаданд ва объектро корбари дигар гирифт. Рӯйхатро нав кунед.",
    "crm.reservations.conflict.unitNotAvailable":
      "Ҳолати ҷории объект банд карданро иҷозат намедиҳад.",
    "crm.reservations.conflict.allowedStatuses": "Ҳолатҳои иҷозатдодашуда",
    "crm.reservations.conflict.maxHold":
      "Мӯҳлати умумии банд аз ҳадди иҷозатдодашуда мегузарад. Соатҳои камтарро нишон диҳед.",
    "crm.reservations.conflict.maxHours": "Ҳадди умумӣ бо соат",
    "crm.reservations.conflict.refreshUnit": "Маълумоти объектро нав кардан",
    "crm.reservations.conflict.unitStale":
      "Объект баъди он ки шумо онро дидед, тағйир ёфтааст. Маълумоти ҷориро нав кунед ва бандро такрор гузоред.",
  },

  ru: {
    "crm.reservations.title": "Брони объектов",
    "crm.reservations.subtitle":
      "Временные и подтверждённые брони: срок, зафиксированная цена и ответственный.",
    "crm.reservations.listCaption": "Таблица броней объектов",
    "crm.reservations.emptyTitle": "Броней пока нет",
    "crm.reservations.emptyHint":
      "Поставьте первую бронь — до конца срока объект не будет предлагаться другим клиентам.",
    "crm.reservations.emptyFilteredTitle": "По этим фильтрам броней нет",
    "crm.reservations.emptyFilteredHint":
      "Измените статус, проект или поиск — брони никуда не пропали.",
    "crm.reservations.searchPlaceholder": "Номер брони, комментарий или заметка",
    "crm.reservations.backToList": "Назад к списку броней",
    "crm.reservations.newHold": "Новая бронь",
    "crm.reservations.newTitle": "Новая бронь объекта",
    "crm.reservations.newSubtitle":
      "Выберите клиента и объект, задайте срок и подтвердите бронь.",
    "crm.reservations.detailFallbackTitle": "Бронь объекта",

    "crm.reservations.column.number": "Номер брони",
    "crm.reservations.column.status": "Статус",
    "crm.reservations.column.type": "Тип",
    "crm.reservations.column.contact": "Клиент",
    "crm.reservations.column.unit": "Объект",
    "crm.reservations.column.agent": "Ответственный",
    "crm.reservations.column.expiresAt": "Срок до",
    "crm.reservations.column.price": "Зафиксированная цена",
    "crm.reservations.column.createdAt": "Создана",

    "crm.reservations.filter.status": "Статус брони",
    "crm.reservations.filter.type": "Тип брони",
    "crm.reservations.filter.depositStatus": "Статус предоплаты",
    "crm.reservations.filter.project": "Проект",
    "crm.reservations.filter.unit": "Объект",
    "crm.reservations.filter.contact": "Клиент",
    "crm.reservations.filter.agent": "Ответственный",
    "crm.reservations.filter.lifecycle": "Этап",
    "crm.reservations.filter.lifecycleActive": "Активные (держат объект)",
    "crm.reservations.filter.lifecycleFinished": "Завершённые",
    "crm.reservations.filter.expiresFrom": "Срок с",
    "crm.reservations.filter.expiresTo": "Срок по",
    "crm.reservations.filter.idHelp": "Идентификатор (UUID) записи — скопируйте с её страницы.",

    "crm.reservations.countdown.label": "До конца срока",
    "crm.reservations.countdown.approximate":
      "Приблизительный расчёт по часам вашего устройства. Окончательное решение принимает сервер.",
    "crm.reservations.countdown.expired": "Срок истёк",
    "crm.reservations.countdown.expiredHint":
      "С точки зрения бизнеса объект уже свободен. Чтобы продолжить, сначала продлите срок.",
    "crm.reservations.countdown.none": "Срок не задан",
    "crm.reservations.countdown.checking": "Статус проверяется на сервере",
    "crm.reservations.countdown.unitDay": "дн.",
    "crm.reservations.countdown.unitHour": "ч.",
    "crm.reservations.countdown.unitMinute": "мин.",
    "crm.reservations.countdown.unitSecond": "сек.",

    "crm.reservations.section.customer": "Клиент и источник",
    "crm.reservations.section.unit": "Объект",
    "crm.reservations.section.price": "Зафиксированная цена",
    "crm.reservations.section.timing": "Срок и статус",
    "crm.reservations.section.deposit": "Предоплата",
    "crm.reservations.section.notes": "Комментарии",
    "crm.reservations.section.history": "История статусов",

    "crm.reservations.field.lead": "Lead",
    "crm.reservations.field.opportunity": "Сделка",
    "crm.reservations.field.unitCurrentStatus": "ТЕКУЩИЙ статус объекта",
    "crm.reservations.field.holdStartedAt": "Начало брони",
    "crm.reservations.field.confirmedAt": "Подтверждена",
    "crm.reservations.field.cancelledAt": "Отменена",
    "crm.reservations.field.expiredAt": "Срок истёк",
    "crm.reservations.field.releasedAt": "Освобождена",
    "crm.reservations.field.agent": "Ответственный",
    "crm.reservations.field.basePrice": "Базовая цена",
    "crm.reservations.field.discount": "Скидка",
    "crm.reservations.field.finalPrice": "Итоговая цена",
    "crm.reservations.field.capturedAt": "Когда зафиксирована цена",
    "crm.reservations.field.depositRequired": "Предоплата требуется",
    "crm.reservations.field.depositAmount": "Сумма предоплаты",
    "crm.reservations.field.depositStatus": "Статус предоплаты",
    "crm.reservations.field.customerComment": "Комментарий клиента",
    "crm.reservations.field.internalNote": "Внутренняя заметка",
    "crm.reservations.field.reason": "Причина последнего действия",
    "crm.reservations.field.expectedUnitVersion": "Версия объекта при бронировании",
    "crm.reservations.field.rowVersion": "Версия брони",

    "crm.reservations.note.depositInfoOnly":
      "На этом этапе предоплата носит информационный характер: система не принимает платежи и не создаёт договор.",
    "crm.reservations.note.priceSnapshotExplained":
      "Эти суммы зафиксированы в момент брони. Последующее изменение цены объекта на них не влияет.",
    "crm.reservations.note.unitChangedSinceHold":
      "Объект изменился после брони: изменились цена или статус. Проверьте текущие данные до подтверждения.",
    "crm.reservations.note.serverTimeAuthority":
      "Срок считает сервер. Если часы устройства идут неверно, показанный расчёт будет отличаться.",
    "crm.reservations.note.historyEmpty": "Переходы статуса пока не записаны.",
    "crm.reservations.note.staleReservation":
      "Данные этой брони устарели. Обновите страницу, чтобы получить актуальные действия.",

    "crm.reservations.action.confirm": "Подтвердить",
    "crm.reservations.action.extend": "Продлить",
    "crm.reservations.action.cancel": "Отменить бронь",
    "crm.reservations.action.release": "Освободить объект",
    "crm.reservations.action.convert": "Создать договор",
    "crm.reservations.action.openUnit": "Открыть страницу объекта",

    "crm.reservations.dialog.confirmTitle": "Подтверждение брони",
    "crm.reservations.dialog.confirmMessage":
      "Бронь перейдёт в подтверждённый статус, итоговая цена будет зафиксирована в этот момент.",
    "crm.reservations.dialog.confirmPriceLock":
      "Подтверждение пройдёт только если цена объекта не изменилась после того, как вы её увидели.",
    "crm.reservations.dialog.extendTitle": "Продление срока",
    "crm.reservations.dialog.extendMessage":
      "Укажите дополнительные часы. Общий предел считается от начала брони и задан на сервере.",
    "crm.reservations.dialog.extendHours": "Дополнительные часы",
    "crm.reservations.dialog.extendHoursHelp": "Целое число больше нуля.",
    "crm.reservations.dialog.cancelTitle": "Отмена брони",
    "crm.reservations.dialog.cancelMessage":
      "Объект вернётся в продажу. Действие необратимо.",
    "crm.reservations.dialog.convertTitle": "Создание договора из брони",
    "crm.reservations.dialog.convertMessage":
      "Из этой брони будет создан черновик договора: объект, клиент и подтверждённая цена перенесутся автоматически. Бронь закроется, но объект не вернётся в продажу.",
    "crm.reservations.dialog.releaseTitle": "Освобождение объекта",
    "crm.reservations.dialog.releaseMessage":
      "Бронь завершится, объект сразу станет доступен другим клиентам.",
    "crm.reservations.dialog.reason": "Причина",
    "crm.reservations.dialog.reasonHelp":
      "Причина остаётся в истории и снимает будущие вопросы.",
    "crm.reservations.dialog.reasonOptional": "Причина необязательна.",
    "crm.reservations.dialog.customerMissingHint":
      "Договор привязывается к профилю клиента — его можно создать прямо сейчас.",
    "crm.reservations.dialog.createCustomerRetry": "Создать профиль клиента и повторить",

    "crm.reservations.form.contact": "Клиент",
    "crm.reservations.form.contactHelp": "Выберите контакт, для которого бронируется объект.",
    "crm.reservations.form.contactSearch": "Поиск контакта",
    "crm.reservations.form.contactEmpty": "Контакты не найдены.",
    "crm.reservations.form.change": "Изменить",
    "crm.reservations.form.unit": "Объект",
    "crm.reservations.form.unitHelp":
      "Найдите объект по номеру или названию. После выбора загрузятся его ТЕКУЩИЕ статус и цена.",
    "crm.reservations.form.unitSearch": "Поиск объекта",
    "crm.reservations.form.unitEmpty": "Объекты не найдены.",
    "crm.reservations.form.unitStatus": "Текущий статус",
    "crm.reservations.form.unitPrice": "Текущая цена",
    "crm.reservations.form.unitVersionHelp":
      "Бронь отправляется с версией этих данных. Если объект изменится за это время, сервер отклонит запрос.",
    "crm.reservations.form.duration": "Срок в часах",
    "crm.reservations.form.durationHelp":
      "Оставьте пустым, чтобы взять срок по умолчанию с сервера. Верхний предел тоже задан на сервере.",
    "crm.reservations.form.durationServerDefault": "По умолчанию с сервера",
    "crm.reservations.form.endsAt": "Ориентировочный конец срока",
    "crm.reservations.form.endsAtHelp":
      "Показательный расчёт по часам вашего устройства. Точное время определит сервер.",
    "crm.reservations.form.comment": "Комментарий клиента",
    "crm.reservations.form.commentHelp": "До 512 символов; может попасть в документ.",
    "crm.reservations.form.internalNote": "Внутренняя заметка",
    "crm.reservations.form.internalNoteHelp": "До 512 символов; только для команды.",
    "crm.reservations.form.depositRequired": "Требовать предоплату",
    "crm.reservations.form.depositAmount": "Сумма предоплаты",
    "crm.reservations.form.depositHelp":
      "Число с двумя знаками после запятой. Система не принимает платежи — это только фиксация условия.",
    "crm.reservations.form.linkedLead": "Связанный lead",
    "crm.reservations.form.linkedOpportunity": "Связанная сделка",
    "crm.reservations.form.linkedHelp":
      "Получено с предыдущей страницы и будет сохранено вместе с бронью.",
    "crm.reservations.form.submit": "Поставить бронь",
    "crm.reservations.form.submitting": "Бронь ставится",
    "crm.reservations.form.pickContactFirst": "Сначала выберите клиента.",
    "crm.reservations.form.pickUnitFirst": "Сначала выберите объект.",
    "crm.reservations.form.unitNotLoaded":
      "Данные объекта не загрузились. Без текущей версии бронь поставить нельзя.",

    "crm.reservations.conflict.title": "Объект не забронирован",
    "crm.reservations.conflict.unitTaken":
      "У объекта уже есть активная бронь. Одновременно допускается только одна.",
    "crm.reservations.conflict.openRival": "Открыть существующую бронь",
    "crm.reservations.conflict.concurrent":
      "Два запроса пришли одновременно, объект занял другой пользователь. Обновите список.",
    "crm.reservations.conflict.unitNotAvailable":
      "Текущий статус объекта не позволяет его забронировать.",
    "crm.reservations.conflict.allowedStatuses": "Допустимые статусы",
    "crm.reservations.conflict.maxHold":
      "Общий срок брони превышает допустимый предел. Укажите меньше часов.",
    "crm.reservations.conflict.maxHours": "Общий предел в часах",
    "crm.reservations.conflict.refreshUnit": "Обновить данные объекта",
    "crm.reservations.conflict.unitStale":
      "Объект изменился после того, как вы его увидели. Обновите текущие данные и поставьте бронь заново.",
  },

  en: {
    "crm.reservations.title": "Unit reservations",
    "crm.reservations.subtitle":
      "Soft holds and confirmed reservations: deadline, captured price and owner.",
    "crm.reservations.listCaption": "Unit reservations table",
    "crm.reservations.emptyTitle": "No reservations yet",
    "crm.reservations.emptyHint":
      "Place the first hold — until it expires the unit is not offered to other buyers.",
    "crm.reservations.emptyFilteredTitle": "No reservations match these filters",
    "crm.reservations.emptyFilteredHint":
      "Change the status, the project or the search — your reservations are still there.",
    "crm.reservations.searchPlaceholder": "Reservation number, comment or note",
    "crm.reservations.backToList": "Back to reservations",
    "crm.reservations.newHold": "New hold",
    "crm.reservations.newTitle": "New unit hold",
    "crm.reservations.newSubtitle":
      "Pick the customer and the unit, set the duration and confirm the hold.",
    "crm.reservations.detailFallbackTitle": "Unit reservation",

    "crm.reservations.column.number": "Reservation number",
    "crm.reservations.column.status": "Status",
    "crm.reservations.column.type": "Type",
    "crm.reservations.column.contact": "Customer",
    "crm.reservations.column.unit": "Unit",
    "crm.reservations.column.agent": "Owner",
    "crm.reservations.column.expiresAt": "Expires at",
    "crm.reservations.column.price": "Captured price",
    "crm.reservations.column.createdAt": "Created",

    "crm.reservations.filter.status": "Reservation status",
    "crm.reservations.filter.type": "Reservation type",
    "crm.reservations.filter.depositStatus": "Deposit status",
    "crm.reservations.filter.project": "Project",
    "crm.reservations.filter.unit": "Unit",
    "crm.reservations.filter.contact": "Customer",
    "crm.reservations.filter.agent": "Owner",
    "crm.reservations.filter.lifecycle": "Stage",
    "crm.reservations.filter.lifecycleActive": "Active (holding the unit)",
    "crm.reservations.filter.lifecycleFinished": "Finished",
    "crm.reservations.filter.expiresFrom": "Expires from",
    "crm.reservations.filter.expiresTo": "Expires to",
    "crm.reservations.filter.idHelp": "Row identifier (UUID) — copy it from that row's page.",

    "crm.reservations.countdown.label": "Time left",
    "crm.reservations.countdown.approximate":
      "Approximate figure based on your device clock. The server makes the final call.",
    "crm.reservations.countdown.expired": "Expired",
    "crm.reservations.countdown.expiredHint":
      "The unit is already free from a business point of view. Extend the hold before continuing.",
    "crm.reservations.countdown.none": "No deadline set",
    "crm.reservations.countdown.checking": "Checking the status on the server",
    "crm.reservations.countdown.unitDay": "d",
    "crm.reservations.countdown.unitHour": "h",
    "crm.reservations.countdown.unitMinute": "min",
    "crm.reservations.countdown.unitSecond": "sec",

    "crm.reservations.section.customer": "Customer and source",
    "crm.reservations.section.unit": "Unit",
    "crm.reservations.section.price": "Captured price",
    "crm.reservations.section.timing": "Deadline and status",
    "crm.reservations.section.deposit": "Deposit",
    "crm.reservations.section.notes": "Comments",
    "crm.reservations.section.history": "Status history",

    "crm.reservations.field.lead": "Lead",
    "crm.reservations.field.opportunity": "Deal",
    "crm.reservations.field.unitCurrentStatus": "CURRENT unit status",
    "crm.reservations.field.holdStartedAt": "Hold started",
    "crm.reservations.field.confirmedAt": "Confirmed",
    "crm.reservations.field.cancelledAt": "Cancelled",
    "crm.reservations.field.expiredAt": "Expired",
    "crm.reservations.field.releasedAt": "Released",
    "crm.reservations.field.agent": "Owner",
    "crm.reservations.field.basePrice": "Base price",
    "crm.reservations.field.discount": "Discount",
    "crm.reservations.field.finalPrice": "Final price",
    "crm.reservations.field.capturedAt": "Price captured at",
    "crm.reservations.field.depositRequired": "Deposit required",
    "crm.reservations.field.depositAmount": "Deposit amount",
    "crm.reservations.field.depositStatus": "Deposit status",
    "crm.reservations.field.customerComment": "Customer comment",
    "crm.reservations.field.internalNote": "Internal note",
    "crm.reservations.field.reason": "Reason for the last action",
    "crm.reservations.field.expectedUnitVersion": "Unit version at hold time",
    "crm.reservations.field.rowVersion": "Reservation version",

    "crm.reservations.note.depositInfoOnly":
      "At this stage the deposit is informational only: the system takes no payments and generates no contract.",
    "crm.reservations.note.priceSnapshotExplained":
      "These amounts were captured when the hold was placed. Later unit price changes do not affect them.",
    "crm.reservations.note.unitChangedSinceHold":
      "The unit changed after the hold: its price or status is different now. Check the current data before confirming.",
    "crm.reservations.note.serverTimeAuthority":
      "The deadline is computed by the server. If your device clock is off, the displayed figure will differ.",
    "crm.reservations.note.historyEmpty": "No status transitions recorded yet.",
    "crm.reservations.note.staleReservation":
      "This reservation is out of date. Reload the page to get the actions that still apply.",

    "crm.reservations.action.confirm": "Confirm",
    "crm.reservations.action.extend": "Extend",
    "crm.reservations.action.cancel": "Cancel the reservation",
    "crm.reservations.action.release": "Release the unit",
    "crm.reservations.action.convert": "Create a contract",
    "crm.reservations.action.openUnit": "Open the unit page",

    "crm.reservations.dialog.confirmTitle": "Confirm the reservation",
    "crm.reservations.dialog.confirmMessage":
      "The reservation moves to the confirmed state and the final price is captured at that moment.",
    "crm.reservations.dialog.confirmPriceLock":
      "Confirmation goes through only if the unit price has not changed since you saw it.",
    "crm.reservations.dialog.extendTitle": "Extend the hold",
    "crm.reservations.dialog.extendMessage":
      "Enter the extra hours. The overall limit counts from the start of the hold and is set on the server.",
    "crm.reservations.dialog.extendHours": "Extra hours",
    "crm.reservations.dialog.extendHoursHelp": "A whole number greater than zero.",
    "crm.reservations.dialog.cancelTitle": "Cancel the reservation",
    "crm.reservations.dialog.cancelMessage":
      "The unit goes back on the market. This action cannot be undone.",
    "crm.reservations.dialog.convertTitle": "Create a contract from the reservation",
    "crm.reservations.dialog.convertMessage":
      "A draft contract is created from this reservation: the unit, the customer and the confirmed price carry over automatically. The hold closes, but the unit does not return to the market.",
    "crm.reservations.dialog.releaseTitle": "Release the unit",
    "crm.reservations.dialog.releaseMessage":
      "The reservation ends and the unit becomes available to other buyers immediately.",
    "crm.reservations.dialog.reason": "Reason",
    "crm.reservations.dialog.reasonHelp":
      "The reason stays in the history and answers later questions.",
    "crm.reservations.dialog.reasonOptional": "The reason is optional.",
    "crm.reservations.dialog.customerMissingHint":
      "The contract is linked to a customer profile — you can create it right now.",
    "crm.reservations.dialog.createCustomerRetry": "Create the customer profile and retry",

    "crm.reservations.form.contact": "Customer",
    "crm.reservations.form.contactHelp": "Pick the contact the unit is being held for.",
    "crm.reservations.form.contactSearch": "Search contacts",
    "crm.reservations.form.contactEmpty": "No contacts found.",
    "crm.reservations.form.change": "Change",
    "crm.reservations.form.unit": "Unit",
    "crm.reservations.form.unitHelp":
      "Find the unit by number or name. Once picked, its CURRENT status and price are loaded.",
    "crm.reservations.form.unitSearch": "Search units",
    "crm.reservations.form.unitEmpty": "No units found.",
    "crm.reservations.form.unitStatus": "Current status",
    "crm.reservations.form.unitPrice": "Current price",
    "crm.reservations.form.unitVersionHelp":
      "The hold is sent with the version of this data. If the unit changes meanwhile, the server rejects the request.",
    "crm.reservations.form.duration": "Duration in hours",
    "crm.reservations.form.durationHelp":
      "Leave empty to use the server default. The upper limit is set on the server as well.",
    "crm.reservations.form.durationServerDefault": "Server default",
    "crm.reservations.form.endsAt": "Estimated end of the hold",
    "crm.reservations.form.endsAtHelp":
      "Display-only figure based on your device clock. The exact time is set by the server.",
    "crm.reservations.form.comment": "Customer comment",
    "crm.reservations.form.commentHelp": "Up to 512 characters; may appear in a document.",
    "crm.reservations.form.internalNote": "Internal note",
    "crm.reservations.form.internalNoteHelp": "Up to 512 characters; visible to the team only.",
    "crm.reservations.form.depositRequired": "Require a deposit",
    "crm.reservations.form.depositAmount": "Deposit amount",
    "crm.reservations.form.depositHelp":
      "A number with two decimals. The system takes no payments — this only records the term.",
    "crm.reservations.form.linkedLead": "Linked lead",
    "crm.reservations.form.linkedOpportunity": "Linked deal",
    "crm.reservations.form.linkedHelp":
      "Carried over from the previous page and stored with the reservation.",
    "crm.reservations.form.submit": "Place the hold",
    "crm.reservations.form.submitting": "Placing the hold",
    "crm.reservations.form.pickContactFirst": "Pick the customer first.",
    "crm.reservations.form.pickUnitFirst": "Pick the unit first.",
    "crm.reservations.form.unitNotLoaded":
      "The unit data did not load. Without its current version the hold cannot be placed.",

    "crm.reservations.conflict.title": "The unit was not held",
    "crm.reservations.conflict.unitTaken":
      "This unit already has an active reservation. Only one is allowed at a time.",
    "crm.reservations.conflict.openRival": "Open the existing reservation",
    "crm.reservations.conflict.concurrent":
      "Two requests arrived at the same time and another user got the unit. Reload the list.",
    "crm.reservations.conflict.unitNotAvailable":
      "The current unit status does not allow a hold.",
    "crm.reservations.conflict.allowedStatuses": "Allowed statuses",
    "crm.reservations.conflict.maxHold":
      "The total hold duration exceeds the allowed limit. Enter fewer hours.",
    "crm.reservations.conflict.maxHours": "Overall limit in hours",
    "crm.reservations.conflict.refreshUnit": "Refresh the unit data",
    "crm.reservations.conflict.unitStale":
      "The unit changed after you saw it. Refresh the current data and place the hold again.",
  },
};
