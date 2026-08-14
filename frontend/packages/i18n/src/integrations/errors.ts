// Матни хатоҳои МАРКАЗИ ИНТЕГРАТСИЯ (Phase 12).
//
// *** САРЧАШМАИ РӮЙХАТ ***
// 18 коди ДОМЕНӢ АЙНАН аз блоки `# --- Phase 12: интегратсияҳо ва API ---`-и
// `backend/apps/common/api/errors.py` гирифта шудаанд. Онҳо дар
// `@buildhub/types` ҳамчун `INTEGRATION_ERROR_CODES` низ ҳастанд ва тести
// қарордоди `api-client` ҳар дуро бо худи Python муқоиса мекунад.
//
// *** ЧАРО ЧОР КОДИ КАЛИД МАТНИ ГУНОГУН ДОРАНД ***
// `api_key_invalid`/`api_key_expired`/`api_key_revoked` барои сервер се
// ҳолати ҷудоянд ва барои МИЗОҶ низ: якум хатои танзимот аст (калиди нодуруст
// нусхабардорӣ шуд), дуюм ва сеюм — калиди дигар лозим аст. Бо як матни умумӣ
// интегратсия ба «дубора кӯшиш кун»-и бефоида мерасид.

import type { IntegrationsNamespace } from "./types";

