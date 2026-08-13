// Матни саҳифаи ҲУҶҶАТИ API (Phase 12).
//
// *** ЧАРО ДАР ИН ФАЙЛ ЯГОН РОҲИ ENDPOINT НЕСТ ***
// `/api/ext/v1/crm/leads/` тарҷума намешавад — он қарордоди мошинист. Роҳҳо,
// кодҳои доира, номи сарлавҳаҳо ва порчаҳои код дар
// `features/integrations/shared/docs-data.ts` мемонанд ва тести қарордод
// онҳоро бо `urls_ext.py`/`urls_ext_ops.py` муқоиса мекунад. Ин ҷо ТАНҲО
// ҷумлаҳои шарҳ ҳастанд — вагарна тарҷумон метавонист роҳи API-ро «тарҷума»
// кунад ва мизоҷ 404 мегирифт.

import type { IntegrationsNamespace } from "./types";

export const docs: IntegrationsNamespace = {
  tg: {
    "integrations.docs.title": "Ҳуҷҷати API",
    "integrations.docs.subtitle": "Тарзи пайвастшавӣ ба сарҳади берунии BuildHub",

    "integrations.docs.baseTitle": "Сарҳади берунӣ",
    "integrations.docs.baseBody":
      "Ҳамаи дархостҳои интегратсия ба ҳамин реша мераванд. Сарҳади мизи корӣ (/api/v1/) қарордоди дохилии мост ва бо ҳар мавҷ иваз мешавад — ба он пайваст нашавед.",
    "integrations.docs.baseUrl": "Суроғаи асосӣ",

    "integrations.docs.authTitle": "Аутентификатсия",
    "integrations.docs.authBody":
      "Калидро дар сарлавҳаи Authorization фиристед. Калид ҳуқуқи узвияти созандаро мерос мегирад ва аз он зиёд шуда наметавонад; узвияти боздошташуда калидро фавран мекушад.",
    "integrations.docs.authHeader": "Сарлавҳаи аутентификатсия",
    "integrations.docs.authFormat":
      "Формати калид: bh_live_<префикс>.<сирр>. Дар муҳити санҷишӣ ба ҷои bh_live_ префикси bh_test_ меояд.",
    "integrations.docs.authErrors":
      "Се хатои ҷудои 401 вуҷуд дорад, то интегратсия ротатсияи худкорро аз хатои танзимот фарқ кунад.",

    "integrations.docs.scopesTitle": "Доираҳои дастрасӣ",
    "integrations.docs.scopesBody":
      "Ҳар ресурс як доираро талаб мекунад. Ҳангоми нарасидани доира 403 бо коди api_scope_denied бармегардад ва details доираи заруриро нишон медиҳад.",
    "integrations.docs.scopeCode": "Код",
    "integrations.docs.scopeName": "Ном",
    "integrations.docs.scopeKind": "Навъ",
    "integrations.docs.scopeRead": "хондан",
    "integrations.docs.scopeWrite": "навиштан",
    "integrations.docs.scopesTableCaption": "Доираҳои дастрасии API-и берунӣ",

    "integrations.docs.endpointsTitle": "Ресурсҳо",
    "integrations.docs.endpointsBody":
      "Рӯйхати пурраи роҳҳои сарҳади берунӣ. Ҳар роҳ бо / тамом мешавад.",
    "integrations.docs.endpointsTableCaption": "Ресурсҳои сарҳади берунии /api/ext/v1/",
    "integrations.docs.endpointMethod": "Метод",
    "integrations.docs.endpointPath": "Роҳ",
    "integrations.docs.endpointScope": "Доира",
    "integrations.docs.endpointNote": "Эзоҳ",

    "integrations.docs.paginationTitle": "Пагинатсияи курсорӣ",
    "integrations.docs.paginationBody":
      "Ҳар рӯйхат курсор медиҳад, на рақами саҳифа. Курсор ба қимати сатри охирин такя мекунад, бинобар ин дохилшавӣ ва нестшавии сатр ҳангоми кашиши дароз тирезаро намеҷунбонад.",
    "integrations.docs.paginationParams":
      "limit андозаи саҳифаро таъин мекунад (пешфарз 50, ҳадди 200); cursor аз майдони next-и ҷавоби пешина гирифта мешавад.",
    "integrations.docs.paginationNoCount":
      "Ҷавоб шумораи умумӣ надорад ва ин қарор аст: ҳар саҳифа як COUNT(*)-и пурра меовард. То он даме ки next холӣ нашавад, кашишро идома диҳед.",

    "integrations.docs.syncTitle": "Синхронизатсияи инкременталӣ",
    "integrations.docs.syncBody":
      "Ҳар рӯйхат филтри updated_since дорад. Вақти кашиши гузаштаро гузоред ва танҳо сатрҳои тағйирёфта хонда мешаванд — бе он квотаи моҳона дар як рӯз месӯзад.",
    "integrations.docs.syncOrdering":
      "Тартиб ҳамеша аз нав ба кӯҳна аст (updated_at) ва бо параметр иваз намешавад.",

    "integrations.docs.rateTitle": "Ҳадди суръат",
    "integrations.docs.rateBody":
      "Ду ҳадди ҷудо кор мекунад: сатили лаҳзавӣ (429 rate_limited — каме сабр кунед) ва ҳадди моҳонаи плани ширкат (429 api_rate_limit_exceeded — то моҳи оянда ё то такмили план).",
    "integrations.docs.rateHeaders":
      "Ҳар ҷавоб се сарлавҳаи ҳолати сатилро мебарад.",
    "integrations.docs.rateHeadersTableCaption": "Сарлавҳаҳои ҳадди суръат",
    "integrations.docs.headerName": "Сарлавҳа",
    "integrations.docs.headerMeaning": "Маъно",
    "integrations.docs.rateLimitLimit": "Ҳадди сатил дар давра",
    "integrations.docs.rateLimitRemaining": "Боқимондаи дархостҳо",
    "integrations.docs.rateLimitReset": "Сонияҳо то навсозии сатил",

    "integrations.docs.webhookTitle": "Тасдиқи имзои webhook",
    "integrations.docs.webhookBody":
      "Ҳар таҳвил чор сарлавҳа мебарад. Имзо аз ҷуфти «вақт + бадани ХОМ» ҳисоб мешавад, на аз бадан танҳо: бе вақт ҳар паёми як бор дидашуда абадӣ эътибор дошт ва такрори бегона қабул мешуд.",
    "integrations.docs.webhookHeadersTableCaption": "Сарлавҳаҳои таҳвили webhook",
    "integrations.docs.webhookEventHeader": "Коди рӯйдод",
    "integrations.docs.webhookDeliveryHeader": "Идентификатори ЯГОНАи ин кӯшиш",
    "integrations.docs.webhookTimestampHeader": "Вақти имзо (Unix, сония)",
    "integrations.docs.webhookSignatureHeader": "Имзо дар шакли v1=<hex>",
    "integrations.docs.webhookSteps": "Се қадами тасдиқ",
    "integrations.docs.webhookStep1":
      "Баданро ҲАМЧУН БАЙТҲОИ ХОМ гиред — ҳар сериализатсияи такрорӣ (тартиби калидҳо, фосила) имзоро мешиканад.",
    "integrations.docs.webhookStep2":
      "Фарқи вақти сарлавҳа ва вақти ҷориро санҷед: тиреза 300 сония аст.",
    "integrations.docs.webhookStep3":
      "Имзоро бо муқоисаи вақти ДОИМӢ санҷед — муқоисаи оддии сатрҳо ба ҳамлаи вақт кушода аст.",
    "integrations.docs.webhookIdempotency":
      "Идемпотентии тарафи шумо бояд ба идентификатори РӮЙДОД дар бадан такя кунад, на ба сарлавҳаи таҳвил: сарлавҳа барои ҳар кӯшиш ягона аст.",
    "integrations.docs.webhookRetry":
      "Ҷавоби 2xx муваффақият аст. Дар акси ҳол кӯшишҳо бо таъхири афзоянда такрор мешаванд; пас аз 20 нокомии пайдарпай endpoint худкор хомӯш мешавад.",
    "integrations.docs.samplePython": "Намунаи Python",
    "integrations.docs.sampleNode": "Намунаи Node.js",
    "integrations.docs.sampleCurl": "Намунаи дархост",
  },

  ru: {
    "integrations.docs.title": "Документация API",
    "integrations.docs.subtitle": "Как подключиться к внешней границе BuildHub",

    "integrations.docs.baseTitle": "Внешняя граница",
    "integrations.docs.baseBody":
      "Все запросы интеграции идут на этот корень. Граница рабочего стола (/api/v1/) — наш внутренний контракт, он меняется с каждой волной; не подключайтесь к нему.",
    "integrations.docs.baseUrl": "Базовый адрес",

    "integrations.docs.authTitle": "Аутентификация",
    "integrations.docs.authBody":
      "Передайте ключ в заголовке Authorization. Ключ наследует права членства создателя и не может их превысить; приостановленное членство немедленно убивает ключ.",
    "integrations.docs.authHeader": "Заголовок аутентификации",
    "integrations.docs.authFormat":
      "Формат ключа: bh_live_<префикс>.<секрет>. В тестовой среде вместо bh_live_ используется префикс bh_test_.",
    "integrations.docs.authErrors":
      "Существует три отдельные ошибки 401, чтобы интеграция отличала автоматическую ротацию от ошибки настройки.",

    "integrations.docs.scopesTitle": "Области доступа",
    "integrations.docs.scopesBody":
      "Каждый ресурс требует одну область. При нехватке возвращается 403 с кодом api_scope_denied, а details показывает нужную область.",
    "integrations.docs.scopeCode": "Код",
    "integrations.docs.scopeName": "Название",
    "integrations.docs.scopeKind": "Тип",
    "integrations.docs.scopeRead": "чтение",
    "integrations.docs.scopeWrite": "запись",
    "integrations.docs.scopesTableCaption": "Области доступа внешнего API",

    "integrations.docs.endpointsTitle": "Ресурсы",
    "integrations.docs.endpointsBody":
      "Полный список путей внешней границы. Каждый путь заканчивается на /.",
    "integrations.docs.endpointsTableCaption": "Ресурсы внешней границы /api/ext/v1/",
    "integrations.docs.endpointMethod": "Метод",
    "integrations.docs.endpointPath": "Путь",
    "integrations.docs.endpointScope": "Область",
    "integrations.docs.endpointNote": "Примечание",

    "integrations.docs.paginationTitle": "Курсорная пагинация",
    "integrations.docs.paginationBody":
      "Списки отдают курсор, а не номер страницы. Курсор опирается на значение последней строки, поэтому вставка и удаление строк во время долгой выгрузки не сдвигают окно.",
    "integrations.docs.paginationParams":
      "limit задаёт размер страницы (по умолчанию 50, максимум 200); cursor берётся из поля next предыдущего ответа.",
    "integrations.docs.paginationNoCount":
      "В ответе нет общего количества, и это решение: каждая страница тянула бы полный COUNT(*). Идите по страницам, пока next не станет пустым.",

    "integrations.docs.syncTitle": "Инкрементальная синхронизация",
    "integrations.docs.syncBody":
      "У каждого списка есть фильтр updated_since. Передайте время прошлой выгрузки — прочитаются только изменённые строки; без него месячная квота сгорает за день.",
    "integrations.docs.syncOrdering":
      "Порядок всегда от новых к старым (updated_at) и параметром не меняется.",

    "integrations.docs.rateTitle": "Ограничение скорости",
    "integrations.docs.rateBody":
      "Работают два раздельных лимита: мгновенное ведро (429 rate_limited — подождите) и месячный лимит плана компании (429 api_rate_limit_exceeded — до следующего месяца или до повышения плана).",
    "integrations.docs.rateHeaders": "Каждый ответ несёт три заголовка состояния ведра.",
    "integrations.docs.rateHeadersTableCaption": "Заголовки ограничения скорости",
    "integrations.docs.headerName": "Заголовок",
    "integrations.docs.headerMeaning": "Значение",
    "integrations.docs.rateLimitLimit": "Лимит ведра за период",
    "integrations.docs.rateLimitRemaining": "Остаток запросов",
    "integrations.docs.rateLimitReset": "Секунд до обновления ведра",

    "integrations.docs.webhookTitle": "Проверка подписи webhook",
    "integrations.docs.webhookBody":
      "Каждая доставка несёт четыре заголовка. Подпись считается по паре «время + СЫРОЕ тело», а не по телу: без времени однажды увиденное сообщение действовало бы вечно и чужой повтор проходил бы проверку.",
    "integrations.docs.webhookHeadersTableCaption": "Заголовки доставки webhook",
    "integrations.docs.webhookEventHeader": "Код события",
    "integrations.docs.webhookDeliveryHeader": "УНИКАЛЬНЫЙ идентификатор этой попытки",
    "integrations.docs.webhookTimestampHeader": "Время подписи (Unix, секунды)",
    "integrations.docs.webhookSignatureHeader": "Подпись в виде v1=<hex>",
    "integrations.docs.webhookSteps": "Три шага проверки",
    "integrations.docs.webhookStep1":
      "Возьмите тело КАК СЫРЫЕ БАЙТЫ — любая повторная сериализация (порядок ключей, пробелы) ломает подпись.",
    "integrations.docs.webhookStep2":
      "Проверьте разницу между временем из заголовка и текущим: окно 300 секунд.",
    "integrations.docs.webhookStep3":
      "Сравнивайте подпись за ПОСТОЯННОЕ время — обычное сравнение строк открыто для атаки по времени.",
    "integrations.docs.webhookIdempotency":
      "Ваша идемпотентность должна опираться на идентификатор СОБЫТИЯ в теле, а не на заголовок доставки: заголовок уникален для каждой попытки.",
    "integrations.docs.webhookRetry":
      "Ответ 2xx считается успехом. Иначе попытки повторяются с растущей задержкой; после 20 сбоев подряд endpoint отключается автоматически.",
    "integrations.docs.samplePython": "Пример на Python",
    "integrations.docs.sampleNode": "Пример на Node.js",
    "integrations.docs.sampleCurl": "Пример запроса",
  },

  en: {
    "integrations.docs.title": "API reference",
    "integrations.docs.subtitle": "How to connect to the BuildHub external boundary",

    "integrations.docs.baseTitle": "External boundary",
    "integrations.docs.baseBody":
      "All integration requests go to this root. The dashboard boundary (/api/v1/) is our internal contract and changes with every wave — do not integrate against it.",
    "integrations.docs.baseUrl": "Base URL",

    "integrations.docs.authTitle": "Authentication",
    "integrations.docs.authBody":
      "Send the key in the Authorization header. A key inherits the creator's membership rights and can never exceed them; a suspended membership kills the key immediately.",
    "integrations.docs.authHeader": "Authentication header",
    "integrations.docs.authFormat":
      "Key format: bh_live_<prefix>.<secret>. In the test environment the prefix is bh_test_ instead of bh_live_.",
    "integrations.docs.authErrors":
      "There are three distinct 401 codes so an integration can tell automatic rotation apart from a configuration mistake.",

    "integrations.docs.scopesTitle": "Scopes",
    "integrations.docs.scopesBody":
      "Every resource requires one scope. When it is missing the API returns 403 with code api_scope_denied, and details names the required scope.",
    "integrations.docs.scopeCode": "Code",
    "integrations.docs.scopeName": "Name",
    "integrations.docs.scopeKind": "Kind",
    "integrations.docs.scopeRead": "read",
    "integrations.docs.scopeWrite": "write",
    "integrations.docs.scopesTableCaption": "External API scopes",

    "integrations.docs.endpointsTitle": "Resources",
    "integrations.docs.endpointsBody":
      "The complete list of external boundary paths. Every path ends with a slash.",
    "integrations.docs.endpointsTableCaption": "Resources of the /api/ext/v1/ boundary",
    "integrations.docs.endpointMethod": "Method",
    "integrations.docs.endpointPath": "Path",
    "integrations.docs.endpointScope": "Scope",
    "integrations.docs.endpointNote": "Note",

    "integrations.docs.paginationTitle": "Cursor pagination",
    "integrations.docs.paginationBody":
      "Lists return a cursor rather than a page number. The cursor anchors on the last row's value, so inserts and deletions during a long export do not shift the window.",
    "integrations.docs.paginationParams":
      "limit sets the page size (default 50, maximum 200); cursor comes from the next field of the previous response.",
    "integrations.docs.paginationNoCount":
      "The response carries no total count, and that is deliberate: every page would drag a full COUNT(*). Keep paging until next is empty.",

    "integrations.docs.syncTitle": "Incremental sync",
    "integrations.docs.syncBody":
      "Every list accepts updated_since. Pass the time of your previous export and only changed rows are read — without it a monthly quota burns out in a day.",
    "integrations.docs.syncOrdering":
      "Ordering is always newest first (updated_at) and cannot be changed by a parameter.",

    "integrations.docs.rateTitle": "Rate limits",
    "integrations.docs.rateBody":
      "Two separate limits apply: the instantaneous bucket (429 rate_limited — wait a moment) and the plan's monthly quota (429 api_rate_limit_exceeded — wait for next month or upgrade).",
    "integrations.docs.rateHeaders": "Every response carries three bucket-state headers.",
    "integrations.docs.rateHeadersTableCaption": "Rate limit headers",
    "integrations.docs.headerName": "Header",
    "integrations.docs.headerMeaning": "Meaning",
    "integrations.docs.rateLimitLimit": "Bucket limit for the window",
    "integrations.docs.rateLimitRemaining": "Requests left",
    "integrations.docs.rateLimitReset": "Seconds until the bucket refills",

    "integrations.docs.webhookTitle": "Verifying the webhook signature",
    "integrations.docs.webhookBody":
      "Every delivery carries four headers. The signature covers the pair «timestamp + RAW body», not the body alone: without a timestamp a message seen once would stay valid forever and a replay would pass.",
    "integrations.docs.webhookHeadersTableCaption": "Webhook delivery headers",
    "integrations.docs.webhookEventHeader": "Event code",
    "integrations.docs.webhookDeliveryHeader": "UNIQUE identifier of this attempt",
    "integrations.docs.webhookTimestampHeader": "Signing time (Unix, seconds)",
    "integrations.docs.webhookSignatureHeader": "Signature in the form v1=<hex>",
    "integrations.docs.webhookSteps": "Three verification steps",
    "integrations.docs.webhookStep1":
      "Take the body as RAW BYTES — any re-serialisation (key order, whitespace) breaks the signature.",
    "integrations.docs.webhookStep2":
      "Check the gap between the header timestamp and now: the window is 300 seconds.",
    "integrations.docs.webhookStep3":
      "Compare the signature in CONSTANT time — a plain string comparison is open to a timing attack.",
    "integrations.docs.webhookIdempotency":
      "Your idempotency must key on the EVENT identifier in the body, not on the delivery header: the header is unique per attempt.",
    "integrations.docs.webhookRetry":
      "A 2xx response counts as success. Otherwise attempts are retried with growing delay; after 20 consecutive failures the endpoint is disabled automatically.",
    "integrations.docs.samplePython": "Python example",
    "integrations.docs.sampleNode": "Node.js example",
    "integrations.docs.sampleCurl": "Example request",
  },
};
