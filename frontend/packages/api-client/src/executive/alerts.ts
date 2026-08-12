// Огоҳӣ ва қоидаҳои он (Phase 10.6).
//
// Роҳҳо: `router.register("alert-rules", …)`, `router.register("alerts", …)`
// ва роҳи СОБИТи `alert-metrics/`.
//
// Хониш `executive.view`, навиштан `executive.manage_alerts`.
//
// *** ЧАРО ОГОҲӢ `update` НАДОРАД ***
// `ExecutiveAlertViewSet.http_method_names` `patch`/`put`-ро УМУМАН эълон
// намекунад: ҳолат танҳо аз `acknowledge`/`assign`/`transition`/`resolve`/
// `dismiss` ҳаракат мекунад. Методи `update` дар мизоҷ маънои «405-и хомӯш»
// -ро дошт, бинобар ин он ин ҷо НЕСТ.
//
// *** ЧАРО `metrics()` ҶУДО АСТ, НА ҚИСМИ `rules` ***
// `alert-metrics/` рӯйхати САФЕДи §111 аст ва конструктори қоида БЕ он кор
// карда наметавонад: вуруди озоди `metric` қоидаи хомӯшона намекорро месохт.
// Ҷудо будани он ошкоро мегӯяд, ки ин манбаи РЕЕСТР аст, на CRUD.

import type {
  ExecutiveAlert,
  ExecutiveAlertAcknowledgeBody,
  ExecutiveAlertAssignBody,
  ExecutiveAlertDismissBody,
  ExecutiveAlertEvaluateResult,
  ExecutiveAlertFilters,
  ExecutiveAlertMetric,
  ExecutiveAlertResolveBody,
  ExecutiveAlertRule,
  ExecutiveAlertRuleFilters,
  ExecutiveAlertRuleWriteBody,
  ExecutiveAlertTransitionBody,
  ExecutiveManualAlertBody,
  UUID,
} from "@buildhub/types";
import type { QueryParams } from "../index";
import { EXECUTIVE_ROOT, type ExecutiveHttp } from "./http";

const RULES = `${EXECUTIVE_ROOT}alert-rules/`;
const ALERTS = `${EXECUTIVE_ROOT}alerts/`;
const METRICS = `${EXECUTIVE_ROOT}alert-metrics/`;

export function createExecutiveAlertRulesApi(http: ExecutiveHttp) {
  return {
    /**
     * `GET /executive/alert-metrics/` — РӮЙХАТИ САФЕДи метрикаҳо (§111).
     *
     * Ҷавоб саҳифабандӣ НАДОРАД: реестр дар КОД аст ва андозаи он собит.
     */
    metrics: () => http.get<ExecutiveAlertMetric[]>(METRICS),

    list: (params?: ExecutiveAlertRuleFilters) =>
      http.getList<ExecutiveAlertRule>(RULES, params as QueryParams | undefined),

    retrieve: (id: UUID) => http.get<ExecutiveAlertRule>(`${RULES}${id}/`),

    create: (body: ExecutiveAlertRuleWriteBody) => http.post<ExecutiveAlertRule>(RULES, body),

    update: (id: UUID, body: Partial<ExecutiveAlertRuleWriteBody>, expectedVersion: number) =>
      http.patch<ExecutiveAlertRule>(`${RULES}${id}/`, http.withVersion(body, expectedVersion)),

    /** `DELETE /executive/alert-rules/{id}/` — ҳазфи НАРМ (204). */
    remove: (id: UUID) => http.del(`${RULES}${id}/`),
  };
}

export type ExecutiveAlertRulesApi = ReturnType<typeof createExecutiveAlertRulesApi>;

export function createExecutiveAlertsApi(http: ExecutiveHttp) {
  return {
    list: (params?: ExecutiveAlertFilters) =>
      http.getList<ExecutiveAlert>(ALERTS, params as QueryParams | undefined),

    retrieve: (id: UUID) => http.get<ExecutiveAlert>(`${ALERTS}${id}/`),

    /** `POST /executive/alerts/` — огоҳии ДАСТӢ; `source_*` ҳатмӣ (§132). */
    create: (body: ExecutiveManualAlertBody) => http.post<ExecutiveAlert>(ALERTS, body),

    /** `DELETE /executive/alerts/{id}/` — 204. */
    remove: (id: UUID) => http.del(`${ALERTS}${id}/`),

    /** `POST …/{id}/acknowledge/` — «ман инро дидам»; такрори ҳамон корбар idempotent. */
    acknowledge: (id: UUID, body: ExecutiveAlertAcknowledgeBody = {}) =>
      http.post<ExecutiveAlert>(`${ALERTS}${id}/acknowledge/`, body),

    /** `POST …/{id}/assign/` — манбаи бахши «интизори қарори ман» (§68). */
    assign: (id: UUID, body: ExecutiveAlertAssignBody) =>
      http.post<ExecutiveAlert>(`${ALERTS}${id}/assign/`, body),

    /** `POST …/{id}/transition/` — гузариши ҳолат аз рӯи матритса. */
    transition: (id: UUID, body: ExecutiveAlertTransitionBody) =>
      http.post<ExecutiveAlert>(`${ALERTS}${id}/transition/`, body),

    /**
     * `POST …/{id}/resolve/`.
     *
     * Такрор → 409 `alert_already_resolved` (на 200-и idempotent): «ман инро
     * ҳал кардам» қарори одам аст ва ду қарор бо ду сабаб набояд якеро гум
     * кунад. UI бояд ҳамон 409-ро ҳамчун паёми ФАҲМО нишон диҳад.
     */
    resolve: (id: UUID, body: ExecutiveAlertResolveBody = {}) =>
      http.post<ExecutiveAlert>(`${ALERTS}${id}/resolve/`, body),

    /**
     * `POST …/{id}/dismiss/` — САБАБ ҲАТМИСТ.
     *
     * Типи бадан `reason`-ро ИХТИЁРӢ эълон намекунад: бе он «рад» ҳазфи
     * хомӯш мешуд ва сервер 422 медиҳад.
     */
    dismiss: (id: UUID, body: ExecutiveAlertDismissBody) =>
      http.post<ExecutiveAlert>(`${ALERTS}${id}/dismiss/`, body),

    /**
     * `POST /executive/alerts/evaluate/` — муҳаррикро ФАВРАН меронад.
     *
     * ИДЕМПОТЕНТӢ; ҳамон функсияи Celery. Роҳбар пас аз сохтани қоида
     * натиҷаро дарҳол мебинад, на баъди як соат.
     */
    evaluate: () => http.post<ExecutiveAlertEvaluateResult>(`${ALERTS}evaluate/`),
  };
}

export type ExecutiveAlertsApi = ReturnType<typeof createExecutiveAlertsApi>;
