// Матни саҳифаи ЭЪЛОНИ ОММАВӢ — `notifications.bulk.*` (Phase 16).
//
// *** ЧАРО ИН ЛУҒАТ ЯК ҚОИДАИ АСОСӢ ДОРАД: ҲЕҶ ВАЪДАИ ДУРӮҒ ***
//
// Саҳифа амали БЕБОЗГАШТ мекунад — паёми фиристодашуда пас гирифта намешавад.
// Аз ин рӯ ҳар матни ин файл ҳамон чизеро мегӯяд, ки система ВОҚЕАН кафолат
// медиҳад, на он чизеро, ки корбар шунидан мехоҳад:
//
//   * «сатри огоҳинома сохта шуд» ≠ «мактуб ба гиранда расид». Партия сатрро
//     месозад ва каналҳоро ба навбат медиҳад; таҳвил ба провайдер вобаста аст;
//   * агар канал `is_demo` бошад, паём ба ЖУРНАЛ меравад ва ба гиранда ҲЕҶ ГОҲ
//     намерасад — ин ошкоро навишта мешавад, на пинҳон;
//   * агар реестри канал аз сервер наомада бошад, матн «намедонем» мегӯяд, на
//     «кор мекунад»;
//   * `deferred` РАД НЕСТ: сатр фавран сохта мешавад, вале канали берунӣ то
//     охири соатҳои хомӯшӣ интизор мешавад.
//
// *** ЧАРО РӮЙХАТИ НАҚШҲО ВА ҲОЛАТҲО ДАР ИН ЛУҒАТ НЕСТ ***
// Қиматҳои иҷозатдодашуда аз СЕРВЕР меоянд (`details.allowed`). Тарҷумаи дастии
// онҳо дар ин ҷо маънои матритсаи дуюми ҳақиқатро дошт: рӯзи илова шудани
// нақши нав корбар матни кӯҳна ё калиди хомро медид. Аз ин рӯ саҳифа ХУДИ
// қимати серверро ҳамчун матни мошинӣ нишон медиҳад ва ин ҷо танҳо тавсифи
// умумии филтр ҳаст.

import type { NotificationsNamespace } from "./types";

