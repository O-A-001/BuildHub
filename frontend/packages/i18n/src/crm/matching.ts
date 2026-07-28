// Матнҳои домени «matching» (интихоби объект) ВА домени «таваҷҷуҳ ба объект».
//
// ЧАРО ДУ ДОМЕН ДАР ЯК NAMESPACE. Экрани интихоби объект ва рӯйхати таваҷҷуҳҳо
// як ҷараёни кории ягона мебошанд: агент объектро меёбад, ба он таваҷҷуҳ илова
// мекунад, онро асосӣ мекунад ё рад мекунад. Тақсими онҳо ба ду файл маънои
// онро медошт, ки диалоги «илова кардани таваҷҷуҳ» матни худро аз ду ҷои
// гуногун мегирад. Ҳамаи калидҳо префикси `crm.matching.` доранд, ба ғайр аз
// `crm.enum.unit_interest.*` — он қарордоди `resolveCrmLabel` аст (ниг.
// `useCrmDictionaries`), ки аввал маҳз ҳамин шакли калидро меҷӯяд.
//
// ПАРИТЕТИ ЗАБОНҲО ДАР КОМПИЛЯТСИЯ САНҶИДА МЕШАВАД. `tg` сарчашмаи калидҳост;
// `ru` ва `en` ҳамчун `Record<MatchingKey, string>` эълон шудаанд, бинобар ин
// калиди фаромӯшшуда ё калиди изофӣ ХАТОИ TypeScript медиҳад — на хатои тест
// дар CI, вақте ки сабабро аллакай ёфтан душвор аст.
//
// ҲЕҶ PLACEHOLDER. Пакет функсияи интерполятсия НАДОРАД ва parity-тест сатри
// `{param}`-дорро рад мекунад — вагарна корбар `{count}`-и ҳалнашударо медид.
// Барои ҳамин ҳар матн ҶУМЛАИ ПУРРА аст, ва рақамҳо дар компонент ба он
// ҲАМРОҲ карда мешаванд. Ҷумлаҳое, ки бо `:` тамом мешаванд, қасдан чунинанд:
// пас аз онҳо қимати аз сервер омада гузошта мешавад.

import type { CrmNamespace } from "./types";

