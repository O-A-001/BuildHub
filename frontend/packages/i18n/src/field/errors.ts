// Матни хатоҳои BuildHub Field — `field.errors.*`.
//
// *** САРЧАШМАИ РӮЙХАТ ***
// Ин домен коди хатои ХУДРО надорад: `/field` саҳифаи нави backend намесозад,
// балки ҳамон сарҳадҳои мавҷударо аз телефон даъват мекунад. Аз ин рӯ рӯйхат
// маҳз кодҳои УМУМИИ транспорт аст — ҳамон блоки якуми
// `backend/apps/common/api/errors.py`, ки ҳар сарҳад бармегардонад.
//
// *** ЧАРО МАТНҲО НУСХАИ `documents.errors.*` НЕСТАНД ***
// Шунаванда фарқ мекунад. Дар dashboard корбар назди компютер аст ва «саҳифаро
// аз нав бор кунед» маслиҳати дуруст мебошад. Дар майдон корбар як даст дорад
// ва шабакаи ноустувор — ҳамон матн ӯро ба такрори беҳуда мебурд. Аз ин рӯ ин
// ҷо ҷумлаҳо кӯтоҳтаранд ва ҳар яке амали КОНКРЕТро номбар мекунад.
//
// `network_error` дар ин рӯйхат матни ХОСИ майдонӣ дорад: он дар dashboard
// ҳодисаи нодир аст, дар телефон бошад — ҳолати ҲАРРӮЗА.

import type { FieldNamespace } from "./types";

export const errors: FieldNamespace = {
  tg: {
    "field.errors.network_error": "Пайваст нест — дархост нарафт.",
    "field.errors.permission_denied": "Барои ин амал иҷозат надоред.",
    "field.errors.not_found": "Сабт ёфт нашуд.",
    "field.errors.validation_error": "Маълумот нодуруст аст.",
    "field.errors.stale_version": "Сабтро каси дигар тағйир дод — аз нав кушоед.",
    "field.errors.expected_version_required": "Версияи сабт нарафт — аз нав кушоед.",
    "field.errors.business_rule_violation": "Ин амал бо қоидаҳои ширкат иҷро намешавад.",
    "field.errors.rate_limited": "Дархостҳо аз ҳад зиёданд — каме сабр кунед.",
    "field.errors.service_unavailable": "Сервер ҳозир ҷавоб намедиҳад.",
    "field.errors.unknown": "Хатои номаълум. Такрор кунед.",
  },

  ru: {
    "field.errors.network_error": "Нет связи — запрос не ушёл.",
    "field.errors.permission_denied": "Нет прав на это действие.",
    "field.errors.not_found": "Запись не найдена.",
    "field.errors.validation_error": "Данные некорректны.",
    "field.errors.stale_version": "Запись изменил кто-то другой — откройте заново.",
    "field.errors.expected_version_required": "Версия записи не ушла — откройте заново.",
    "field.errors.business_rule_violation": "Действие не проходит по правилам компании.",
    "field.errors.rate_limited": "Слишком много запросов — подождите немного.",
    "field.errors.service_unavailable": "Сервер сейчас не отвечает.",
    "field.errors.unknown": "Неизвестная ошибка. Повторите.",
  },

  en: {
    "field.errors.network_error": "No connection — the request never left.",
    "field.errors.permission_denied": "You have no permission for this action.",
    "field.errors.not_found": "Record not found.",
    "field.errors.validation_error": "The data is invalid.",
    "field.errors.stale_version": "Someone else changed this record — open it again.",
    "field.errors.expected_version_required": "The record version never left — open it again.",
    "field.errors.business_rule_violation": "The company rules do not allow this action.",
    "field.errors.rate_limited": "Too many requests — wait a moment.",
    "field.errors.service_unavailable": "The server is not responding right now.",
    "field.errors.unknown": "Unknown error. Please retry.",
  },
};