export const bulk: NotificationsNamespace = {
  tg: {
    // --- саҳифа ---
    "notifications.bulk.title": "Эълон ба харидорон",
    "notifications.bulk.subtitle":
      "Як хабар ба ҳамаи харидорони як лоиҳа, бино ё квартира. Фиристодан танҳо пас аз пешнамоиш имконпазир аст.",
    "notifications.bulk.permissionRequired":
      "Барои фиристодани эълони оммавӣ иҷозати алоҳида лозим аст — он аз иҷозати паёми якка ҷудост.",

    // --- қадамҳо ---
    "notifications.bulk.step.scope": "Қадами 1 — доира",
    "notifications.bulk.step.preview": "Қадами 2 — пешнамоиш",
    "notifications.bulk.step.confirm": "Қадами 3 — тасдиқ",
    "notifications.bulk.step.result": "Натиҷа",

    // --- доира ---
    "notifications.bulk.scope.title": "Доираи эълон",
    "notifications.bulk.scope.description":
      "Ҳадди ақал яке аз се майдонро пур кунед. Эълони бе доира манъ аст: он бесадо ба ҳамаи харидорони ширкат мерафт.",
    "notifications.bulk.scope.project": "Лоиҳа",
    "notifications.bulk.scope.building": "Бино",
    "notifications.bulk.scope.unit": "Квартира",
    "notifications.bulk.scope.placeholder": "Интихоб накардаед",
    "notifications.bulk.scope.required":
      "Лоиҳа, бино ё квартираро нишон диҳед — бе доира эълон фиристода намешавад.",
    "notifications.bulk.scope.hint":
      "Се майдонро якҷоя гузоштан мумкин аст: филтрҳо ҳамдигарро танг мекунанд.",
    "notifications.bulk.scope.loadError":
      "Рӯйхати объектҳо бор нашуд. Идентификаторро дастӣ навиштан мумкин нест — саҳифаро навсозӣ кунед.",
    "notifications.bulk.scope.empty": "Дар ин ширкат ҳанӯз объект нест.",

    // --- қолаб ---
    "notifications.bulk.template.title": "Қолаби паём",
    "notifications.bulk.template.description":
      "Эълон танҳо бо қолаби маркетингӣ фиристода мешавад. Матни он ҷойгиранда надорад: ҳеҷ маълумоти шахсӣ дар паём такрор намешавад, тафсилот дар кабинети харидор мемонад.",
    "notifications.bulk.template.code": "Коди қолаб",
    "notifications.bulk.template.notificationType": "Навъи сатри огоҳинома",

    // --- филтрҳо ---
    "notifications.bulk.filters.title": "Филтрҳои иловагӣ",
    "notifications.bulk.filters.description":
      "Ин филтрҳо ихтиёрианд. Агар онҳоро надиҳед, сервер пешфарзи худро истифода мебарад — танҳо алоқаҳои фаъоли харидорӣ.",
    "notifications.bulk.filters.roles": "Нақши харидор",
    "notifications.bulk.filters.linkStatuses": "Ҳолати алоқа",
    "notifications.bulk.filters.serverDefault":
      "Ҳоло пешфарзи сервер истифода мешавад — ҳеҷ филтри иловагӣ фиристода намешавад.",
    "notifications.bulk.filters.discover": "Рӯйхати қиматҳоро аз сервер гирифтан",
    "notifications.bulk.filters.discovering": "Аз сервер пурсида мешавад…",
    "notifications.bulk.filters.discoverHint":
      "Рӯйхати иҷозатдодашуда дар худи сервер аст ва мизоҷ онро тахмин намекунад. Пурсиш ҳеҷ паём намефиристад ва ҳеҷ сатр наменависад.",
    "notifications.bulk.filters.unknown":
      "Сервер рӯйхати қиматҳоро надод. Филтрҳо нишон дода намешаванд ва пешфарзи сервер бетағйир кор мекунад.",
    "notifications.bulk.filters.needScope":
      "Аввал доираро интихоб кунед — пурсиши қиматҳо низ доира талаб мекунад.",
    "notifications.bulk.filters.emptySelection":
      "Ҳадди ақал як қимат интихоб кунед ё филтрро тамоман хомӯш кунед: рӯйхати холӣ хатои сервер медиҳад.",
    "notifications.bulk.filters.enable": "Филтрро дастӣ гузоштан",

    // --- пешнамоиш ---
    "notifications.bulk.preview.title": "Пешнамоиш",
    "notifications.bulk.preview.description":
      "Пешнамоиш ҳеҷ сатр наменависад ва ҳеҷ паём намефиристад — вай танҳо рақам медиҳад.",
    "notifications.bulk.preview.run": "Пешнамоиш кардан",
    "notifications.bulk.preview.running": "Ҳисоб карда мешавад…",
    "notifications.bulk.preview.again": "Пешнамоишро такрор кардан",
    "notifications.bulk.preview.total": "Ҳамаи гирандагони доира",
    "notifications.bulk.preview.willSend": "Сатр сохта мешавад",
    "notifications.bulk.preview.allowed": "Фавран",
    "notifications.bulk.preview.deferred": "Бо таъхир (соати хомӯшӣ)",
    "notifications.bulk.preview.blocked": "Баста шуд",
    "notifications.bulk.preview.blockedConsent": "Розигии маркетингӣ нест",
    "notifications.bulk.preview.blockedPreference": "Гиранда каналро хомӯш кардааст",
    "notifications.bulk.preview.expires": "Плани пешнамоиш то ин вақт эътибор дорад",
    "notifications.bulk.preview.planId": "Рақами план",
    "notifications.bulk.preview.empty":
      "Дар ин доира ҳеҷ гиранда нест. Доираро иваз кунед — ин хато нест.",
    "notifications.bulk.preview.stale":
      "Доира ё филтр пас аз пешнамоиш тағйир ёфт. Рақамҳои поён ба ҳолати КӮҲНА тааллуқ доранд — пешнамоишро такрор кунед.",
    "notifications.bulk.preview.willSendHint":
      "Ин рақам сатрҳои огоҳиномаро мешуморад, на мактубҳои расида. Таҳвили берунӣ ба провайдер вобаста аст.",

    // --- намунаи қарорҳо ---
    "notifications.bulk.sample.title": "Намунаи қарорҳо",
    "notifications.bulk.sample.caption": "Ҷадвали намунаи қарорҳои пешнамоиш",
    "notifications.bulk.sample.hint":
      "Танҳо чанд сатри аввал ва танҳо идентификатор: пешнамоиш ба саволи «чанд нафар ва чаро» ҷавоб медиҳад, на «рӯйхатро ба ман деҳ». Почта ва телефон аз ин сарҳад умуман намебароянд.",
    "notifications.bulk.sample.recipient": "Идентификатори гиранда",
    "notifications.bulk.sample.outcome": "Қарор",
    "notifications.bulk.sample.reason": "Сабаб",

    // --- натиҷаи як гиранда ---
    "notifications.bulk.outcome.allowed": "Меравад",
    "notifications.bulk.outcome.blocked_consent": "Розигӣ нест",
    "notifications.bulk.outcome.blocked_preference": "Канал хомӯш аст",
    "notifications.bulk.outcome.deferred": "Бо таъхир",
    "notifications.bulk.outcome.unknown": "Қарори номаълум",

    // --- таҳвил ---
    "notifications.bulk.delivery.title": "Каналҳои таҳвил",
    "notifications.bulk.delivery.description":
      "Сатри огоҳинома ҳамеша сохта мешавад ва дар кабинети харидор дида мешавад. Каналҳои берунӣ (почта, SMS) аз ин ҷудоанд.",
    "notifications.bulk.delivery.demo":
      "Канал дар ҳолати намоишӣ аст: паём ба журнал навишта мешавад ва ба гиранда НАМЕРАСАД. Дар ин насб ба он такя накунед.",
    "notifications.bulk.delivery.unavailable":
      "Сервер эълон кард, ки ин канал дар муҳити ҷорӣ кор намекунад.",
    "notifications.bulk.delivery.unknown":
      "Реестри каналҳо аз сервер дастрас нест, бинобар ин мо кор кардани каналҳои беруниро тасдиқ карда наметавонем.",
    "notifications.bulk.delivery.noGuarantee":
      "Ин саҳифа «фиристода шуд» намегӯяд: вай мегӯяд, чанд сатр сохта шуд. Расидани мактуб ва SMS ба провайдери берунӣ вобаста аст ва дар ин ҷо кафолат дода намешавад.",

    // --- тасдиқ ---
    "notifications.bulk.confirm.title": "Тасдиқ ва фиристодан",
    "notifications.bulk.confirm.description":
      "Ин амал бебозгашт аст: паёми фиристодашуда пас гирифта намешавад.",
    "notifications.bulk.confirm.checkbox": "Ман рақамҳои пешнамоишро дидам ва фиристоданро тасдиқ мекунам",
    "notifications.bulk.confirm.send": "Фиристодан",
    "notifications.bulk.confirm.sending": "Фиристода мешавад…",
    "notifications.bulk.confirm.needPlan": "Аввал пешнамоиш кунед — бе он тугма кушода намешавад.",
    "notifications.bulk.confirm.nothingToSend":
      "Дар ин план ҳеҷ сатр сохта намешавад, бинобар ин фиристодан маъно надорад.",
    "notifications.bulk.confirm.idempotency":
      "Ҳар тасдиқ як калиди ягона мегирад. Клики дукарата ё навсозии саҳифа партияро такрор НАМЕКУНАД — ҳамон натиҷа бармегардад.",

    // --- натиҷа ---
    "notifications.bulk.result.title": "Натиҷаи фиристодан",
    "notifications.bulk.result.created": "Сатри огоҳинома сохта шуд",
    "notifications.bulk.result.blockedConsent": "Розигӣ надоштанд",
    "notifications.bulk.result.blockedPreference": "Каналро хомӯш карда буданд",
    "notifications.bulk.result.notEligible": "Дигар узви фаъоли ширкат нестанд",
    "notifications.bulk.result.duplicates": "Такрорӣ (аллакай сатр доштанд)",
    "notifications.bulk.result.blockedTotal": "Ҳамагӣ баста шуд",
    "notifications.bulk.result.alreadyExecuted":
      "Ин план АЛЛАКАЙ иҷро шуда буд. Рақамҳои поён ҳамон натиҷаи қаблӣ мебошанд — партия дубора нарафт.",
    "notifications.bulk.result.startNew": "Эълони нав",
    "notifications.bulk.result.hint":
      "Рақамҳо сатрҳои сохташударо мешуморанд. Ҳолати таҳвили ҳар канал дар журнали таҳвил дида мешавад.",
  },

  ru: {
    "notifications.bulk.title": "Объявление покупателям",
    "notifications.bulk.subtitle":
      "Одно сообщение всем покупателям проекта, здания или квартиры. Отправка возможна только после предпросмотра.",
    "notifications.bulk.permissionRequired":
      "Для массовой рассылки нужно отдельное право — оно отличается от права на одиночное сообщение.",

    "notifications.bulk.step.scope": "Шаг 1 — область",
    "notifications.bulk.step.preview": "Шаг 2 — предпросмотр",
    "notifications.bulk.step.confirm": "Шаг 3 — подтверждение",
    "notifications.bulk.step.result": "Результат",

    "notifications.bulk.scope.title": "Область объявления",
    "notifications.bulk.scope.description":
      "Заполните хотя бы одно из трёх полей. Объявление без области запрещено: оно молча ушло бы всем покупателям компании.",
    "notifications.bulk.scope.project": "Проект",
    "notifications.bulk.scope.building": "Здание",
    "notifications.bulk.scope.unit": "Квартира",
    "notifications.bulk.scope.placeholder": "Не выбрано",
    "notifications.bulk.scope.required":
      "Укажите проект, здание или квартиру — без области объявление не отправляется.",
    "notifications.bulk.scope.hint":
      "Поля можно комбинировать: фильтры сужают друг друга.",
    "notifications.bulk.scope.loadError":
      "Список объектов не загрузился. Ввести идентификатор вручную нельзя — обновите страницу.",
    "notifications.bulk.scope.empty": "В этой компании ещё нет объектов.",

    "notifications.bulk.template.title": "Шаблон сообщения",
    "notifications.bulk.template.description":
      "Объявление отправляется только маркетинговым шаблоном. В его тексте нет подстановок: никакие персональные данные не дублируются, детали остаются в кабинете покупателя.",
    "notifications.bulk.template.code": "Код шаблона",
    "notifications.bulk.template.notificationType": "Тип строки уведомления",

    "notifications.bulk.filters.title": "Дополнительные фильтры",
    "notifications.bulk.filters.description":
      "Фильтры необязательны. Если их не передать, сервер применит свои значения по умолчанию — только активные покупательские связи.",
    "notifications.bulk.filters.roles": "Роль покупателя",
    "notifications.bulk.filters.linkStatuses": "Статус связи",
    "notifications.bulk.filters.serverDefault":
      "Сейчас действуют значения по умолчанию — дополнительные фильтры не отправляются.",
    "notifications.bulk.filters.discover": "Запросить список значений у сервера",
    "notifications.bulk.filters.discovering": "Запрашиваем у сервера…",
    "notifications.bulk.filters.discoverHint":
      "Список допустимых значений хранится на сервере, клиент его не угадывает. Запрос ничего не отправляет и ничего не записывает.",
    "notifications.bulk.filters.unknown":
      "Сервер не вернул список значений. Фильтры не показываются, значения по умолчанию продолжают действовать.",
    "notifications.bulk.filters.needScope":
      "Сначала выберите область — запрос значений тоже требует области.",
    "notifications.bulk.filters.emptySelection":
      "Выберите хотя бы одно значение или отключите фильтр: пустой список сервер отклонит.",
    "notifications.bulk.filters.enable": "Задать фильтр вручную",

    "notifications.bulk.preview.title": "Предпросмотр",
    "notifications.bulk.preview.description":
      "Предпросмотр ничего не записывает и ничего не отправляет — он только считает.",
    "notifications.bulk.preview.run": "Выполнить предпросмотр",
    "notifications.bulk.preview.running": "Идёт подсчёт…",
    "notifications.bulk.preview.again": "Повторить предпросмотр",
    "notifications.bulk.preview.total": "Всего получателей в области",
    "notifications.bulk.preview.willSend": "Будет создано строк",
    "notifications.bulk.preview.allowed": "Сразу",
    "notifications.bulk.preview.deferred": "С задержкой (тихие часы)",
    "notifications.bulk.preview.blocked": "Заблокировано",
    "notifications.bulk.preview.blockedConsent": "Нет маркетингового согласия",
    "notifications.bulk.preview.blockedPreference": "Получатель отключил канал",
    "notifications.bulk.preview.expires": "План предпросмотра действует до",
    "notifications.bulk.preview.planId": "Номер плана",
    "notifications.bulk.preview.empty":
      "В этой области нет получателей. Измените область — это не ошибка.",
    "notifications.bulk.preview.stale":
      "Область или фильтр изменились после предпросмотра. Числа ниже относятся к СТАРОМУ состоянию — повторите предпросмотр.",
    "notifications.bulk.preview.willSendHint":
      "Это число считает строки уведомлений, а не доставленные письма. Внешняя доставка зависит от провайдера.",

    "notifications.bulk.sample.title": "Пример решений",
    "notifications.bulk.sample.caption": "Таблица примеров решений предпросмотра",
    "notifications.bulk.sample.hint":
      "Только несколько первых строк и только идентификаторы: предпросмотр отвечает на вопрос «сколько и почему», а не «выдай список». Почта и телефон через эту границу не проходят.",
    "notifications.bulk.sample.recipient": "Идентификатор получателя",
    "notifications.bulk.sample.outcome": "Решение",
    "notifications.bulk.sample.reason": "Причина",

    "notifications.bulk.outcome.allowed": "Уйдёт",
    "notifications.bulk.outcome.blocked_consent": "Нет согласия",
    "notifications.bulk.outcome.blocked_preference": "Канал отключён",
    "notifications.bulk.outcome.deferred": "С задержкой",
    "notifications.bulk.outcome.unknown": "Неизвестное решение",

    "notifications.bulk.delivery.title": "Каналы доставки",
    "notifications.bulk.delivery.description":
      "Строка уведомления создаётся всегда и видна в кабинете покупателя. Внешние каналы (почта, SMS) — это отдельный вопрос.",
    "notifications.bulk.delivery.demo":
      "Канал в демонстрационном режиме: сообщение пишется в журнал и до получателя НЕ доходит. В этой установке на него полагаться нельзя.",
    "notifications.bulk.delivery.unavailable":
      "Сервер сообщил, что этот канал в текущей среде не работает.",
    "notifications.bulk.delivery.unknown":
      "Реестр каналов недоступен, поэтому мы не можем подтвердить работу внешних каналов.",
    "notifications.bulk.delivery.noGuarantee":
      "Эта страница не говорит «отправлено»: она говорит, сколько строк создано. Доставка писем и SMS зависит от внешнего провайдера и здесь не гарантируется.",

    "notifications.bulk.confirm.title": "Подтверждение и отправка",
    "notifications.bulk.confirm.description":
      "Действие необратимо: отправленное сообщение вернуть нельзя.",
    "notifications.bulk.confirm.checkbox": "Я видел числа предпросмотра и подтверждаю отправку",
    "notifications.bulk.confirm.send": "Отправить",
    "notifications.bulk.confirm.sending": "Отправляем…",
    "notifications.bulk.confirm.needPlan": "Сначала выполните предпросмотр — без него кнопка закрыта.",
    "notifications.bulk.confirm.nothingToSend":
      "По этому плану не будет создано ни одной строки, отправлять нечего.",
    "notifications.bulk.confirm.idempotency":
      "Каждое подтверждение получает уникальный ключ. Двойной клик или перезагрузка страницы рассылку НЕ повторят — вернётся тот же результат.",

    "notifications.bulk.result.title": "Результат отправки",
    "notifications.bulk.result.created": "Создано строк уведомлений",
    "notifications.bulk.result.blockedConsent": "Без согласия",
    "notifications.bulk.result.blockedPreference": "Отключили канал",
    "notifications.bulk.result.notEligible": "Больше не активные участники компании",
    "notifications.bulk.result.duplicates": "Дубли (строка уже была)",
    "notifications.bulk.result.blockedTotal": "Всего заблокировано",
    "notifications.bulk.result.alreadyExecuted":
      "Этот план УЖЕ выполнялся. Числа ниже — тот же прежний результат, рассылка второй раз не ушла.",
    "notifications.bulk.result.startNew": "Новое объявление",
    "notifications.bulk.result.hint":
      "Числа считают созданные строки. Состояние доставки по каждому каналу видно в журнале доставки.",
  },

  en: {
    "notifications.bulk.title": "Customer announcement",
    "notifications.bulk.subtitle":
      "One message to every buyer of a project, building or unit. Sending is only possible after a preview.",
    "notifications.bulk.permissionRequired":
      "Bulk sending needs its own permission — it is separate from the single-message one.",

    "notifications.bulk.step.scope": "Step 1 — scope",
    "notifications.bulk.step.preview": "Step 2 — preview",
    "notifications.bulk.step.confirm": "Step 3 — confirmation",
    "notifications.bulk.step.result": "Result",

    "notifications.bulk.scope.title": "Announcement scope",
    "notifications.bulk.scope.description":
      "Fill in at least one of the three fields. An announcement without a scope is refused: it would silently reach every buyer of the company.",
    "notifications.bulk.scope.project": "Project",
    "notifications.bulk.scope.building": "Building",
    "notifications.bulk.scope.unit": "Unit",
    "notifications.bulk.scope.placeholder": "Not selected",
    "notifications.bulk.scope.required":
      "Pick a project, building or unit — without a scope nothing is sent.",
    "notifications.bulk.scope.hint": "Fields can be combined: the filters narrow each other.",
    "notifications.bulk.scope.loadError":
      "The object lists failed to load. Identifiers cannot be typed by hand — reload the page.",
    "notifications.bulk.scope.empty": "This company has no objects yet.",

    "notifications.bulk.template.title": "Message template",
    "notifications.bulk.template.description":
      "An announcement is only sent with a marketing template. Its text has no placeholders: no personal data is duplicated, the details stay in the buyer portal.",
    "notifications.bulk.template.code": "Template code",
    "notifications.bulk.template.notificationType": "Notification row type",

    "notifications.bulk.filters.title": "Extra filters",
    "notifications.bulk.filters.description":
      "These filters are optional. If you omit them the server applies its own defaults — active buyer links only.",
    "notifications.bulk.filters.roles": "Buyer role",
    "notifications.bulk.filters.linkStatuses": "Link status",
    "notifications.bulk.filters.serverDefault":
      "Server defaults are in effect — no extra filter is sent.",
    "notifications.bulk.filters.discover": "Ask the server for the allowed values",
    "notifications.bulk.filters.discovering": "Asking the server…",
    "notifications.bulk.filters.discoverHint":
      "The allowed values live on the server and the client never guesses them. The probe sends no message and writes no row.",
    "notifications.bulk.filters.unknown":
      "The server did not return the value list. Filters stay hidden and the server defaults keep working.",
    "notifications.bulk.filters.needScope":
      "Choose a scope first — the value probe needs a scope as well.",
    "notifications.bulk.filters.emptySelection":
      "Pick at least one value or turn the filter off: an empty list is rejected by the server.",
    "notifications.bulk.filters.enable": "Set the filter manually",

    "notifications.bulk.preview.title": "Preview",
    "notifications.bulk.preview.description":
      "The preview writes no row and sends no message — it only counts.",
    "notifications.bulk.preview.run": "Run the preview",
    "notifications.bulk.preview.running": "Counting…",
    "notifications.bulk.preview.again": "Run the preview again",
    "notifications.bulk.preview.total": "All recipients in scope",
    "notifications.bulk.preview.willSend": "Rows that will be created",
    "notifications.bulk.preview.allowed": "Immediately",
    "notifications.bulk.preview.deferred": "Deferred (quiet hours)",
    "notifications.bulk.preview.blocked": "Blocked",
    "notifications.bulk.preview.blockedConsent": "No marketing consent",
    "notifications.bulk.preview.blockedPreference": "Recipient disabled the channel",
    "notifications.bulk.preview.expires": "The preview plan is valid until",
    "notifications.bulk.preview.planId": "Plan id",
    "notifications.bulk.preview.empty":
      "There is no recipient in this scope. Change the scope — this is not an error.",
    "notifications.bulk.preview.stale":
      "The scope or filter changed after the preview. The numbers below belong to the OLD state — run the preview again.",
    "notifications.bulk.preview.willSendHint":
      "This number counts notification rows, not delivered letters. External delivery depends on the provider.",

    "notifications.bulk.sample.title": "Sample decisions",
    "notifications.bulk.sample.caption": "Table of sample preview decisions",
    "notifications.bulk.sample.hint":
      "Only the first few rows and only identifiers: a preview answers «how many and why», not «hand me the list». Email and phone never cross this boundary.",
    "notifications.bulk.sample.recipient": "Recipient id",
    "notifications.bulk.sample.outcome": "Decision",
    "notifications.bulk.sample.reason": "Reason",

    "notifications.bulk.outcome.allowed": "Will be sent",
    "notifications.bulk.outcome.blocked_consent": "No consent",
    "notifications.bulk.outcome.blocked_preference": "Channel disabled",
    "notifications.bulk.outcome.deferred": "Deferred",
    "notifications.bulk.outcome.unknown": "Unknown decision",

    "notifications.bulk.delivery.title": "Delivery channels",
    "notifications.bulk.delivery.description":
      "The notification row is always created and is visible in the buyer portal. External channels (email, SMS) are a separate question.",
    "notifications.bulk.delivery.demo":
      "The channel is in demo mode: the message goes to the log and NEVER reaches the recipient. Do not rely on it in this installation.",
    "notifications.bulk.delivery.unavailable":
      "The server stated that this channel does not work in the current environment.",
    "notifications.bulk.delivery.unknown":
      "The channel registry is unavailable, so we cannot confirm that the external channels work.",
    "notifications.bulk.delivery.noGuarantee":
      "This page never says «sent»: it says how many rows were created. Email and SMS delivery depends on an external provider and is not guaranteed here.",

    "notifications.bulk.confirm.title": "Confirm and send",
    "notifications.bulk.confirm.description":
      "The action is irreversible: a sent message cannot be recalled.",
    "notifications.bulk.confirm.checkbox": "I have seen the preview numbers and confirm the send",
    "notifications.bulk.confirm.send": "Send",
    "notifications.bulk.confirm.sending": "Sending…",
    "notifications.bulk.confirm.needPlan": "Run the preview first — without it the button stays closed.",
    "notifications.bulk.confirm.nothingToSend":
      "This plan creates no row at all, so there is nothing to send.",
    "notifications.bulk.confirm.idempotency":
      "Every confirmation gets a unique key. A double click or a page reload does NOT repeat the batch — the same result comes back.",

    "notifications.bulk.result.title": "Send result",
    "notifications.bulk.result.created": "Notification rows created",
    "notifications.bulk.result.blockedConsent": "Had no consent",
    "notifications.bulk.result.blockedPreference": "Had disabled the channel",
    "notifications.bulk.result.notEligible": "No longer active members of the company",
    "notifications.bulk.result.duplicates": "Duplicates (a row already existed)",
    "notifications.bulk.result.blockedTotal": "Blocked in total",
    "notifications.bulk.result.alreadyExecuted":
      "This plan had ALREADY been executed. The numbers below are that earlier result — the batch did not go out twice.",
    "notifications.bulk.result.startNew": "New announcement",
    "notifications.bulk.result.hint":
      "The numbers count created rows. Per-channel delivery state is visible in the delivery log.",
  },
};