const tg = {
  // --- саҳифа ---
  "crm.matching.title": "Интихоби объект",
  "crm.matching.subtitle": "Объектҳои мувофиқи хоҳишҳои муштарӣ",
  "crm.matching.backToLead": "Ба lead баргаштан",
  "crm.matching.breadcrumb.leads": "Lead-ҳо",
  "crm.matching.breadcrumb.lead": "Lead",
  "crm.matching.forbiddenTitle": "Интихоби объект дастрас нест",
  "crm.matching.forbiddenMessage":
    "Барои дидани натиҷа ҳам иҷозати дидани lead ва ҳам иҷозати дидани инвентар лозим аст.",
  "crm.matching.leadNotFound": "Ин lead ёфт нашуд ё аз ширкати дигар аст.",

  // --- хоҳишҳои муштарӣ ---
  "crm.matching.preferences.title": "Хоҳишҳои муштарӣ",
  "crm.matching.preferences.hint":
    "Муҳаррик маҳз ҳамин хоҳишҳоро ба ҳисоб мегирад. Хоҳиши холӣ хол намекоҳонад — он омил умуман ҳисоб намешавад.",
  "crm.matching.preferences.empty": "Барои ин lead ягон хоҳиш сабт нашудааст",
  "crm.matching.preferences.emptyHint":
    "Бе хоҳиш ҳамаи объектҳо холи 0 мегиранд. Аввал хоҳишҳоро дар саҳифаи lead пур кунед.",
  "crm.matching.preferences.budget": "Буҷа",
  "crm.matching.preferences.price": "Нархи дархостшуда",
  "crm.matching.preferences.priceNote":
    "Агар нархи дархостшуда пур бошад, муҳаррик буҷаро ба назар намегирад.",
  "crm.matching.preferences.area": "Масоҳат",
  "crm.matching.preferences.rooms": "Ҳуҷраҳо",
  "crm.matching.preferences.floor": "Ошёна",
  "crm.matching.preferences.project": "Лоиҳаи дилхоҳ",
  "crm.matching.preferences.unitType": "Навъи объект",
  "crm.matching.preferences.location": "Ҷойгиршавӣ",
  "crm.matching.preferences.features": "Хусусиятҳо",
  "crm.matching.preferences.rangeFrom": "аз",
  "crm.matching.preferences.rangeTo": "то",

  // --- филтрҳо ---
  "crm.matching.filters.summary": "Филтрҳои ҷустуҷӯ",
  "crm.matching.filters.project": "Лоиҳа",
  "crm.matching.filters.building": "Бино",
  "crm.matching.filters.anyOption": "Ҳама",
  "crm.matching.filters.statuses": "Ҳолати объект",
  "crm.matching.filters.statusesHint":
    "Бе интихоб танҳо объектҳои дастрас нишон дода мешаванд. Сервер метавонад ҳолатҳои аз бозор баромадаро аз натиҷа хориҷ кунад.",
  "crm.matching.filters.limit": "Ҳудуди номзадҳо",
  "crm.matching.filters.limitHint":
    "Чанд объект барои холгузорӣ гирифта шавад. Рақами калон натиҷаро пурратар, вале дархостро вазнинтар мекунад.",
  "crm.matching.filters.pageSize": "Дар як саҳифа",
  "crm.matching.filters.apply": "Ҷустуҷӯ",
  "crm.matching.filters.reset": "Ба ҳолати аввал",

  // --- вазнҳо ---
  "crm.matching.weights.title": "Вазни омилҳо",
  "crm.matching.weights.summary": "Вазнҳоро танзим кардан",
  "crm.matching.weights.serverDefaults": "Вазнҳои пешфарзи сервер",
  "crm.matching.weights.custom": "Вазнҳои худам",
  "crm.matching.weights.hint":
    "Вазн нисбат аст, на фоиз: нархи 3 ва масоҳати 1 ҳамон маънои нархи 75 ва масоҳати 25-ро дорад. Сервер онҳоро худаш нормализатсия мекунад.",
  "crm.matching.weights.zeroHint":
    "Омили вазни 0-дошта ба хол дохил намешавад, вале сабаби он ба ҳар ҳол нишон дода мешавад.",
  "crm.matching.weights.reset": "Ба вазнҳои сервер баргаштан",
  "crm.matching.weights.field": "Вазни омил",

  // --- омилҳо ---
  "crm.matching.factor.price": "Нарх",
  "crm.matching.factor.area": "Масоҳат",
  "crm.matching.factor.rooms": "Ҳуҷраҳо",
  "crm.matching.factor.project": "Лоиҳа ва навъ",
  "crm.matching.factor.floor": "Ошёна",
  "crm.matching.factor.features": "Хусусиятҳо",

  // --- натиҷа ---
  "crm.matching.results.title": "Натиҷаи мутобиқат",
  "crm.matching.results.count": "Ёфт шуд",
  "crm.matching.results.empty": "Ягон объекти мувофиқ ёфт нашуд",
  "crm.matching.results.emptyHint": "Филтрҳоро васеътар кунед ё ҳудуди номзадҳоро зиёд кунед.",
  "crm.matching.results.errorTitle": "Натиҷаро гирифтан нашуд",
  "crm.matching.results.serverTruth":
    "Хол ва сабабҳоро сервер ҳисоб мекунад; ҳамон дархост ҳамеша ҳамон натиҷаро медиҳад.",
  "crm.matching.results.score": "Хол",
  "crm.matching.results.matched": "Мувофиқ",
  "crm.matching.results.mismatched": "Номувофиқ",
  "crm.matching.results.noReasons": "Сабаб нишон дода нашуд",
  "crm.matching.results.reasonsFor": "Сабабҳои объект",
  "crm.matching.live.loading": "Натиҷа бор мешавад",
  "crm.matching.live.loaded": "Натиҷа нав шуд; объектҳо",

  // --- маълумоти объект ---
  "crm.matching.unit.number": "Объект",
  "crm.matching.unit.project": "Лоиҳа",
  "crm.matching.unit.building": "Бино",
  "crm.matching.unit.area": "Масоҳат",
  "crm.matching.unit.areaUnit": "м²",
  "crm.matching.unit.rooms": "Ҳуҷраҳо",
  "crm.matching.unit.bedrooms": "Хонаи хоб",
  "crm.matching.unit.floor": "Ошёна",
  "crm.matching.unit.finishing": "Ороиш",
  "crm.matching.unit.view": "Манзара",
  "crm.matching.unit.price": "Нарх",
  "crm.matching.unit.pricePerM2": "Нархи 1 м²",
  "crm.matching.unit.status": "Ҳолат",
  "crm.matching.unit.availability": "Дастрас аз",
  "crm.matching.unit.open": "Кушодани объект",

  // --- амалҳо ---
  "crm.matching.action.addInterest": "Илова кардани таваҷҷуҳ",
  "crm.matching.action.addInterestBlocked":
    "Таваҷҷуҳ илова карда намешавад: ё иҷозат нест, ё он аллакай сабт шудааст.",
  "crm.matching.action.createHold": "Банди муваққатӣ",
  "crm.matching.action.createHoldBlocked":
    "Банди муваққатӣ дастрас нест: ё иҷозат нест, ё объект озод нест.",
  "crm.matching.action.scheduleShowing": "Таъини намоиш",
  "crm.matching.action.compareAdd": "Ба муқоиса",
  "crm.matching.action.compareRemove": "Аз муқоиса баровардан",

  // --- муқоиса ---
  "crm.matching.compare.title": "Муқоисаи объектҳо",
  "crm.matching.compare.hint": "Объектҳои интихобшуда паҳлӯ ба паҳлӯ муқоиса мешаванд.",
  "crm.matching.compare.limit": "Ҳудуди муқоиса",
  "crm.matching.compare.empty": "Ягон объект интихоб нашудааст",
  "crm.matching.compare.emptyHint": "Дар кортҳои натиҷа «Ба муқоиса»-ро пахш кунед.",
  "crm.matching.compare.selected": "Интихобшуда",
  "crm.matching.compare.clear": "Интихобро тоза кардан",
  "crm.matching.compare.full": "Ҳудуди муқоиса пур шуд",

  // --- таваҷҷуҳҳои ин муштарӣ ---
  "crm.matching.interests.title": "Таваҷҷуҳи ин муштарӣ",
  "crm.matching.interests.hint":
    "Ҳар сатр объектеро нишон медиҳад, ки ба муштарӣ пешниҳод шудааст, ва ҳолати ҳозираи он интихобро.",
  "crm.matching.interests.empty": "Ҳанӯз ягон таваҷҷуҳ сабт нашудааст",
  "crm.matching.interests.emptyHint":
    "Объекти мувофиқро аз рӯйхати боло интихоб карда, «Илова кардани таваҷҷуҳ»-ро пахш кунед.",
  "crm.matching.interests.errorTitle": "Рӯйхати таваҷҷуҳҳо бор нашуд",
  "crm.matching.interests.level": "Сатҳи таваҷҷуҳ",
  "crm.matching.interests.primary": "Асосӣ",
  "crm.matching.interests.rejectedBadge": "Радшуда",
  "crm.matching.interests.note": "Ёддошт",
  "crm.matching.interests.quotedPrice": "Нархи эълоншуда",
  "crm.matching.interests.source": "Манбаъ",
  "crm.matching.interests.createdAt": "Сабт шуд",
  "crm.matching.interests.rejectedAt": "Рад шуд",
  "crm.matching.interests.rejectionReason": "Сабаби рад",
  "crm.matching.interests.showInactive": "Радшударо нишон додан",
  "crm.matching.interests.countLabel": "Ҳамагӣ таваҷҷуҳ",

  // --- snapshot ---
  "crm.matching.snapshot.title": "Нусхаи лаҳзаи пешниҳод",
  "crm.matching.snapshot.show": "Нусхаро нишон додан",
  "crm.matching.snapshot.hide": "Нусхаро пинҳон кардан",
  "crm.matching.snapshot.why":
    "Ин нусха ТАҒЙИРНОПАЗИР аст: он маҳз он чиро сабт кардааст, ки дар лаҳзаи пешниҳод ба муштарӣ гуфта шуд. Нархи ҷории объект метавонад дигар бошад — ин хато нест ва ислоҳ талаб намекунад.",
  "crm.matching.snapshot.capturedAt": "Гирифта шуд",
  "crm.matching.snapshot.empty": "Нусха дастрас нест",
  "crm.matching.snapshot.priceSection": "Нарх дар лаҳзаи пешниҳод",
  "crm.matching.snapshot.unitSection": "Объект дар лаҳзаи пешниҳод",
  "crm.matching.snapshot.basePrice": "Нархи асосӣ",
  "crm.matching.snapshot.discountAmount": "Тахфиф",
  "crm.matching.snapshot.finalPrice": "Нархи ниҳоӣ",
  "crm.matching.snapshot.pricePerM2": "Нархи 1 м²",
  "crm.matching.snapshot.currentPriceNote": "Нархи ҷории объект",

  // --- диалогҳо ---
  "crm.matching.dialog.addTitle": "Илова кардани таваҷҷуҳ",
  "crm.matching.dialog.addConfirm": "Сабт кардан",
  "crm.matching.dialog.addUnit": "Объект",
  "crm.matching.dialog.levelLabel": "Сатҳи таваҷҷуҳ",
  "crm.matching.dialog.levelHelp": "Рӯйхат аз танзимоти сервер меояд.",
  "crm.matching.dialog.noteLabel": "Ёддошт",
  "crm.matching.dialog.noteHelp": "То 512 аломат. Танҳо барои дастаи фурӯш намоён аст.",
  "crm.matching.dialog.quotedPriceLabel": "Нархи ба муштарӣ эълоншуда",
  "crm.matching.dialog.quotedPriceHelp":
    "Агар холӣ монад, танҳо нархи объект дар нусхаи лаҳза сабт мешавад.",
  "crm.matching.dialog.forceLabel": "Ба ҳар ҳол сабт кардан",
  "crm.matching.dialog.forceHelp":
    "Сервер ин объектро барои таваҷҷуҳи нав рад кард, вале иҷозат медиҳад, ки амал бо ҷавобгарии шумо иҷро шавад.",
  "crm.matching.dialog.rejectTitle": "Рад кардани таваҷҷуҳ",
  "crm.matching.dialog.rejectConfirm": "Рад кардан",
  "crm.matching.dialog.rejectReasonLabel": "Сабаби рад",
  "crm.matching.dialog.rejectReasonHelp":
    "Сабаб ҳатмист: маҳз он ба ҳисоботи «чаро муштарӣ ин объектро нагирифт» меравад.",
  "crm.matching.dialog.restoreTitle": "Барқарор кардани таваҷҷуҳ",
  "crm.matching.dialog.restoreConfirm": "Барқарор кардан",
  "crm.matching.dialog.restoreMessage":
    "Таваҷҷуҳ дубора фаъол мешавад. Аломати «асосӣ» БАРНАМЕГАРДАД — онро алоҳида гузоштан лозим меояд.",
  "crm.matching.dialog.primaryTitle": "Объекти асосӣ кардан",
  "crm.matching.dialog.primaryConfirm": "Асосӣ кардан",
  "crm.matching.dialog.primaryMessage":
    "Объекти асосии пешинаи ин deal худ аз худ аз ҳисоб бароварда мешавад.",
  "crm.matching.dialog.reasonOptional": "Сабаб (ихтиёрӣ)",

  // --- огоҳиҳои сиёсати ҳолат ---
  "crm.matching.warning.title": "Таваҷҷуҳ сабт шуд, вале бо эрод",
  "crm.matching.warning.unit_busy": "Объект ҳоло машғул ё баста аст — дастрасии он кафолат нест.",
  "crm.matching.warning.unit_closed":
    "Объект аз бозор баромадааст — сабт бо ҷавобгарии иҷрокунанда шуд.",

  // --- сатҳҳои таваҷҷуҳ (қарордоди `resolveCrmLabel`) ---
  "crm.matching.level.viewed": "Дида баромад",
  "crm.matching.level.interested": "Таваҷҷуҳ дорад",
  "crm.matching.level.shortlisted": "Ба рӯйхати кӯтоҳ",
  "crm.matching.level.preferred": "Дилхоҳ",
  "crm.matching.level.rejected": "Рад кард",

  // --- сабабҳои мутобиқат (матни тоҷикӣ айнан аз `matching._MESSAGES`) ---
  "crm.matching.reason.price_in_range": "Нарх дар доираи буҷаи муштарӣ аст:",
  "crm.matching.reason.price_above": "Нарх аз ҳадди болои буҷа зиёд аст; фарқ:",
  "crm.matching.reason.price_below": "Нарх аз ҳадди поёни дархостшуда кам аст; фарқ:",
  "crm.matching.reason.price_unknown": "Нархи объект муайян нашудааст.",
  "crm.matching.reason.area_in_range": "Масоҳат ба хоҳиши муштарӣ мувофиқ аст:",
  "crm.matching.reason.area_above": "Масоҳат аз хоҳиши муштарӣ зиёд аст; фарқ:",
  "crm.matching.reason.area_below": "Масоҳат аз хоҳиши муштарӣ кам аст; фарқ:",
  "crm.matching.reason.area_unknown": "Масоҳати объект нишон дода нашудааст.",
  "crm.matching.reason.rooms_match": "Шумораи ҳуҷраҳо ба хоҳиши муштарӣ мувофиқ аст:",
  "crm.matching.reason.rooms_more": "Ҳуҷраҳо аз хоҳиши муштарӣ зиёданд; фарқ:",
  "crm.matching.reason.rooms_fewer": "Ҳуҷраҳо аз хоҳиши муштарӣ каманд; фарқ:",
  "crm.matching.reason.rooms_unknown": "Шумораи ҳуҷраҳои объект нишон дода нашудааст.",
  "crm.matching.reason.project_match": "Объект дар лоиҳаи дархостшуда ҷойгир аст.",
  "crm.matching.reason.project_mismatch": "Объект дар лоиҳаи дигар ҷойгир аст.",
  "crm.matching.reason.unit_type_match": "Навъи объект ба дархости муштарӣ мувофиқ аст.",
  "crm.matching.reason.unit_type_mismatch": "Навъи объект аз дархости муштарӣ фарқ мекунад.",
  "crm.matching.reason.project_and_type_match": "Ҳам лоиҳа ва ҳам навъи объект мувофиқанд.",
  "crm.matching.reason.floor_in_range": "Ошёна ба хоҳиши муштарӣ мувофиқ аст:",
  "crm.matching.reason.floor_above": "Ошёна аз хоҳиши муштарӣ баландтар аст; фарқ:",
  "crm.matching.reason.floor_below": "Ошёна аз хоҳиши муштарӣ поёнтар аст; фарқ:",
  "crm.matching.reason.floor_unknown": "Ошёнаи объект нишон дода нашудааст.",
  "crm.matching.reason.features_all_match": "Ҳамаи хусусиятҳои дархостшуда мавҷуданд; шумора:",
  "crm.matching.reason.features_partial":
    "Як қисми хусусиятҳои дархостшуда мавҷуд нест; намерасад:",
  "crm.matching.reason.features_none":
    "Ҳеҷ яке аз хусусиятҳои дархостшуда мавҷуд нест; дархост шуд:",
} satisfies Record<string, string>;

