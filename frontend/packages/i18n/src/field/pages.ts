// Матни ШАШ экрани BuildHub Field — `field.today.*`, `field.tasks.*`,
// `field.attendance.*`, `field.notifications.*`, `field.more.*`, `field.login.*`.
//
// *** ЧАРО ШАШ ПРЕФИКС ДАР ЯК ФАЙЛ ***
// Дар маркази ҳуҷҷат ҳар саҳифа файли луғати ХУДРО дорад, зеро ҳар яке даҳҳо
// калид дошт (филтр, сутун, диалог, содирот). Ин ҷо ҳар экран чор-панҷ калид
// дорад: сарлавҳа ва матни ҳолати холӣ. Шаш файли сеқаторӣ хонандаро маҷбур
// мекард шаш ҷой кушояд, то як экранро бифаҳмад. Ҳангоми ба маълумоти воқеӣ
// расидани экранҳо (мавҷи дуюм) ҳар кадоме, ки калон шуд, ба файли худ ҷудо
// мешавад — ҷадвали `NAMESPACE_PREFIXES`-и parity ҳамон рӯз ошкоро тағйир
// меёбад.
//
// *** ЧАРО МАТНИ «ДАР ИН МАВҶ ҲАНӮЗ НЕСТ» НЕСТ ***
// Матни ҳолати холӣ ба корбар дар бораи РЕЖАИ РУШД гап намезанад — прораб
// намедонад, ки «мавҷ» чист, ва чунин ҷумла ба ӯ ҳеҷ чиз намедиҳад. Ба ҷои он
// ҳар экран мегӯяд, ки дар он ЧӢ пайдо мешавад ва аз КУҶО меояд. Ин матн пас
// аз васл шудани маълумот низ дуруст мемонад: рӯзе, ки корманд воқеан вазифа
// надорад, ӯ маҳз ҳамон ҷумларо мебинад.

import type { FieldNamespace } from "./types";

