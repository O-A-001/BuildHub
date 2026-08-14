// Матни хатоҳои МАРКАЗИ ҲУҶҶАТ (Phase 13) — `documents.errors.*`.
//
// *** САРЧАШМАИ РӮЙХАТ ***
// Ҳашт коди ДОМЕНӢ АЙНАН аз блоки `# --- Phase 13: маркази ҳуҷҷат ва тасдиқ ---`-и
// `backend/apps/common/api/errors.py` гирифта шудаанд. Онҳо дар
// `@buildhub/types` ҳамчун `DOCUMENT_ERROR_CODES` низ ҳастанд ва тести
// қарордоди `api-client` ҳар дуро бо худи Python муқоиса мекунад.
//
// *** ЧАРО `document_index_stale` ва `document_not_found` ДУ МАТНИ ГУНОГУН ***
// Барои корбар онҳо ду ҳолати ТАМОМАН фарқанд: якум маънои «сатр ҳаст, вале
// кӯҳна аст — навсозӣ кунед» дорад, дуюм — «ин ҳуҷҷат вуҷуд надорад». Бо як
// матни умумӣ корбар феҳристро аз нав бор намекард ва фикр мекард, ки ҳуҷҷат
// нест шудааст.
//
// *** ЧАРО `rate_limited` ва `documents.search.throttled` ду калиданд ***
// Матни ин ҷо УМУМӢ аст (ҳар сарҳад метавонад 429 диҳад), матни саҳифаи
// ҷустуҷӯ бошад мушаххас: он мегӯяд, ки ҳадди ҷустуҷӯ ДАҚИҚАвӣ аст ва интизори
// кӯтоҳ кифоя мебошад.

import type { DocumentsNamespace } from "./types";

export const errors: DocumentsNamespace = {
  tg: {
    // --- ҳашт коди ДОМЕН ---
    "documents.errors.document_kind_unknown":
      "Чунин навъи ҳуҷҷат дар реестр нест — саҳифаро аз нав бор кунед.",
    "documents.errors.document_not_found": "Ҳуҷҷат ёфт нашуд.",
    "documents.errors.document_access_denied":
      "Ба ин навъи ҳуҷҷат дастрасӣ надоред — иҷозати навъи мушаххас лозим аст.",
    "documents.errors.document_index_stale":
      "Сатри феҳрист аз ҳуҷҷати аслӣ ақиб мондааст — саҳифаро аз нав бор кунед.",
    "documents.errors.approval_delegation_invalid": "Делегатсияи тасдиқ қабул нашуд.",
    "documents.errors.approval_delegation_cycle":
      "Занҷири делегатсия ҳалқа месозад — ҷуфти дигар интихоб кунед.",
    "documents.errors.approval_not_pending":
      "Ин супориш дигар дар ҳолати интизорӣ нест — эҳтимол касе аллакай қарор гирифт.",
    "documents.errors.approval_self_decision":
      "Муаллифи ҳуҷҷат ҳуҷҷати худро тасдиқ карда наметавонад.",
    // --- кодҳои умумии транспорт ---
    "documents.errors.stale_version":
      "Сабтро корбари дигар тағйир додааст — саҳифаро аз нав бор кунед.",
    "documents.errors.expected_version_required":
      "Версияи сабт фиристода нашуд — саҳифаро аз нав бор кунед.",
    "documents.errors.business_rule_violation":
      "Ин амал бо қоидаҳои ҷории ширкат иҷро намешавад.",
    "documents.errors.permission_denied": "Барои ин амал иҷозат надоред.",
    "documents.errors.not_found": "Сабт ёфт нашуд.",
    "documents.errors.validation_error": "Маълумот нодуруст аст.",
    "documents.errors.rate_limited": "Дархостҳо аз ҳад зиёданд — каме сабр кунед.",
    "documents.errors.unknown": "Хатои номаълум. Дархостро такрор кунед.",
  },

  ru: {
    "documents.errors.document_kind_unknown":
      "Такого типа документа нет в реестре — обновите страницу.",
    "documents.errors.document_not_found": "Документ не найден.",
    "documents.errors.document_access_denied":
      "Нет доступа к этому типу документов — нужно разрешение конкретного типа.",
    "documents.errors.document_index_stale":
      "Строка реестра отстала от исходного документа — обновите страницу.",
    "documents.errors.approval_delegation_invalid": "Делегирование согласования не принято.",
    "documents.errors.approval_delegation_cycle":
      "Цепочка делегирования образует цикл — выберите другую пару.",
    "documents.errors.approval_not_pending":
      "Задача больше не ожидает решения — вероятно, кто-то уже её обработал.",
    "documents.errors.approval_self_decision":
      "Автор документа не может утвердить собственный документ.",
    "documents.errors.stale_version":
      "Запись изменил другой пользователь — обновите страницу.",
    "documents.errors.expected_version_required":
      "Версия записи не отправлена — обновите страницу.",
    "documents.errors.business_rule_violation":
      "Действие не выполняется по текущим правилам компании.",
    "documents.errors.permission_denied": "Нет прав на это действие.",
    "documents.errors.not_found": "Запись не найдена.",
    "documents.errors.validation_error": "Данные некорректны.",
    "documents.errors.rate_limited": "Слишком много запросов — подождите немного.",
    "documents.errors.unknown": "Неизвестная ошибка. Повторите запрос.",
  },

  en: {
    "documents.errors.document_kind_unknown":
      "This document type is not in the registry — reload the page.",
    "documents.errors.document_not_found": "Document not found.",
    "documents.errors.document_access_denied":
      "No access to this document type — a type-specific permission is required.",
    "documents.errors.document_index_stale":
      "The registry row lags behind the source document — reload the page.",
    "documents.errors.approval_delegation_invalid": "The approval delegation was not accepted.",
    "documents.errors.approval_delegation_cycle":
      "The delegation chain forms a loop — pick a different pair.",
    "documents.errors.approval_not_pending":
      "This task is no longer pending — someone has probably already decided.",
    "documents.errors.approval_self_decision":
      "The author of a document cannot approve their own document.",
    "documents.errors.stale_version":
      "Another user changed this record — reload the page.",
    "documents.errors.expected_version_required":
      "The record version was not sent — reload the page.",
    "documents.errors.business_rule_violation":
      "The current company rules do not allow this action.",
    "documents.errors.permission_denied": "You have no permission for this action.",
    "documents.errors.not_found": "Record not found.",
    "documents.errors.validation_error": "The data is invalid.",
    "documents.errors.rate_limited": "Too many requests — wait a moment.",
    "documents.errors.unknown": "Unknown error. Please retry the request.",
  },
};