export const errors: IntegrationsNamespace = {
  tg: {
    "integrations.errors.api_key_not_found": "Чунин калиди API вуҷуд надорад.",
    "integrations.errors.api_key_invalid":
      "Калиди API қабул нашуд — сатри пурраи калидро санҷед.",
    "integrations.errors.api_key_expired": "Мӯҳлати калиди API гузаштааст.",
    "integrations.errors.api_key_revoked": "Калиди API бекор карда шудааст.",
    "integrations.errors.api_scope_denied":
      "Доираи калид ба ин амал намерасад — калиди нав бо доираи васеътар созед.",
    "integrations.errors.api_scope_unknown": "Чунин доира дар реестр вуҷуд надорад.",
    "integrations.errors.api_rate_limit_exceeded":
      "Ҳадди моҳонаи дархостҳои плани ширкат пур шуд.",
    "integrations.errors.integration_not_found": "Интегратсия ёфт нашуд.",
    "integrations.errors.integration_disabled":
      "Интегратсия хомӯш аст — амал қабул намешавад.",
    "integrations.errors.integration_wrong_tenant": "Объект ба ширкати дигар тааллуқ дорад.",
    "integrations.errors.integration_stale_version":
      "Сабтро корбари дигар тағйир додааст — саҳифаро аз нав бор кунед.",
    "integrations.errors.webhook_not_found": "Webhook-endpoint ёфт нашуд.",
    "integrations.errors.webhook_url_forbidden": "Ин суроға барои webhook қабул намешавад.",
    "integrations.errors.webhook_event_unknown": "Чунин коди рӯйдод дар каталог нест.",
    "integrations.errors.webhook_disabled":
      "Endpoint хомӯш аст — аввал онро фаъол кунед.",
    "integrations.errors.webhook_delivery_not_found": "Сатри журнали таҳвил ёфт нашуд.",
    "integrations.errors.webhook_replay_not_allowed":
      "Ин таҳвил такрор намешавад: он ҳанӯз дар навбат аст ё endpoint хомӯш шудааст.",
    "integrations.errors.webhook_secret_rotation_failed":
      "Ротатсияи сирр иҷро нашуд — ин камбудии сервер аст, ба дастгирӣ муроҷиат кунед.",
    "integrations.errors.unknown": "Хатои номаълум. Дархостро такрор кунед.",
    "integrations.errors.rate_limited": "Дархостҳо аз ҳад зиёданд — каме сабр кунед.",
    "integrations.errors.permission_denied": "Барои ин амал иҷозат надоред.",
    "integrations.errors.not_found": "Сабт ёфт нашуд.",
    "integrations.errors.validation_error": "Маълумот нодуруст аст.",
    "integrations.errors.stale_version":
      "Сабтро корбари дигар тағйир додааст — саҳифаро аз нав бор кунед.",
    "integrations.errors.expected_version_required":
      "Версияи сабт фиристода нашуд — саҳифаро аз нав бор кунед.",
    "integrations.errors.idempotency_key_missing":
      "Калиди идемпотентӣ фиристода нашуд — амалро такрор кунед.",
    "integrations.errors.feature_not_available": "API дар плани ҷории ширкат фаъол нест.",
    "integrations.errors.subscription_required": "Ин бахш обунаи фаъолро талаб мекунад.",
  },

  ru: {
    "integrations.errors.api_key_not_found": "Такого ключа API не существует.",
    "integrations.errors.api_key_invalid":
      "Ключ API не принят — проверьте строку ключа целиком.",
    "integrations.errors.api_key_expired": "Срок действия ключа API истёк.",
    "integrations.errors.api_key_revoked": "Ключ API отозван.",
    "integrations.errors.api_scope_denied":
      "Областей ключа недостаточно — создайте ключ с более широкой областью.",
    "integrations.errors.api_scope_unknown": "Такой области доступа нет в реестре.",
    "integrations.errors.api_rate_limit_exceeded":
      "Месячный лимит запросов текущего плана исчерпан.",
    "integrations.errors.integration_not_found": "Интеграция не найдена.",
    "integrations.errors.integration_disabled":
      "Интеграция отключена — действие не принимается.",
    "integrations.errors.integration_wrong_tenant": "Объект принадлежит другой компании.",
    "integrations.errors.integration_stale_version":
      "Запись изменил другой пользователь — перезагрузите страницу.",
    "integrations.errors.webhook_not_found": "Webhook-endpoint не найден.",
    "integrations.errors.webhook_url_forbidden": "Этот адрес для webhook не принимается.",
    "integrations.errors.webhook_event_unknown": "Такого кода события нет в каталоге.",
    "integrations.errors.webhook_disabled": "Endpoint отключён — сначала включите его.",
    "integrations.errors.webhook_delivery_not_found": "Запись журнала доставок не найдена.",
    "integrations.errors.webhook_replay_not_allowed":
      "Эту доставку нельзя повторить: она ещё в очереди или endpoint отключён.",
    "integrations.errors.webhook_secret_rotation_failed":
      "Ротация секрета не выполнена — это сбой сервера, обратитесь в поддержку.",
    "integrations.errors.unknown": "Неизвестная ошибка. Повторите запрос.",
    "integrations.errors.rate_limited": "Слишком много запросов — подождите немного.",
    "integrations.errors.permission_denied": "У вас нет разрешения на это действие.",
    "integrations.errors.not_found": "Запись не найдена.",
    "integrations.errors.validation_error": "Данные заполнены неверно.",
    "integrations.errors.stale_version":
      "Запись изменил другой пользователь — перезагрузите страницу.",
    "integrations.errors.expected_version_required":
      "Версия записи не отправлена — перезагрузите страницу.",
    "integrations.errors.idempotency_key_missing":
      "Ключ идемпотентности не отправлен — повторите действие.",
    "integrations.errors.feature_not_available": "API не включён в текущем плане компании.",
    "integrations.errors.subscription_required": "Раздел требует активной подписки.",
  },

  en: {
    "integrations.errors.api_key_not_found": "No such API key exists.",
    "integrations.errors.api_key_invalid":
      "The API key was rejected — check the full key string.",
    "integrations.errors.api_key_expired": "The API key has expired.",
    "integrations.errors.api_key_revoked": "The API key has been revoked.",
    "integrations.errors.api_scope_denied":
      "The key's scopes are not sufficient — create a key with wider scopes.",
    "integrations.errors.api_scope_unknown": "No such scope exists in the registry.",
    "integrations.errors.api_rate_limit_exceeded":
      "The plan's monthly request limit has been used up.",
    "integrations.errors.integration_not_found": "Integration not found.",
    "integrations.errors.integration_disabled":
      "The integration is disabled — the action is not accepted.",
    "integrations.errors.integration_wrong_tenant": "The object belongs to another company.",
    "integrations.errors.integration_stale_version":
      "Another user changed this record — reload the page.",
    "integrations.errors.webhook_not_found": "Webhook endpoint not found.",
    "integrations.errors.webhook_url_forbidden": "This webhook address is not accepted.",
    "integrations.errors.webhook_event_unknown": "No such event code in the catalogue.",
    "integrations.errors.webhook_disabled": "The endpoint is disabled — enable it first.",
    "integrations.errors.webhook_delivery_not_found": "Delivery log entry not found.",
    "integrations.errors.webhook_replay_not_allowed":
      "This delivery cannot be replayed: it is still queued or its endpoint is disabled.",
    "integrations.errors.webhook_secret_rotation_failed":
      "Secret rotation failed — this is a server fault, please contact support.",
    "integrations.errors.unknown": "Unknown error. Please retry the request.",
    "integrations.errors.rate_limited": "Too many requests — wait a moment.",
    "integrations.errors.permission_denied": "You do not have permission for this action.",
    "integrations.errors.not_found": "Record not found.",
    "integrations.errors.validation_error": "The data is not valid.",
    "integrations.errors.stale_version": "Another user changed this record — reload the page.",
    "integrations.errors.expected_version_required":
      "The record version was not sent — reload the page.",
    "integrations.errors.idempotency_key_missing":
      "The idempotency key was not sent — repeat the action.",
    "integrations.errors.feature_not_available":
      "The API is not enabled in the company's current plan.",
    "integrations.errors.subscription_required": "This section requires an active subscription.",
  },
};