/** Калидҳои namespace — сарчашмаи паритети се забон. */
type MatchingKey = keyof typeof tg;

const ru: Record<MatchingKey, string> = {
  "crm.matching.title": "Подбор объекта",
  "crm.matching.subtitle": "Объекты, подходящие под пожелания клиента",
  "crm.matching.backToLead": "Вернуться к лиду",
  "crm.matching.breadcrumb.leads": "Лиды",
  "crm.matching.breadcrumb.lead": "Лид",
  "crm.matching.forbiddenTitle": "Подбор объектов недоступен",
  "crm.matching.forbiddenMessage":
    "Чтобы видеть результат, нужны права и на просмотр лида, и на просмотр инвентаря.",
  "crm.matching.leadNotFound": "Лид не найден или принадлежит другой компании.",

  "crm.matching.preferences.title": "Пожелания клиента",
  "crm.matching.preferences.hint":
    "Движок учитывает именно эти пожелания. Пустое пожелание не снижает балл — такой фактор просто не участвует в расчёте.",
  "crm.matching.preferences.empty": "Для этого лида не заполнено ни одного пожелания",
  "crm.matching.preferences.emptyHint":
    "Без пожеланий все объекты получат 0 баллов. Сначала заполните пожелания на странице лида.",
  "crm.matching.preferences.budget": "Бюджет",
  "crm.matching.preferences.price": "Запрошенная цена",
  "crm.matching.preferences.priceNote":
    "Если запрошенная цена заполнена, бюджет движком не учитывается.",
  "crm.matching.preferences.area": "Площадь",
  "crm.matching.preferences.rooms": "Комнаты",
  "crm.matching.preferences.floor": "Этаж",
  "crm.matching.preferences.project": "Желаемый проект",
  "crm.matching.preferences.unitType": "Тип объекта",
  "crm.matching.preferences.location": "Расположение",
  "crm.matching.preferences.features": "Характеристики",
  "crm.matching.preferences.rangeFrom": "от",
  "crm.matching.preferences.rangeTo": "до",

  "crm.matching.filters.summary": "Фильтры поиска",
  "crm.matching.filters.project": "Проект",
  "crm.matching.filters.building": "Здание",
  "crm.matching.filters.anyOption": "Все",
  "crm.matching.filters.statuses": "Статус объекта",
  "crm.matching.filters.statusesHint":
    "Без выбора показываются только доступные объекты. Сервер может исключить из результата объекты, снятые с продажи.",
  "crm.matching.filters.limit": "Лимит кандидатов",
  "crm.matching.filters.limitHint":
    "Сколько объектов брать для оценки. Большее число даёт более полный результат, но утяжеляет запрос.",
  "crm.matching.filters.pageSize": "На странице",
  "crm.matching.filters.apply": "Найти",
  "crm.matching.filters.reset": "Сбросить",

  "crm.matching.weights.title": "Веса факторов",
  "crm.matching.weights.summary": "Настроить веса",
  "crm.matching.weights.serverDefaults": "Веса сервера по умолчанию",
  "crm.matching.weights.custom": "Свои веса",
  "crm.matching.weights.hint":
    "Вес — это соотношение, а не процент: цена 3 и площадь 1 означают то же, что цена 75 и площадь 25. Сервер нормализует их сам.",
  "crm.matching.weights.zeroHint":
    "Фактор с весом 0 не влияет на балл, но его причина всё равно показывается.",
  "crm.matching.weights.reset": "Вернуть веса сервера",
  "crm.matching.weights.field": "Вес фактора",

  "crm.matching.factor.price": "Цена",
  "crm.matching.factor.area": "Площадь",
  "crm.matching.factor.rooms": "Комнаты",
  "crm.matching.factor.project": "Проект и тип",
  "crm.matching.factor.floor": "Этаж",
  "crm.matching.factor.features": "Характеристики",

  "crm.matching.results.title": "Результат подбора",
  "crm.matching.results.count": "Найдено",
  "crm.matching.results.empty": "Подходящих объектов не найдено",
  "crm.matching.results.emptyHint": "Расширьте фильтры или увеличьте лимит кандидатов.",
  "crm.matching.results.errorTitle": "Не удалось получить результат",
  "crm.matching.results.serverTruth":
    "Балл и причины считает сервер; один и тот же запрос всегда даёт один и тот же результат.",
  "crm.matching.results.score": "Балл",
  "crm.matching.results.matched": "Совпадает",
  "crm.matching.results.mismatched": "Не совпадает",
  "crm.matching.results.noReasons": "Причины не указаны",
  "crm.matching.results.reasonsFor": "Причины по объекту",
  "crm.matching.live.loading": "Результат загружается",
  "crm.matching.live.loaded": "Результат обновлён; объектов",

  "crm.matching.unit.number": "Объект",
  "crm.matching.unit.project": "Проект",
  "crm.matching.unit.building": "Здание",
  "crm.matching.unit.area": "Площадь",
  "crm.matching.unit.areaUnit": "м²",
  "crm.matching.unit.rooms": "Комнаты",
  "crm.matching.unit.bedrooms": "Спальни",
  "crm.matching.unit.floor": "Этаж",
  "crm.matching.unit.finishing": "Отделка",
  "crm.matching.unit.view": "Вид",
  "crm.matching.unit.price": "Цена",
  "crm.matching.unit.pricePerM2": "Цена за 1 м²",
  "crm.matching.unit.status": "Статус",
  "crm.matching.unit.availability": "Доступен с",
  "crm.matching.unit.open": "Открыть объект",

  "crm.matching.action.addInterest": "Добавить интерес",
  "crm.matching.action.addInterestBlocked":
    "Интерес добавить нельзя: либо нет прав, либо он уже записан.",
  "crm.matching.action.createHold": "Временная бронь",
  "crm.matching.action.createHoldBlocked":
    "Временная бронь недоступна: либо нет прав, либо объект не свободен.",
  "crm.matching.action.scheduleShowing": "Назначить показ",
  "crm.matching.action.compareAdd": "К сравнению",
  "crm.matching.action.compareRemove": "Убрать из сравнения",

  "crm.matching.compare.title": "Сравнение объектов",
  "crm.matching.compare.hint": "Выбранные объекты сравниваются рядом.",
  "crm.matching.compare.limit": "Лимит сравнения",
  "crm.matching.compare.empty": "Ни один объект не выбран",
  "crm.matching.compare.emptyHint": "Нажмите «К сравнению» в карточках результата.",
  "crm.matching.compare.selected": "Выбрано",
  "crm.matching.compare.clear": "Очистить выбор",
  "crm.matching.compare.full": "Лимит сравнения исчерпан",

  "crm.matching.interests.title": "Интересы этого клиента",
  "crm.matching.interests.hint":
    "Каждая строка — объект, предложенный клиенту, и текущее состояние этого выбора.",
  "crm.matching.interests.empty": "Интересы пока не записаны",
  "crm.matching.interests.emptyHint":
    "Выберите подходящий объект в списке выше и нажмите «Добавить интерес».",
  "crm.matching.interests.errorTitle": "Список интересов не загрузился",
  "crm.matching.interests.level": "Уровень интереса",
  "crm.matching.interests.primary": "Основной",
  "crm.matching.interests.rejectedBadge": "Отклонён",
  "crm.matching.interests.note": "Заметка",
  "crm.matching.interests.quotedPrice": "Названная цена",
  "crm.matching.interests.source": "Источник",
  "crm.matching.interests.createdAt": "Записан",
  "crm.matching.interests.rejectedAt": "Отклонён",
  "crm.matching.interests.rejectionReason": "Причина отказа",
  "crm.matching.interests.showInactive": "Показывать отклонённые",
  "crm.matching.interests.countLabel": "Всего интересов",

  "crm.matching.snapshot.title": "Снимок на момент предложения",
  "crm.matching.snapshot.show": "Показать снимок",
  "crm.matching.snapshot.hide": "Скрыть снимок",
  "crm.matching.snapshot.why":
    "Этот снимок НЕИЗМЕНЯЕМ: он фиксирует то, что было названо клиенту в момент предложения. Текущая цена объекта может отличаться — это не ошибка и не требует исправления.",
  "crm.matching.snapshot.capturedAt": "Снят",
  "crm.matching.snapshot.empty": "Снимок недоступен",
  "crm.matching.snapshot.priceSection": "Цена на момент предложения",
  "crm.matching.snapshot.unitSection": "Объект на момент предложения",
  "crm.matching.snapshot.basePrice": "Базовая цена",
  "crm.matching.snapshot.discountAmount": "Скидка",
  "crm.matching.snapshot.finalPrice": "Итоговая цена",
  "crm.matching.snapshot.pricePerM2": "Цена за 1 м²",
  "crm.matching.snapshot.currentPriceNote": "Текущая цена объекта",

  "crm.matching.dialog.addTitle": "Добавить интерес",
  "crm.matching.dialog.addConfirm": "Записать",
  "crm.matching.dialog.addUnit": "Объект",
  "crm.matching.dialog.levelLabel": "Уровень интереса",
  "crm.matching.dialog.levelHelp": "Список приходит из настроек сервера.",
  "crm.matching.dialog.noteLabel": "Заметка",
  "crm.matching.dialog.noteHelp": "До 512 символов. Видна только отделу продаж.",
  "crm.matching.dialog.quotedPriceLabel": "Цена, названная клиенту",
  "crm.matching.dialog.quotedPriceHelp":
    "Если оставить пустым, в снимке зафиксируется только цена объекта.",
  "crm.matching.dialog.forceLabel": "Записать всё равно",
  "crm.matching.dialog.forceHelp":
    "Сервер отказал в добавлении интереса по этому объекту, но разрешает выполнить действие под вашу ответственность.",
  "crm.matching.dialog.rejectTitle": "Отклонить интерес",
  "crm.matching.dialog.rejectConfirm": "Отклонить",
  "crm.matching.dialog.rejectReasonLabel": "Причина отказа",
  "crm.matching.dialog.rejectReasonHelp":
    "Причина обязательна: именно она попадает в отчёт «почему клиент не взял этот объект».",
  "crm.matching.dialog.restoreTitle": "Восстановить интерес",
  "crm.matching.dialog.restoreConfirm": "Восстановить",
  "crm.matching.dialog.restoreMessage":
    "Интерес снова станет активным. Признак «основной» НЕ вернётся — его нужно поставить отдельно.",
  "crm.matching.dialog.primaryTitle": "Сделать основным объектом",
  "crm.matching.dialog.primaryConfirm": "Сделать основным",
  "crm.matching.dialog.primaryMessage":
    "Предыдущий основной объект этой сделки будет снят автоматически.",
  "crm.matching.dialog.reasonOptional": "Причина (необязательно)",

  "crm.matching.warning.title": "Интерес записан, но с оговоркой",
  "crm.matching.warning.unit_busy":
    "Объект сейчас занят или заблокирован — доступность не гарантирована.",
  "crm.matching.warning.unit_closed":
    "Объект снят с продажи — запись сделана под ответственность исполнителя.",

  "crm.matching.level.viewed": "Просмотрен",
  "crm.matching.level.interested": "Заинтересован",
  "crm.matching.level.shortlisted": "В коротком списке",
  "crm.matching.level.preferred": "Предпочтительный",
  "crm.matching.level.rejected": "Отклонён",

  "crm.matching.reason.price_in_range": "Цена в пределах бюджета клиента:",
  "crm.matching.reason.price_above": "Цена выше верхней границы бюджета; разница:",
  "crm.matching.reason.price_below": "Цена ниже запрошенной нижней границы; разница:",
  "crm.matching.reason.price_unknown": "Цена объекта не определена.",
  "crm.matching.reason.area_in_range": "Площадь соответствует пожеланию клиента:",
  "crm.matching.reason.area_above": "Площадь больше пожелания клиента; разница:",
  "crm.matching.reason.area_below": "Площадь меньше пожелания клиента; разница:",
  "crm.matching.reason.area_unknown": "Площадь объекта не указана.",
  "crm.matching.reason.rooms_match": "Число комнат соответствует пожеланию клиента:",
  "crm.matching.reason.rooms_more": "Комнат больше пожелания клиента; разница:",
  "crm.matching.reason.rooms_fewer": "Комнат меньше пожелания клиента; разница:",
  "crm.matching.reason.rooms_unknown": "Число комнат объекта не указано.",
  "crm.matching.reason.project_match": "Объект находится в запрошенном проекте.",
  "crm.matching.reason.project_mismatch": "Объект находится в другом проекте.",
  "crm.matching.reason.unit_type_match": "Тип объекта соответствует запросу клиента.",
  "crm.matching.reason.unit_type_mismatch": "Тип объекта отличается от запроса клиента.",
  "crm.matching.reason.project_and_type_match": "Совпадают и проект, и тип объекта.",
  "crm.matching.reason.floor_in_range": "Этаж соответствует пожеланию клиента:",
  "crm.matching.reason.floor_above": "Этаж выше пожелания клиента; разница:",
  "crm.matching.reason.floor_below": "Этаж ниже пожелания клиента; разница:",
  "crm.matching.reason.floor_unknown": "Этаж объекта не указан.",
  "crm.matching.reason.features_all_match": "Все запрошенные характеристики есть; количество:",
  "crm.matching.reason.features_partial":
    "Часть запрошенных характеристик отсутствует; не хватает:",
  "crm.matching.reason.features_none":
    "Ни одной из запрошенных характеристик нет; запрошено:",
};

