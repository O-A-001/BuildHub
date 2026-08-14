// Матни хатоҳои МАРКАЗИ ОГОҲИНОМА (Phase 14) — `notifications.errors.*`.
//
// *** САРЧАШМАИ РӮЙХАТ ***
// Нӯҳ коди ДОМЕНӢ АЙНАН аз блоки `# --- Phase 14: маркази иртибот ---`-и
// `backend/apps/common/api/errors.py` гирифта шудаанд. Онҳо дар
// `@buildhub/types` ҳамчун `NOTIFICATION_ERROR_CODES` низ ҳастанд ва тести
// қарордоди `api-client` ҳар дуро бо худи Python муқоиса мекунад.
//
// *** ЧАРО `message_channel_unavailable` ва `message_consent_required` ДУ МАТНИ
// ТАМОМАН ГУНОГУН ДОРАНД ***
// Якум камбудии НАСБ аст («ин сервер SMS фиристода наметавонад») ва роҳи ҳалли
// он ба маъмур тааллуқ дорад; дуюм манъи ҲУҚУҚИСТ («гиранда розигӣ надодааст»)
// ва ҳеҷ танзими сервер онро намекушояд. Матни умумии «паём нарафт» корбарро
// маҷбур мекард, ки ҳарду роҳро бесамар кӯшад.
//
// *** ЧАРО `message_quiet_hours` 422 АСТ ВА МАТНИ ОН «БАЪДТАР» НАМЕГӮЯД ***
// Маҳдудият на ба ФИРИСТАНДА, балки ба ГИРАНДА тааллуқ дорад. «Каме дертар
// такрор кунед» ба корбар роҳи нодуруст нишон медод: такрори фаврӣ ҳамон
// ҷавобро медиҳад ва интизори воқеӣ то анҷоми тирезаи шаб аст.

import type { NotificationsNamespace } from "./types";

export const errors: NotificationsNamespace = {
  tg: {
    // --- нӯҳ коди ДОМЕН ---
    "notifications.errors.message_not_found": "Паём ёфт нашуд.",
    "notifications.errors.message_channel_unavailable":
      "Ин канал дар ин насб кор намекунад — маъмур бояд провайдерро васл кунад.",
    "notifications.errors.message_consent_required":
      "Гиранда розигии заруриро надодааст ё обунаро бекор кардааст.",
    "notifications.errors.message_quiet_hours":
      "Ҳозир тирезаи соатҳои хомӯшии гиранда аст — паём пас аз анҷоми он мефиристад.",
    "notifications.errors.message_bulk_limit_exceeded":
      "Шумораи гирандагони як фиристодан аз ҳад гузашт — рӯйхатро кӯтоҳ кунед.",
    "notifications.errors.template_not_found": "Чунин қолаби паём дар реестр нест.",
    "notifications.errors.template_render_failed":
      "Қолаб пур карда нашуд — маълумоти контекст нопурра ё нодуруст аст.",
    "notifications.errors.automation_not_found": "Қоидаи автоматизатсия ёфт нашуд.",
    "notifications.errors.automation_invalid_trigger":
      "Чунин триггер дар каталоги рӯйдодҳо нест.",
    // --- кодҳои умумии транспорт ---
    "notifications.errors.stale_version":
      "Сатр аз ҷониби корбари дигар тағйир ёфт — саҳифаро аз нав бор кунед.",
    "notifications.errors.expected_version_required":
      "Версияи интизорӣ фиристода нашуд — саҳифаро аз нав бор кунед.",
    "notifications.errors.business_rule_violation": "Қоидаи корӣ вайрон шуд.",
    "notifications.errors.permission_denied": "Барои ин амал иҷозат надоред.",
    "notifications.errors.not_found": "Ёфт нашуд.",
    "notifications.errors.validation_error": "Маълумоти воридшуда нодуруст аст.",
    "notifications.errors.rate_limited": "Дархостҳо аз ҳад зиёданд — каме интизор шавед.",
    "notifications.errors.unknown": "Хатои номаълум.",
  },
  ru: {
    "notifications.errors.message_not_found": "Сообщение не найдено.",
    "notifications.errors.message_channel_unavailable":
      "Этот канал не работает в данной установке — администратор должен подключить провайдера.",
    "notifications.errors.message_consent_required":
      "Получатель не дал необходимого согласия или отписался.",
    "notifications.errors.message_quiet_hours":
      "Сейчас тихие часы получателя — сообщение уйдёт после их окончания.",
    "notifications.errors.message_bulk_limit_exceeded":
      "Превышено число получателей одной рассылки — сократите список.",
    "notifications.errors.template_not_found": "Такого шаблона сообщения нет в реестре.",
    "notifications.errors.template_render_failed":
      "Шаблон не заполнен — данные контекста неполные или неверные.",
    "notifications.errors.automation_not_found": "Правило автоматизации не найдено.",
    "notifications.errors.automation_invalid_trigger":
      "Такого триггера нет в каталоге событий.",
    "notifications.errors.stale_version":
      "Запись изменена другим пользователем — обновите страницу.",
    "notifications.errors.expected_version_required":
      "Ожидаемая версия не отправлена — обновите страницу.",
    "notifications.errors.business_rule_violation": "Нарушено бизнес-правило.",
    "notifications.errors.permission_denied": "Нет прав на это действие.",
    "notifications.errors.not_found": "Не найдено.",
    "notifications.errors.validation_error": "Введённые данные некорректны.",
    "notifications.errors.rate_limited": "Слишком много запросов — немного подождите.",
    "notifications.errors.unknown": "Неизвестная ошибка.",
  },
  en: {
    "notifications.errors.message_not_found": "Message not found.",
    "notifications.errors.message_channel_unavailable":
      "This channel does not work in this installation — an admin must connect a provider.",
    "notifications.errors.message_consent_required":
      "The recipient has not given the required consent or has unsubscribed.",
    "notifications.errors.message_quiet_hours":
      "The recipient is in quiet hours — the message will go out once they end.",
    "notifications.errors.message_bulk_limit_exceeded":
      "The recipient limit for one send was exceeded — shorten the list.",
    "notifications.errors.template_not_found": "No such message template in the registry.",
    "notifications.errors.template_render_failed":
      "The template was not rendered — context data is incomplete or invalid.",
    "notifications.errors.automation_not_found": "Automation rule not found.",
    "notifications.errors.automation_invalid_trigger":
      "No such trigger in the event catalog.",
    "notifications.errors.stale_version":
      "The record was changed by another user — reload the page.",
    "notifications.errors.expected_version_required":
      "The expected version was not sent — reload the page.",
    "notifications.errors.business_rule_violation": "A business rule was violated.",
    "notifications.errors.permission_denied": "You do not have permission for this action.",
    "notifications.errors.not_found": "Not found.",
    "notifications.errors.validation_error": "The submitted data is invalid.",
    "notifications.errors.rate_limited": "Too many requests — please wait a moment.",
    "notifications.errors.unknown": "Unknown error.",
  },
};