export const pages: FieldNamespace = {
  tg: {
    // --- Имрӯз ---
    "field.today.title": "Имрӯз",
    "field.today.empty": "Барои имрӯз коре сабт нашудааст",
    "field.today.emptyHint":
      "Вазифаҳои имрӯза, смена ва хабарҳои нав ҳамин ҷо якҷоя нишон дода мешаванд.",
    // Ҳар бахш дарвозаи ХУДРО дорад: бахши бе иҷозат умуман кашида намешавад
    // ва дар экран пайдо намешавад — ин ҳолати муқаррарист, на хато.
    "field.today.section.shift": "Смена",
    "field.today.section.tasks": "Вазифаҳои ман",
    "field.today.section.inspections": "Санҷишҳо",
    "field.today.section.defects": "Нуқсонҳо",
    "field.today.section.deliveries": "Расониданиҳо",
    "field.today.section.equipment": "Техникаи ман",
    "field.today.section.notifications": "Огоҳиномаҳо",
    "field.today.section.approvals": "Тасдиқи ман",
    "field.today.shift.checkedIn": "Дар объект",
    "field.today.shift.notCheckedIn": "Қайди воридшавӣ нест",
    "field.today.shift.none": "Барои имрӯз сабти ҳозирӣ нест",
    // Номи ченак дар ҳамаи бахшҳо ЯККХЕЛА аст: «Ҳамагӣ»-и вазифа ва «Ҳамагӣ»-и
    // нуқс як маъно доранд ва ду калиди ҷудо танҳо ду тарҷумаи парокандаро
    // таваллуд мекард.
    "field.today.metric.total": "Ҳамагӣ",
    "field.today.metric.overdue": "Мӯҳлат гузашт",
    "field.today.metric.unread": "Хабари нохонда",
    "field.today.approvals.noScreen":
      "Қарорро аз мизи корӣ гузоред — дар барномаи саҳро экрани тасдиқ нест.",
    "field.today.noAccess": "Ҷамъбасти рӯз барои шумо кушода нест",
    "field.today.noAccessHint":
      "Ин экран иҷозати дидани сохтмонро талаб мекунад. Экранҳои дигари барнома кор мекунанд.",
    "field.today.sectionError": "Ин бахш бор нашуд",

    // --- Вазифаҳо ---
    "field.tasks.title": "Вазифаҳо",
    "field.tasks.empty": "Ба шумо вазифа таъин нашудааст",
    "field.tasks.emptyHint":
      "Вазифаҳои лоиҳаи сохтмон, ки ба шумо таъин мешаванд, ҳамин ҷо меоянд.",
    "field.tasks.filter.label": "Филтрҳо",
    "field.tasks.filter.mine": "Аз они ман",
    "field.tasks.filter.today": "Мӯҳлат имрӯз",
    "field.tasks.filter.overdue": "Мӯҳлатгузашта",
    "field.tasks.filter.status": "Ҳолат",
    "field.tasks.filter.priority": "Афзалият",
    "field.tasks.filter.any": "Ҳама",
    "field.tasks.card.due": "Мӯҳлат",
    "field.tasks.card.noDue": "Мӯҳлат гузошта нашудааст",
    "field.tasks.card.overdue": "Мӯҳлат гузашт",
    "field.tasks.card.progress": "Иҷро",
    "field.tasks.detail.checklist": "Рӯйхати санҷиш",
    "field.tasks.detail.checklistEmpty": "Банди санҷиш нест",
    "field.tasks.detail.checklistDone": "Иҷро шуд",
    "field.tasks.detail.checklistComplete": "Қайд кардан",
    "field.tasks.detail.comments": "Эзоҳҳо",
    "field.tasks.detail.commentsEmpty": "Ҳанӯз эзоҳ нест",
    "field.tasks.detail.commentPlaceholder": "Эзоҳ нависед",
    "field.tasks.detail.commentSend": "Фиристодан",
    "field.tasks.detail.attachments": "Аксҳо",
    "field.tasks.detail.progress": "Фоизи иҷро",
    "field.tasks.detail.progressSave": "Сабти фоиз",
    // Рӯйхати амалҳо ҲАМЕША аз сервер меояд (`allowed_transitions`) — дар ин
    // луғат ҳеҷ номи гузариш нест ва ҳеҷ гоҳ набояд пайдо шавад.
    "field.tasks.detail.actions": "Амалҳо",
    "field.tasks.detail.actionsEmpty": "Барои ин вазифа ҳозир амале нест",
    "field.tasks.detail.reason": "Сабаб",
    "field.tasks.detail.reasonRequired": "Барои ин амал сабаб лозим аст.",
    "field.tasks.conflict.title": "Сабтро каси дигар тағйир дод",
    "field.tasks.conflict.hint":
      "Амали шумо иҷро нашуд ва ҳеҷ чиз бознавишта нашудааст. Вазифаро аз нав кушоед ва бинед, ки чӣ тағйир ёфт.",
    "field.tasks.conflict.reload": "Аз нав кушодан",

    // --- Ҳозирӣ ---
    "field.attendance.title": "Ҳозирӣ",
    "field.attendance.empty": "Барои имрӯз қайди ҳозирӣ нест",
    "field.attendance.emptyHint":
      "Оғоз ва анҷоми сменаи шумо ҳамин ҷо сабт мешавад.",
    "field.attendance.project": "Лоиҳа",
    "field.attendance.projectPick": "Аввал лоиҳаро интихоб кунед",
    "field.attendance.todayList": "Қайдҳои имрӯз",
    "field.attendance.crew": "Бригадаи лоиҳа",
    "field.attendance.crewEmpty": "Ба ин лоиҳа касе таъин нашудааст",
    "field.attendance.shift": "Смена",
    "field.attendance.shiftNone": "Бе смена",
    "field.attendance.checkIn": "Омад",
    "field.attendance.checkOut": "Рафт",
    "field.attendance.checkInAction": "Оғози кор",
    "field.attendance.checkOutAction": "Анҷоми кор",
    "field.attendance.late": "Дермонӣ",
    "field.attendance.minutes": "дақ.",
    "field.attendance.worked": "Кор кард",
    "field.attendance.serverTime":
      "Вақти омадан ва рафтанро сервер сабт мекунад.",
    "field.attendance.noManage": "Қайди ҳозириро роҳбари кор мегузорад",
    "field.attendance.noManageHint":
      "Ҳозирии бригадаро прораб сабт мекунад. Дар ин экран шумо қайдҳои имрӯзаро мебинед, вале худатон онҳоро гузошта наметавонед.",
    "field.attendance.access": "Дастрасии майдон",
    "field.attendance.accessCheck": "Санҷиши дастрасӣ",
    "field.attendance.accessAllowed": "Монеа ёфт нашуд",
    "field.attendance.accessBlocked": "Монеа ҳаст",
    "field.attendance.accessAdvisory":
      "Ин санҷиш огоҳкунанда аст: сервер ҳангоми қайди ҳозирӣ онро талаб намекунад.",
    "field.attendance.assignment": "Таъинот",
    "field.attendance.assignmentNone": "Таъиноти фаъол нест",
    "field.attendance.conflict": "Қайдро каси дигар иваз кард",

    // --- Огоҳиномаҳо ---
    "field.notifications.title": "Огоҳиномаҳо",
    "field.notifications.empty": "Хабари нав нест",
    "field.notifications.emptyHint": "Хабарҳои корӣ ҳамин ҷо ҷамъ мешаванд.",
    "field.notifications.unread": "Хонданашуда",
    "field.notifications.all": "Ҳама",
    "field.notifications.markRead": "Хондам",
    "field.notifications.markPage": "Сатрҳои ҳамин саҳифаро хондашуда кардан",
    "field.notifications.marked": "Қайд шуд",
    "field.notifications.skipped": "Баъзе сатрҳо қайд нашуданд — такрор кунед",
    "field.notifications.countUnknown":
      "Рақами хонданашудаҳо аз сервер намеояд",
    "field.notifications.countUnknownHint":
      "Ин сарҳад ҳисоби тайёр надорад ва рақам танҳо ҳангоми кор кардани филтри сервер пайдо мешавад.",
    "field.notifications.source": "Манбаъ",
    "field.notifications.sourceNoLink":
      "Гузариш ба худи объект аз ин экран нест — роҳро сервер намедиҳад.",

    // --- Мавод ---
    "field.materials.title": "Мавод",
    "field.materials.empty": "Қабули мол нест",
    "field.materials.emptyHint":
      "Расониданиҳои интизорӣ ва қабулҳои анбор ҳамин ҷо ҷамъ мешаванд.",
    "field.materials.expected": "Расониданиҳои банақшагирифта",
    "field.materials.expectedEmpty": "Санаи расонидани банақшагирифта нест",
    "field.materials.expectedDate": "Санаи интизорӣ",
    "field.materials.arrived": "Расониданиҳои омада",
    "field.materials.arrivedEmpty": "Расонидани сабтшуда нест",
    "field.materials.arrivedAt": "Расид",
    "field.materials.vehicle": "Мошин",
    "field.materials.reference": "Рақами борхат",
    "field.materials.receipts": "Қабулҳои анбор",
    "field.materials.receiptNumber": "Рақами қабул",
    "field.materials.lines": "Сатрҳо",
    "field.materials.material": "Рамзи мавод",
    "field.materials.materialUnnamed":
      "Сарҳади қабул номи маводро намедиҳад — танҳо рамзи он нишон дода мешавад.",
    "field.materials.received": "Омад",
    "field.materials.accepted": "Пазируфта",
    "field.materials.rejected": "Рад",
    "field.materials.damaged": "Вайрон",
    "field.materials.batch": "Партия",
    "field.materials.expiry": "Мӯҳлати нигоҳдорӣ",
    "field.materials.location": "Ҷойгоҳ",
    "field.materials.note": "Эзоҳ",
    "field.materials.actionReceive": "Қабул кардан",
    "field.materials.actionInspect": "Санҷидан",
    "field.materials.actionPost": "Ба захира гузаронидан",
    "field.materials.requireInspection": "Санҷиш ҳатмӣ бошад",
    "field.materials.inspectIntro":
      "Барои ҳар сатр тақсим кунед: чанд пазируфта, чанд рад ва чанд вайрон.",
    "field.materials.sumTooBig":
      "Ҷамъи пазируфта, рад ва вайрон аз миқдори омада зиёд аст",
    "field.materials.negative": "Миқдор манфӣ буда наметавонад",
    "field.materials.readOnly": "Шумо танҳо мебинед",
    "field.materials.readOnlyHint":
      "Барои қабул ва санҷиш иҷозати анбор лозим аст. Ҳолати ҳар қабул ҳамоно намоён мемонад.",
    "field.materials.photos": "Акси қабул",
    "field.materials.photosHint":
      "Акс рост ба анбори файл меравад ва ба ҳамин ҳуҷҷати қабул баста мешавад.",
    "field.materials.photosOffline":
      "Дар офлайн акс фиристода намешавад — байтҳо дар навбат нигоҳ дошта намешаванд.",
    "field.materials.conflict": "Қабулро каси дигар иваз кард",

    // --- Техника ---
    "field.equipment.title": "Техника",
    "field.equipment.empty": "Ба шумо техника таъин нашудааст",
    "field.equipment.emptyHint":
      "Техникае, ки шумо барояш ҷавобгар ҳастед, ҳамин ҷо нишон дода мешавад.",
    "field.equipment.mine": "Техникаи ман",
    "field.equipment.mineHint":
      "Таъиноти фаъол, ки дар он ҷавобгар шумо ҳастед.",
    "field.equipment.available": "Техникаи дастрас",
    "field.equipment.availableEmpty": "Техникаи дастрас нест",
    "field.equipment.project": "Лоиҳа",
    "field.equipment.projectAll": "Ҳамаи лоиҳаҳо",
    "field.equipment.code": "Рамз",
    "field.equipment.meter": "Ҳисобкунак",
    "field.equipment.since": "Аз",
    "field.equipment.expectedReturn": "Баргардонидан то",
    "field.equipment.usage": "Сабти истифода",
    "field.equipment.usageDate": "Сана",
    "field.equipment.usageHours": "Соат",
    "field.equipment.usageMeter": "Нишони ҳисобкунак",
    "field.equipment.usageOperator": "Оператор",
    "field.equipment.usageNotes": "Эзоҳ",
    "field.equipment.usageSubmit": "Сабт кардан",
    "field.equipment.usageNeedValue":
      "Ақаллан соат ё нишони ҳисобкунакро пур кунед",
    "field.equipment.usageDone": "Сабти истифода гузошта шуд",
    "field.equipment.downtime": "Шикаст",
    "field.equipment.downtimeReason": "Сабаб",
    "field.equipment.downtimeSeverity": "Вазнинӣ",
    "field.equipment.downtimeSubmit": "Шикастро сабт кардан",
    "field.equipment.downtimeNeedReason": "Сабабро нависед",
    "field.equipment.downtimeDone": "Шикаст сабт шуд",
    "field.equipment.maintenance": "Хизматрасонии кушода",
    "field.equipment.maintenanceStatus": "Ҳолат",
    "field.equipment.maintenanceEmpty": "Сабти кушодаи хизматрасонӣ нест",
    "field.equipment.maintenanceHint":
      "Сарҳади ҷудои огоҳӣ нест — ин рӯйхат сабтҳои хизматрасонии ҳанӯз анҷомнаёфта аст.",
    "field.equipment.noUsagePermission": "Барои сабти истифода иҷозат надоред",
    "field.equipment.noDowntimePermission": "Барои сабти шикаст иҷозат надоред",
    "field.equipment.photosHint":
      "Аввал шикастро сабт кунед — акс ба ҳамон сабт баста мешавад.",
    "field.equipment.photosFor": "Акс барои шикасти сабтшуда",
    "field.equipment.photosOffline":
      "Дар офлайн акс фиристода намешавад — байтҳо дар навбат нигоҳ дошта намешаванд.",

    // --- Ҳуҷҷатҳо ---
    "field.documents.title": "Ҳуҷҷатҳо",
    "field.documents.empty": "Ҳуҷҷати додашуда нест",
    "field.documents.emptyHint":
      "Нақшаҳо ва ҳуҷҷатҳои ба кор додашудаи лоиҳа ҳамин ҷо кушода мешаванд.",
    "field.documents.project": "Лоиҳа",
    "field.documents.projectPick": "Аввал лоиҳаро интихоб кунед",
    "field.documents.search": "Ҷустуҷӯ",
    "field.documents.searchPlaceholder": "Рақам ё номи ҳуҷҷат",
    "field.documents.released": "Танҳо ҳуҷҷатҳои ба кор додашуда",
    "field.documents.releasedHint":
      "Ин экран лоиҳа ва варианти дар баррасӣ бударо умуман дархост намекунад: нақшаи тасдиқнашуда набояд дар объект ҳамчун охирин намояд.",
    "field.documents.revision": "Ревизия",
    "field.documents.revisionNone": "Ревизияи ҷорӣ нест",
    "field.documents.download": "Кушодани файл",
    "field.documents.downloadHint":
      "Истиноди боркашӣ аз сервер меояд ва мӯҳлати кӯтоҳ дорад.",
    "field.documents.transmittals": "Барои шиносоӣ",
    "field.documents.transmittalsEmpty": "Барои шиносоӣ чизе нест",
    "field.documents.acknowledge": "Шиносоиро тасдиқ мекунам",
    "field.documents.acknowledged": "Шиносоӣ тасдиқ шуд",
    "field.documents.due": "Мӯҳлат",
    "field.documents.effective": "Эътибор аз",
    "field.documents.conflict": "Ҳуҷҷатро каси дигар иваз кард",

    // --- Бештар ---
    "field.more.title": "Бештар",
    "field.more.account": "Ҳисоб",
    "field.more.language": "Забон",
    "field.more.app": "Барнома",
    "field.more.openDashboard": "Кушодани версияи пурра",
    "field.more.openDashboardHint": "Версияи компютерӣ бо ҳамаи бахшҳо.",
    "field.more.logout": "Баромадан",
    "field.more.connection": "Ҳолати пайваст",

    // --- Вуруд ---
    "field.login.title": "Вуруд ба BuildHub Field",
    "field.login.identifier": "Почта ё номи корбар",
    "field.login.password": "Парол",
    "field.login.totp": "Рамзи яквақта",
    "field.login.totpHint": "Танҳо агар тасдиқи дуқадама фаъол бошад.",
    "field.login.submit": "Ворид шудан",
    "field.login.submitting": "Тафтиш мешавад…",
    "field.login.failed": "Вуруд нашуд — маълумотро тафтиш кунед.",
    "field.login.offline": "Бе пайваст вуруд имконнопазир аст",
    "field.login.offlineHint":
      "Парол ҳамеша дар сервер тафтиш мешавад. Вақте интернет пайдо шуд, такрор кунед.",
  },

  ru: {
    "field.today.title": "Сегодня",
    "field.today.empty": "На сегодня работ не записано",
    "field.today.emptyHint":
      "Задачи на сегодня, смена и новые сообщения будут собраны здесь вместе.",
    "field.today.section.shift": "Смена",
    "field.today.section.tasks": "Мои задачи",
    "field.today.section.inspections": "Проверки",
    "field.today.section.defects": "Дефекты",
    "field.today.section.deliveries": "Поставки",
    "field.today.section.equipment": "Моя техника",
    "field.today.section.notifications": "Уведомления",
    "field.today.section.approvals": "Мои согласования",
    "field.today.shift.checkedIn": "На объекте",
    "field.today.shift.notCheckedIn": "Отметки о приходе нет",
    "field.today.shift.none": "На сегодня отметок явки нет",
    "field.today.metric.total": "Всего",
    "field.today.metric.overdue": "Просрочено",
    "field.today.metric.unread": "Непрочитанных",
    "field.today.approvals.noScreen":
      "Решение принимается с рабочего стола — в приложении объекта экрана согласований нет.",
    "field.today.noAccess": "Сводка дня вам не открыта",
    "field.today.noAccessHint":
      "Этот экран требует права на просмотр строительства. Остальные экраны приложения работают.",
    "field.today.sectionError": "Этот раздел не загрузился",

    "field.tasks.title": "Задачи",
    "field.tasks.empty": "На вас не назначено задач",
    "field.tasks.emptyHint":
      "Задачи строительного проекта, назначенные на вас, придут сюда.",
    "field.tasks.filter.label": "Фильтры",
    "field.tasks.filter.mine": "Мои",
    "field.tasks.filter.today": "Срок сегодня",
    "field.tasks.filter.overdue": "Просроченные",
    "field.tasks.filter.status": "Статус",
    "field.tasks.filter.priority": "Приоритет",
    "field.tasks.filter.any": "Все",
    "field.tasks.card.due": "Срок",
    "field.tasks.card.noDue": "Срок не задан",
    "field.tasks.card.overdue": "Просрочено",
    "field.tasks.card.progress": "Выполнено",
    "field.tasks.detail.checklist": "Чек-лист",
    "field.tasks.detail.checklistEmpty": "Пунктов проверки нет",
    "field.tasks.detail.checklistDone": "Выполнено",
    "field.tasks.detail.checklistComplete": "Отметить",
    "field.tasks.detail.comments": "Комментарии",
    "field.tasks.detail.commentsEmpty": "Комментариев пока нет",
    "field.tasks.detail.commentPlaceholder": "Напишите комментарий",
    "field.tasks.detail.commentSend": "Отправить",
    "field.tasks.detail.attachments": "Фото",
    "field.tasks.detail.progress": "Процент выполнения",
    "field.tasks.detail.progressSave": "Сохранить процент",
    "field.tasks.detail.actions": "Действия",
    "field.tasks.detail.actionsEmpty": "Сейчас для этой задачи действий нет",
    "field.tasks.detail.reason": "Причина",
    "field.tasks.detail.reasonRequired": "Для этого действия нужна причина.",
    "field.tasks.conflict.title": "Запись изменил кто-то другой",
    "field.tasks.conflict.hint":
      "Ваше действие не выполнено, и ничего не перезаписано. Откройте задачу заново и посмотрите, что изменилось.",
    "field.tasks.conflict.reload": "Открыть заново",

    "field.attendance.title": "Явка",
    "field.attendance.empty": "На сегодня отметок нет",
    "field.attendance.emptyHint":
      "Начало и конец вашей смены будут отмечаться здесь.",
    "field.attendance.project": "Проект",
    "field.attendance.projectPick": "Сначала выберите проект",
    "field.attendance.todayList": "Отметки за сегодня",
    "field.attendance.crew": "Бригада проекта",
    "field.attendance.crewEmpty": "На этот проект никто не назначен",
    "field.attendance.shift": "Смена",
    "field.attendance.shiftNone": "Без смены",
    "field.attendance.checkIn": "Пришёл",
    "field.attendance.checkOut": "Ушёл",
    "field.attendance.checkInAction": "Начало работы",
    "field.attendance.checkOutAction": "Конец работы",
    "field.attendance.late": "Опоздание",
    "field.attendance.minutes": "мин.",
    "field.attendance.worked": "Отработано",
    "field.attendance.serverTime": "Время прихода и ухода записывает сервер.",
    "field.attendance.noManage": "Отметку ставит руководитель работ",
    "field.attendance.noManageHint":
      "Явку бригады отмечает прораб. На этом экране вы видите сегодняшние отметки, но поставить их сами не можете.",
    "field.attendance.access": "Допуск на объект",
    "field.attendance.accessCheck": "Проверить допуск",
    "field.attendance.accessAllowed": "Препятствий не найдено",
    "field.attendance.accessBlocked": "Есть препятствие",
    "field.attendance.accessAdvisory":
      "Эта проверка предупреждающая: при отметке явки сервер её не требует.",
    "field.attendance.assignment": "Назначение",
    "field.attendance.assignmentNone": "Активного назначения нет",
    "field.attendance.conflict": "Отметку изменил кто-то другой",

    "field.notifications.title": "Уведомления",
    "field.notifications.empty": "Новых сообщений нет",
    "field.notifications.emptyHint": "Рабочие сообщения собираются здесь.",
    "field.notifications.unread": "Непрочитанные",
    "field.notifications.all": "Все",
    "field.notifications.markRead": "Прочитано",
    "field.notifications.markPage":
      "Отметить строки этой страницы прочитанными",
    "field.notifications.marked": "Отмечено",
    "field.notifications.skipped": "Часть строк не отметилась — повторите",
    "field.notifications.countUnknown":
      "Счётчик непрочитанных сервер не отдаёт",
    "field.notifications.countUnknownHint":
      "У этой границы нет готового счётчика, число появляется только когда работает серверный фильтр.",
    "field.notifications.source": "Источник",
    "field.notifications.sourceNoLink":
      "Перехода к самому объекту с этого экрана нет — сервер не отдаёт путь.",

    // --- Материалы ---
    "field.materials.title": "Материалы",
    "field.materials.empty": "Приёмок нет",
    "field.materials.emptyHint":
      "Ожидаемые поставки и приёмки склада собираются здесь.",
    "field.materials.expected": "Плановые поставки",
    "field.materials.expectedEmpty": "Плановых дат поставки нет",
    "field.materials.expectedDate": "Ожидаемая дата",
    "field.materials.arrived": "Пришедшие поставки",
    "field.materials.arrivedEmpty": "Записанных поставок нет",
    "field.materials.arrivedAt": "Прибыла",
    "field.materials.vehicle": "Машина",
    "field.materials.reference": "Номер накладной",
    "field.materials.receipts": "Приёмки склада",
    "field.materials.receiptNumber": "Номер приёмки",
    "field.materials.lines": "Строки",
    "field.materials.material": "Код материала",
    "field.materials.materialUnnamed":
      "Граница приёмки не отдаёт название материала — показан только его код.",
    "field.materials.received": "Пришло",
    "field.materials.accepted": "Принято",
    "field.materials.rejected": "Отклонено",
    "field.materials.damaged": "Повреждено",
    "field.materials.batch": "Партия",
    "field.materials.expiry": "Срок хранения",
    "field.materials.location": "Ячейка",
    "field.materials.note": "Примечание",
    "field.materials.actionReceive": "Принять",
    "field.materials.actionInspect": "Проверить",
    "field.materials.actionPost": "Провести в запас",
    "field.materials.requireInspection": "Требовать проверку",
    "field.materials.inspectIntro":
      "По каждой строке распределите: сколько принято, сколько отклонено и сколько повреждено.",
    "field.materials.sumTooBig":
      "Сумма принятого, отклонённого и повреждённого больше пришедшего",
    "field.materials.negative": "Количество не может быть отрицательным",
    "field.materials.readOnly": "Вы только смотрите",
    "field.materials.readOnlyHint":
      "Для приёмки и проверки нужно складское разрешение. Состояние каждой приёмки остаётся видимым.",
    "field.materials.photos": "Фото приёмки",
    "field.materials.photosHint":
      "Фото уходит прямо в файловое хранилище и привязывается к этому документу приёмки.",
    "field.materials.photosOffline":
      "Офлайн фото не отправляется — байты в очереди не хранятся.",
    "field.materials.conflict": "Приёмку изменил кто-то другой",

    // --- Техника ---
    "field.equipment.title": "Техника",
    "field.equipment.empty": "На вас техника не назначена",
    "field.equipment.emptyHint":
      "Техника, за которую вы отвечаете, будет показана здесь.",
    "field.equipment.mine": "Моя техника",
    "field.equipment.mineHint": "Активные назначения, где ответственный — вы.",
    "field.equipment.available": "Доступная техника",
    "field.equipment.availableEmpty": "Доступной техники нет",
    "field.equipment.project": "Проект",
    "field.equipment.projectAll": "Все проекты",
    "field.equipment.code": "Код",
    "field.equipment.meter": "Счётчик",
    "field.equipment.since": "С",
    "field.equipment.expectedReturn": "Вернуть до",
    "field.equipment.usage": "Запись работы",
    "field.equipment.usageDate": "Дата",
    "field.equipment.usageHours": "Часы",
    "field.equipment.usageMeter": "Показание счётчика",
    "field.equipment.usageOperator": "Оператор",
    "field.equipment.usageNotes": "Примечание",
    "field.equipment.usageSubmit": "Записать",
    "field.equipment.usageNeedValue":
      "Заполните хотя бы часы или показание счётчика",
    "field.equipment.usageDone": "Запись работы сохранена",
    "field.equipment.downtime": "Поломка",
    "field.equipment.downtimeReason": "Причина",
    "field.equipment.downtimeSeverity": "Тяжесть",
    "field.equipment.downtimeSubmit": "Записать поломку",
    "field.equipment.downtimeNeedReason": "Напишите причину",
    "field.equipment.downtimeDone": "Поломка записана",
    "field.equipment.maintenance": "Открытое обслуживание",
    "field.equipment.maintenanceStatus": "Статус",
    "field.equipment.maintenanceEmpty": "Открытых записей обслуживания нет",
    "field.equipment.maintenanceHint":
      "Отдельной границы предупреждений нет — это список ещё не завершённых записей обслуживания.",
    "field.equipment.noUsagePermission": "Нет прав на запись работы",
    "field.equipment.noDowntimePermission": "Нет прав на запись поломки",
    "field.equipment.photosHint":
      "Сначала запишите поломку — фото привяжется к этой записи.",
    "field.equipment.photosFor": "Фото для записанной поломки",
    "field.equipment.photosOffline":
      "Офлайн фото не отправляется — байты в очереди не хранятся.",

    // --- Документы ---
    "field.documents.title": "Документы",
    "field.documents.empty": "Выданных документов нет",
    "field.documents.emptyHint":
      "Чертежи и выданные в работу документы проекта открываются здесь.",
    "field.documents.project": "Проект",
    "field.documents.projectPick": "Сначала выберите проект",
    "field.documents.search": "Поиск",
    "field.documents.searchPlaceholder": "Номер или название документа",
    "field.documents.released": "Только выданные в работу документы",
    "field.documents.releasedHint":
      "Этот экран вообще не запрашивает черновики и версии на рассмотрении: неутверждённый чертёж не должен выглядеть на объекте как последний.",
    "field.documents.revision": "Ревизия",
    "field.documents.revisionNone": "Текущей ревизии нет",
    "field.documents.download": "Открыть файл",
    "field.documents.downloadHint":
      "Ссылка на загрузку приходит с сервера и живёт недолго.",
    "field.documents.transmittals": "На ознакомление",
    "field.documents.transmittalsEmpty": "На ознакомление ничего нет",
    "field.documents.acknowledge": "Подтверждаю ознакомление",
    "field.documents.acknowledged": "Ознакомление подтверждено",
    "field.documents.due": "Срок",
    "field.documents.effective": "Действует с",
    "field.documents.conflict": "Документ изменил кто-то другой",

    "field.more.title": "Ещё",
    "field.more.account": "Аккаунт",
    "field.more.language": "Язык",
    "field.more.app": "Приложение",
    "field.more.openDashboard": "Открыть полную версию",
    "field.more.openDashboardHint": "Версия для компьютера со всеми разделами.",
    "field.more.logout": "Выйти",
    "field.more.connection": "Состояние связи",

    "field.login.title": "Вход в BuildHub Field",
    "field.login.identifier": "Почта или имя пользователя",
    "field.login.password": "Пароль",
    "field.login.totp": "Одноразовый код",
    "field.login.totpHint": "Только если включено двухфакторное подтверждение.",
    "field.login.submit": "Войти",
    "field.login.submitting": "Проверяем…",
    "field.login.failed": "Войти не удалось — проверьте данные.",
    "field.login.offline": "Без связи вход невозможен",
    "field.login.offlineHint":
      "Пароль всегда проверяется на сервере. Повторите, когда появится интернет.",
  },

  en: {
    "field.today.title": "Today",
    "field.today.empty": "Nothing is booked for today",
    "field.today.emptyHint":
      "Today's tasks, your shift and new messages come together here.",
    "field.today.section.shift": "Shift",
    "field.today.section.tasks": "My tasks",
    "field.today.section.inspections": "Inspections",
    "field.today.section.defects": "Defects",
    "field.today.section.deliveries": "Deliveries",
    "field.today.section.equipment": "My equipment",
    "field.today.section.notifications": "Alerts",
    "field.today.section.approvals": "My approvals",
    "field.today.shift.checkedIn": "On site",
    "field.today.shift.notCheckedIn": "No check-in yet",
    "field.today.shift.none": "No attendance record for today",
    "field.today.metric.total": "Total",
    "field.today.metric.overdue": "Overdue",
    "field.today.metric.unread": "Unread",
    "field.today.approvals.noScreen":
      "Decisions are made from the desktop — the site app has no approvals screen.",
    "field.today.noAccess": "The day summary is not open to you",
    "field.today.noAccessHint":
      "This screen needs the construction view permission. The other screens still work.",
    "field.today.sectionError": "This section did not load",

    "field.tasks.title": "Tasks",
    "field.tasks.empty": "No tasks are assigned to you",
    "field.tasks.emptyHint":
      "Construction tasks assigned to you will arrive here.",
    "field.tasks.filter.label": "Filters",
    "field.tasks.filter.mine": "Mine",
    "field.tasks.filter.today": "Due today",
    "field.tasks.filter.overdue": "Overdue",
    "field.tasks.filter.status": "Status",
    "field.tasks.filter.priority": "Priority",
    "field.tasks.filter.any": "All",
    "field.tasks.card.due": "Due",
    "field.tasks.card.noDue": "No due date",
    "field.tasks.card.overdue": "Overdue",
    "field.tasks.card.progress": "Done",
    "field.tasks.detail.checklist": "Checklist",
    "field.tasks.detail.checklistEmpty": "No checklist items",
    "field.tasks.detail.checklistDone": "Completed",
    "field.tasks.detail.checklistComplete": "Tick it",
    "field.tasks.detail.comments": "Comments",
    "field.tasks.detail.commentsEmpty": "No comments yet",
    "field.tasks.detail.commentPlaceholder": "Write a comment",
    "field.tasks.detail.commentSend": "Send",
    "field.tasks.detail.attachments": "Photos",
    "field.tasks.detail.progress": "Progress percent",
    "field.tasks.detail.progressSave": "Save the percent",
    "field.tasks.detail.actions": "Actions",
    "field.tasks.detail.actionsEmpty":
      "There is no action for this task right now",
    "field.tasks.detail.reason": "Reason",
    "field.tasks.detail.reasonRequired": "This action needs a reason.",
    "field.tasks.conflict.title": "Someone else changed the record",
    "field.tasks.conflict.hint":
      "Your action did not go through and nothing was overwritten. Open the task again and see what changed.",
    "field.tasks.conflict.reload": "Open again",

    "field.attendance.title": "Attendance",
    "field.attendance.empty": "No check-in for today",
    "field.attendance.emptyHint":
      "The start and end of your shift are recorded here.",
    "field.attendance.project": "Project",
    "field.attendance.projectPick": "Pick a project first",
    "field.attendance.todayList": "Today's records",
    "field.attendance.crew": "Project crew",
    "field.attendance.crewEmpty": "Nobody is assigned to this project",
    "field.attendance.shift": "Shift",
    "field.attendance.shiftNone": "No shift",
    "field.attendance.checkIn": "In",
    "field.attendance.checkOut": "Out",
    "field.attendance.checkInAction": "Start work",
    "field.attendance.checkOutAction": "End work",
    "field.attendance.late": "Late by",
    "field.attendance.minutes": "min",
    "field.attendance.worked": "Worked",
    "field.attendance.serverTime":
      "The arrival and departure time is recorded by the server.",
    "field.attendance.noManage": "The site supervisor records attendance",
    "field.attendance.noManageHint":
      "The foreman records the crew's attendance. On this screen you can see today's records, but you cannot enter them yourself.",
    "field.attendance.access": "Site access",
    "field.attendance.accessCheck": "Check access",
    "field.attendance.accessAllowed": "No blocker found",
    "field.attendance.accessBlocked": "There is a blocker",
    "field.attendance.accessAdvisory":
      "This check is advisory: the server does not require it when attendance is recorded.",
    "field.attendance.assignment": "Assignment",
    "field.attendance.assignmentNone": "No active assignment",
    "field.attendance.conflict": "Someone else changed the record",

    "field.notifications.title": "Alerts",
    "field.notifications.empty": "No new messages",
    "field.notifications.emptyHint": "Work messages collect here.",
    "field.notifications.unread": "Unread",
    "field.notifications.all": "All",
    "field.notifications.markRead": "Read",
    "field.notifications.markPage": "Mark the rows on this page as read",
    "field.notifications.marked": "Marked",
    "field.notifications.skipped": "Some rows were not marked — try again",
    "field.notifications.countUnknown":
      "The server does not hand out an unread counter",
    "field.notifications.countUnknownHint":
      "This boundary has no ready counter; the number only appears when the server-side filter works.",
    "field.notifications.source": "Source",
    "field.notifications.sourceNoLink":
      "There is no jump to the object itself from this screen — the server hands out no path.",

    // --- Materials ---
    "field.materials.title": "Materials",
    "field.materials.empty": "No goods receipts",
    "field.materials.emptyHint":
      "Expected deliveries and warehouse receipts collect here.",
    "field.materials.expected": "Planned deliveries",
    "field.materials.expectedEmpty": "No planned delivery dates",
    "field.materials.expectedDate": "Expected date",
    "field.materials.arrived": "Arrived deliveries",
    "field.materials.arrivedEmpty": "No recorded deliveries",
    "field.materials.arrivedAt": "Arrived",
    "field.materials.vehicle": "Vehicle",
    "field.materials.reference": "Delivery note number",
    "field.materials.receipts": "Warehouse receipts",
    "field.materials.receiptNumber": "Receipt number",
    "field.materials.lines": "Lines",
    "field.materials.material": "Material code",
    "field.materials.materialUnnamed":
      "The receipt boundary hands out no material name — only its code is shown.",
    "field.materials.received": "Received",
    "field.materials.accepted": "Accepted",
    "field.materials.rejected": "Rejected",
    "field.materials.damaged": "Damaged",
    "field.materials.batch": "Batch",
    "field.materials.expiry": "Shelf life",
    "field.materials.location": "Location",
    "field.materials.note": "Note",
    "field.materials.actionReceive": "Receive",
    "field.materials.actionInspect": "Inspect",
    "field.materials.actionPost": "Post to stock",
    "field.materials.requireInspection": "Require an inspection",
    "field.materials.inspectIntro":
      "For every line split the quantity: how much accepted, how much rejected and how much damaged.",
    "field.materials.sumTooBig":
      "Accepted plus rejected plus damaged is more than the received quantity",
    "field.materials.negative": "A quantity cannot be negative",
    "field.materials.readOnly": "You can only look",
    "field.materials.readOnlyHint":
      "Receiving and inspecting need a warehouse permission. The state of every receipt stays visible.",
    "field.materials.photos": "Receipt photos",
    "field.materials.photosHint":
      "The photo goes straight to file storage and is attached to this receipt.",
    "field.materials.photosOffline":
      "Offline a photo cannot be sent — the bytes are never queued.",
    "field.materials.conflict": "Someone else changed the receipt",

    // --- Equipment ---
    "field.equipment.title": "Equipment",
    "field.equipment.empty": "No equipment is assigned to you",
    "field.equipment.emptyHint":
      "Equipment you are responsible for shows up here.",
    "field.equipment.mine": "My equipment",
    "field.equipment.mineHint":
      "Active assignments where you are the responsible person.",
    "field.equipment.available": "Available equipment",
    "field.equipment.availableEmpty": "No available equipment",
    "field.equipment.project": "Project",
    "field.equipment.projectAll": "All projects",
    "field.equipment.code": "Code",
    "field.equipment.meter": "Meter",
    "field.equipment.since": "Since",
    "field.equipment.expectedReturn": "Return by",
    "field.equipment.usage": "Usage log",
    "field.equipment.usageDate": "Date",
    "field.equipment.usageHours": "Hours",
    "field.equipment.usageMeter": "Meter reading",
    "field.equipment.usageOperator": "Operator",
    "field.equipment.usageNotes": "Note",
    "field.equipment.usageSubmit": "Record",
    "field.equipment.usageNeedValue":
      "Fill in at least the hours or the meter reading",
    "field.equipment.usageDone": "The usage log was saved",
    "field.equipment.downtime": "Breakdown",
    "field.equipment.downtimeReason": "Reason",
    "field.equipment.downtimeSeverity": "Severity",
    "field.equipment.downtimeSubmit": "Record the breakdown",
    "field.equipment.downtimeNeedReason": "Write the reason",
    "field.equipment.downtimeDone": "The breakdown was recorded",
    "field.equipment.maintenance": "Open maintenance",
    "field.equipment.maintenanceStatus": "Status",
    "field.equipment.maintenanceEmpty": "No open maintenance records",
    "field.equipment.maintenanceHint":
      "There is no separate alert boundary — this is the list of maintenance records that are not finished yet.",
    "field.equipment.noUsagePermission":
      "You have no permission to record usage",
    "field.equipment.noDowntimePermission":
      "You have no permission to record a breakdown",
    "field.equipment.photosHint":
      "Record the breakdown first — the photo is attached to that record.",
    "field.equipment.photosFor": "Photos for the recorded breakdown",
    "field.equipment.photosOffline":
      "Offline a photo cannot be sent — the bytes are never queued.",

    // --- Documents ---
    "field.documents.title": "Documents",
    "field.documents.empty": "No released documents",
    "field.documents.emptyHint":
      "Drawings and documents released for construction open up here.",
    "field.documents.project": "Project",
    "field.documents.projectPick": "Pick a project first",
    "field.documents.search": "Search",
    "field.documents.searchPlaceholder": "Document number or title",
    "field.documents.released": "Only documents released for work",
    "field.documents.releasedHint":
      "This screen never asks for drafts or versions under review: an unapproved drawing must not look like the latest one on site.",
    "field.documents.revision": "Revision",
    "field.documents.revisionNone": "No current revision",
    "field.documents.download": "Open the file",
    "field.documents.downloadHint":
      "The download link comes from the server and is short-lived.",
    "field.documents.transmittals": "For acknowledgement",
    "field.documents.transmittalsEmpty": "Nothing waits for acknowledgement",
    "field.documents.acknowledge": "I acknowledge receipt",
    "field.documents.acknowledged": "Receipt acknowledged",
    "field.documents.due": "Due",
    "field.documents.effective": "Effective from",
    "field.documents.conflict": "Someone else changed the document",

    "field.more.title": "More",
    "field.more.account": "Account",
    "field.more.language": "Language",
    "field.more.app": "App",
    "field.more.openDashboard": "Open the full version",
    "field.more.openDashboardHint": "The desktop version with every section.",
    "field.more.logout": "Sign out",
    "field.more.connection": "Connection",

    "field.login.title": "Sign in to BuildHub Field",
    "field.login.identifier": "Email or username",
    "field.login.password": "Password",
    "field.login.totp": "One-time code",
    "field.login.totpHint": "Only if two-factor confirmation is on.",
    "field.login.submit": "Sign in",
    "field.login.submitting": "Checking…",
    "field.login.failed": "Sign-in failed — check the details.",
    "field.login.offline": "Signing in needs a connection",
    "field.login.offlineHint":
      "The password is always checked on the server. Retry once you are back online.",
  },
};