const en: Record<MatchingKey, string> = {
  "crm.matching.title": "Unit matching",
  "crm.matching.subtitle": "Units that fit the customer's preferences",
  "crm.matching.backToLead": "Back to the lead",
  "crm.matching.breadcrumb.leads": "Leads",
  "crm.matching.breadcrumb.lead": "Lead",
  "crm.matching.forbiddenTitle": "Unit matching is unavailable",
  "crm.matching.forbiddenMessage":
    "Seeing the result requires permission to view the lead and to view inventory.",
  "crm.matching.leadNotFound": "This lead was not found or belongs to another company.",

  "crm.matching.preferences.title": "Customer preferences",
  "crm.matching.preferences.hint":
    "The engine uses exactly these preferences. An empty preference does not lower the score — that factor is simply left out of the calculation.",
  "crm.matching.preferences.empty": "No preferences have been recorded for this lead",
  "crm.matching.preferences.emptyHint":
    "Without preferences every unit scores 0. Fill the preferences on the lead page first.",
  "crm.matching.preferences.budget": "Budget",
  "crm.matching.preferences.price": "Requested price",
  "crm.matching.preferences.priceNote":
    "When the requested price is filled in, the engine ignores the budget.",
  "crm.matching.preferences.area": "Area",
  "crm.matching.preferences.rooms": "Rooms",
  "crm.matching.preferences.floor": "Floor",
  "crm.matching.preferences.project": "Preferred project",
  "crm.matching.preferences.unitType": "Unit type",
  "crm.matching.preferences.location": "Location",
  "crm.matching.preferences.features": "Features",
  "crm.matching.preferences.rangeFrom": "from",
  "crm.matching.preferences.rangeTo": "up to",

  "crm.matching.filters.summary": "Search filters",
  "crm.matching.filters.project": "Project",
  "crm.matching.filters.building": "Building",
  "crm.matching.filters.anyOption": "All",
  "crm.matching.filters.statuses": "Unit status",
  "crm.matching.filters.statusesHint":
    "With nothing selected only available units are shown. The server may drop units that are off the market.",
  "crm.matching.filters.limit": "Candidate limit",
  "crm.matching.filters.limitHint":
    "How many units to score. A larger number gives a fuller result but a heavier request.",
  "crm.matching.filters.pageSize": "Per page",
  "crm.matching.filters.apply": "Search",
  "crm.matching.filters.reset": "Reset",

  "crm.matching.weights.title": "Factor weights",
  "crm.matching.weights.summary": "Adjust the weights",
  "crm.matching.weights.serverDefaults": "Server default weights",
  "crm.matching.weights.custom": "My own weights",
  "crm.matching.weights.hint":
    "A weight is a ratio, not a percentage: price 3 and area 1 mean the same as price 75 and area 25. The server normalises them itself.",
  "crm.matching.weights.zeroHint":
    "A factor with weight 0 does not affect the score, but its reason is still shown.",
  "crm.matching.weights.reset": "Back to the server weights",
  "crm.matching.weights.field": "Factor weight",

  "crm.matching.factor.price": "Price",
  "crm.matching.factor.area": "Area",
  "crm.matching.factor.rooms": "Rooms",
  "crm.matching.factor.project": "Project and type",
  "crm.matching.factor.floor": "Floor",
  "crm.matching.factor.features": "Features",

  "crm.matching.results.title": "Matching result",
  "crm.matching.results.count": "Found",
  "crm.matching.results.empty": "No matching units were found",
  "crm.matching.results.emptyHint": "Widen the filters or raise the candidate limit.",
  "crm.matching.results.errorTitle": "The result could not be loaded",
  "crm.matching.results.serverTruth":
    "The score and the reasons are computed by the server; the same request always returns the same result.",
  "crm.matching.results.score": "Score",
  "crm.matching.results.matched": "Matches",
  "crm.matching.results.mismatched": "Does not match",
  "crm.matching.results.noReasons": "No reasons were given",
  "crm.matching.results.reasonsFor": "Reasons for unit",
  "crm.matching.live.loading": "Loading the result",
  "crm.matching.live.loaded": "Result updated; units",

  "crm.matching.unit.number": "Unit",
  "crm.matching.unit.project": "Project",
  "crm.matching.unit.building": "Building",
  "crm.matching.unit.area": "Area",
  "crm.matching.unit.areaUnit": "m²",
  "crm.matching.unit.rooms": "Rooms",
  "crm.matching.unit.bedrooms": "Bedrooms",
  "crm.matching.unit.floor": "Floor",
  "crm.matching.unit.finishing": "Finishing",
  "crm.matching.unit.view": "View",
  "crm.matching.unit.price": "Price",
  "crm.matching.unit.pricePerM2": "Price per m²",
  "crm.matching.unit.status": "Status",
  "crm.matching.unit.availability": "Available from",
  "crm.matching.unit.open": "Open the unit",

  "crm.matching.action.addInterest": "Add interest",
  "crm.matching.action.addInterestBlocked":
    "Interest cannot be added: either the permission is missing or it is already recorded.",
  "crm.matching.action.createHold": "Temporary hold",
  "crm.matching.action.createHoldBlocked":
    "A temporary hold is unavailable: either the permission is missing or the unit is not free.",
  "crm.matching.action.scheduleShowing": "Schedule a showing",
  "crm.matching.action.compareAdd": "Compare",
  "crm.matching.action.compareRemove": "Remove from comparison",

  "crm.matching.compare.title": "Unit comparison",
  "crm.matching.compare.hint": "The selected units are compared side by side.",
  "crm.matching.compare.limit": "Comparison limit",
  "crm.matching.compare.empty": "No unit has been selected",
  "crm.matching.compare.emptyHint": "Press “Compare” on the result cards.",
  "crm.matching.compare.selected": "Selected",
  "crm.matching.compare.clear": "Clear the selection",
  "crm.matching.compare.full": "The comparison limit is reached",

  "crm.matching.interests.title": "This customer's interests",
  "crm.matching.interests.hint":
    "Each row is a unit offered to the customer and the current state of that choice.",
  "crm.matching.interests.empty": "No interest has been recorded yet",
  "crm.matching.interests.emptyHint":
    "Pick a suitable unit in the list above and press “Add interest”.",
  "crm.matching.interests.errorTitle": "The interest list failed to load",
  "crm.matching.interests.level": "Interest level",
  "crm.matching.interests.primary": "Primary",
  "crm.matching.interests.rejectedBadge": "Rejected",
  "crm.matching.interests.note": "Note",
  "crm.matching.interests.quotedPrice": "Quoted price",
  "crm.matching.interests.source": "Source",
  "crm.matching.interests.createdAt": "Recorded",
  "crm.matching.interests.rejectedAt": "Rejected",
  "crm.matching.interests.rejectionReason": "Rejection reason",
  "crm.matching.interests.showInactive": "Show rejected",
  "crm.matching.interests.countLabel": "Interests in total",

  "crm.matching.snapshot.title": "Snapshot at the moment of the offer",
  "crm.matching.snapshot.show": "Show the snapshot",
  "crm.matching.snapshot.hide": "Hide the snapshot",
  "crm.matching.snapshot.why":
    "This snapshot is IMMUTABLE: it records exactly what the customer was told at the moment of the offer. The unit's current price may differ — that is not an error and needs no correction.",
  "crm.matching.snapshot.capturedAt": "Captured",
  "crm.matching.snapshot.empty": "The snapshot is unavailable",
  "crm.matching.snapshot.priceSection": "Price at the moment of the offer",
  "crm.matching.snapshot.unitSection": "Unit at the moment of the offer",
  "crm.matching.snapshot.basePrice": "Base price",
  "crm.matching.snapshot.discountAmount": "Discount",
  "crm.matching.snapshot.finalPrice": "Final price",
  "crm.matching.snapshot.pricePerM2": "Price per m²",
  "crm.matching.snapshot.currentPriceNote": "Current price of the unit",

  "crm.matching.dialog.addTitle": "Add interest",
  "crm.matching.dialog.addConfirm": "Record",
  "crm.matching.dialog.addUnit": "Unit",
  "crm.matching.dialog.levelLabel": "Interest level",
  "crm.matching.dialog.levelHelp": "The list comes from the server settings.",
  "crm.matching.dialog.noteLabel": "Note",
  "crm.matching.dialog.noteHelp": "Up to 512 characters. Visible to the sales team only.",
  "crm.matching.dialog.quotedPriceLabel": "Price quoted to the customer",
  "crm.matching.dialog.quotedPriceHelp":
    "If left empty, only the unit's price is captured in the snapshot.",
  "crm.matching.dialog.forceLabel": "Record anyway",
  "crm.matching.dialog.forceHelp":
    "The server refused this unit for a new interest but allows the action to go through on your responsibility.",
  "crm.matching.dialog.rejectTitle": "Reject the interest",
  "crm.matching.dialog.rejectConfirm": "Reject",
  "crm.matching.dialog.rejectReasonLabel": "Rejection reason",
  "crm.matching.dialog.rejectReasonHelp":
    "The reason is required: it is what feeds the “why the customer did not take this unit” report.",
  "crm.matching.dialog.restoreTitle": "Restore the interest",
  "crm.matching.dialog.restoreConfirm": "Restore",
  "crm.matching.dialog.restoreMessage":
    "The interest becomes active again. The “primary” flag does NOT come back — it has to be set separately.",
  "crm.matching.dialog.primaryTitle": "Make it the primary unit",
  "crm.matching.dialog.primaryConfirm": "Make primary",
  "crm.matching.dialog.primaryMessage":
    "The previous primary unit of this deal is cleared automatically.",
  "crm.matching.dialog.reasonOptional": "Reason (optional)",

  "crm.matching.warning.title": "The interest was recorded, but with a caveat",
  "crm.matching.warning.unit_busy":
    "The unit is currently taken or blocked — its availability is not guaranteed.",
  "crm.matching.warning.unit_closed":
    "The unit is off the market — the record was made on the operator's responsibility.",

  "crm.matching.level.viewed": "Viewed",
  "crm.matching.level.interested": "Interested",
  "crm.matching.level.shortlisted": "Shortlisted",
  "crm.matching.level.preferred": "Preferred",
  "crm.matching.level.rejected": "Rejected",

  "crm.matching.reason.price_in_range": "The price is within the customer's budget:",
  "crm.matching.reason.price_above": "The price is above the budget ceiling; difference:",
  "crm.matching.reason.price_below": "The price is below the requested floor; difference:",
  "crm.matching.reason.price_unknown": "The unit's price is not defined.",
  "crm.matching.reason.area_in_range": "The area matches the customer's preference:",
  "crm.matching.reason.area_above": "The area is above the customer's preference; difference:",
  "crm.matching.reason.area_below": "The area is below the customer's preference; difference:",
  "crm.matching.reason.area_unknown": "The unit's area is not specified.",
  "crm.matching.reason.rooms_match": "The room count matches the customer's preference:",
  "crm.matching.reason.rooms_more": "There are more rooms than the customer asked for; difference:",
  "crm.matching.reason.rooms_fewer": "There are fewer rooms than the customer asked for; difference:",
  "crm.matching.reason.rooms_unknown": "The unit's room count is not specified.",
  "crm.matching.reason.project_match": "The unit is in the requested project.",
  "crm.matching.reason.project_mismatch": "The unit is in a different project.",
  "crm.matching.reason.unit_type_match": "The unit type matches the customer's request.",
  "crm.matching.reason.unit_type_mismatch": "The unit type differs from the customer's request.",
  "crm.matching.reason.project_and_type_match": "Both the project and the unit type match.",
  "crm.matching.reason.floor_in_range": "The floor matches the customer's preference:",
  "crm.matching.reason.floor_above": "The floor is above the customer's preference; difference:",
  "crm.matching.reason.floor_below": "The floor is below the customer's preference; difference:",
  "crm.matching.reason.floor_unknown": "The unit's floor is not specified.",
  "crm.matching.reason.features_all_match": "All requested features are present; count:",
  "crm.matching.reason.features_partial":
    "Some of the requested features are missing; missing:",
  "crm.matching.reason.features_none":
    "None of the requested features are present; requested:",
};

export const matching: CrmNamespace = { tg, ru, en };
