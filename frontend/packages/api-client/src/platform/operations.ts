// Амалиёти ПЛАТФОРМА — `/platform/operations/**` (Phase 17.6).
//
// *** ЧАРО ҲАФТ РОҲ ДАР ЯК ФАЙЛ ***
// Ҳамаашон ЯК дарвоза доранд (`platform.operations_view`) ва як саҳифаро
// хизмат мекунанд: ҷамъбаст → феҳристи диққат → се рӯйхати тафсилӣ →
// саломатӣ. Тақсими онҳо ба ҳафт файл ҳафт нусхаи ҳамон docstring-ро талаб
// мекард ва ҳеҷ марзи маъноӣ намесохт.
//
// *** ЧАРО `attention` `get` АСТ, НА `getList` ***
// `PlatformAttentionView` саҳифабандӣ НАДОРАД ва ин қарори ОШКОРи backend
// аст: феҳрист дар хотира сохта мешавад ва барои ҳар код бо
// `ATTENTION_FEED_LIMIT` маҳдуд мегардад. `getList` `data.results`-и ҳамеша
// `undefined` медод ва саҳифа «маълумот нест» менамуд.
//
// *** ЯГОНА АМАЛИ НАВИШТ ***
// `resolve/` — қайди «дидам ва ҳал кардам». Он сатрро ҲАЗФ НАМЕКУНАД (таърих
// худаш маълумоти амалиётист) ва такрори НАВи ҳамон хато онро дубора
// мекушояд. Идемпотент аст: тугмаи ду бор пахшшуда муаллифи қарорро иваз
// намекунад.

import type {
  Paginated,
  PlatformAttentionFeed,
  PlatformAttentionFilters,
  PlatformHealth,
  PlatformNotificationDeliveryFilters,
  PlatformNotificationDeliveryRow,
  PlatformOperationsSummary,
  PlatformTaskFailureFilters,
  PlatformTaskFailureResolveBody,
  PlatformTaskFailureRow,
  PlatformWebhookDeliveryFilters,
  PlatformWebhookDeliveryRow,
  PlatformWindowFilter,
  UUID,
} from "@buildhub/types";
import type { QueryParams } from "../index";
import { PLATFORM_OPERATIONS_ROOT, type PlatformHttp } from "./http";

/** `attention/` — филтрҳои ҳамвор; ҳар кадоми онҳо дар сервер ихтиёрист. */
function attentionQuery(filters: PlatformAttentionFilters = {}): QueryParams {
  return {
    severity: filters.severity,
    code: filters.code,
    company: filters.company,
    hours: filters.hours,
  };
}

function webhookQuery(filters: PlatformWebhookDeliveryFilters = {}): QueryParams {
  return {
    // `status`-и НАБУДА маънои «танҳо `failed` + `exhausted`»-ро дорад
    // (пешфарзи `webhook_delivery_queryset`), на «ҳама». `buildQuery` сатри
    // холиро мепартояд, пас ҳамон пешфарз кор мекунад.
    status: filters.status,
    company: filters.company,
    event_code: filters.event_code,
    endpoint: filters.endpoint,
    hours: filters.hours,
    page: filters.page,
    page_size: filters.page_size,
  };
}

function notificationQuery(filters: PlatformNotificationDeliveryFilters = {}): QueryParams {
  return {
    status: filters.status,
    channel: filters.channel,
    company: filters.company,
    provider: filters.provider,
    error_code: filters.error_code,
    hours: filters.hours,
    page: filters.page,
    page_size: filters.page_size,
  };
}

function taskFailureQuery(filters: PlatformTaskFailureFilters = {}): QueryParams {
  return {
    // Танҳо `true` маъно дорад: ҳам набуда ва ҳам `false` дар backend
    // «танҳо КУШОДА» мешаванд (`_as_bool` -> ҳар ду шоха як хел).
    resolved: filters.resolved,
    task_name: filters.task_name,
    queue: filters.queue,
    q: filters.q,
    page: filters.page,
    page_size: filters.page_size,
  };
}

export function createPlatformOperationsApi(http: PlatformHttp) {
  return {
    /**
     * `GET /platform/operations/?hours=` — панҷ гурӯҳи рақам.
     *
     * `get`, на `getList`: view объекти оддӣ бармегардонад.
     */
    summary(filters: PlatformWindowFilter = {}): Promise<PlatformOperationsSummary> {
      return http.get<PlatformOperationsSummary>(PLATFORM_OPERATIONS_ROOT, {
        hours: filters.hours,
      });
    },

    /**
     * `GET …/operations/attention/` — феҳристи cross-tenant БЕ саҳифабандӣ.
     *
     * Ҷавоб `row_limit_per_code`-ро дар бар мегирад ва даъваткунанда БОЯД
     * онро нишон диҳад: `total` шумораи сатрҳои БАРГАРДОНИДАШУДА аст, на
     * ҷамъи воқеӣ.
     */
    attention(filters: PlatformAttentionFilters = {}): Promise<PlatformAttentionFeed> {
      return http.get<PlatformAttentionFeed>(
        `${PLATFORM_OPERATIONS_ROOT}attention/`,
        attentionQuery(filters)
      );
    },

    /** `GET …/operations/webhook-deliveries/` — саҳифавӣ. */
    webhookDeliveries(
      filters: PlatformWebhookDeliveryFilters = {}
    ): Promise<Paginated<PlatformWebhookDeliveryRow>> {
      return http.getList<PlatformWebhookDeliveryRow>(
        `${PLATFORM_OPERATIONS_ROOT}webhook-deliveries/`,
        webhookQuery(filters)
      );
    },

    /** `GET …/operations/notification-deliveries/` — саҳифавӣ. */
    notificationDeliveries(
      filters: PlatformNotificationDeliveryFilters = {}
    ): Promise<Paginated<PlatformNotificationDeliveryRow>> {
      return http.getList<PlatformNotificationDeliveryRow>(
        `${PLATFORM_OPERATIONS_ROOT}notification-deliveries/`,
        notificationQuery(filters)
      );
    },

    /** `GET …/operations/task-failures/` — пешфарз танҳо КУШОДА. */
    taskFailures(
      filters: PlatformTaskFailureFilters = {}
    ): Promise<Paginated<PlatformTaskFailureRow>> {
      return http.getList<PlatformTaskFailureRow>(
        `${PLATFORM_OPERATIONS_ROOT}task-failures/`,
        taskFailureQuery(filters)
      );
    },

    /** `POST …/operations/task-failures/{id}/resolve/` — сатри ҳамон нокомӣ. */
    resolveTaskFailure(
      failureId: UUID,
      body: PlatformTaskFailureResolveBody = {}
    ): Promise<PlatformTaskFailureRow> {
      return http.post<PlatformTaskFailureRow>(
        `${PLATFORM_OPERATIONS_ROOT}task-failures/${failureId}/resolve/`,
        body
      );
    },

    /**
     * `GET …/operations/health/` — ченкунии ЗИНДА, ҳеҷ чиз кэш намешавад.
     *
     * Ин даъват СУСТ аст (ping-и worker ва `head_bucket`-и анбор) ва он
     * қасдан: рақами кэшшуда дар саҳифаи саломатӣ маънои «дақиқаи пеш ҳама
     * хуб буд»-ро дорад ва маҳз он лаҳза, ки лозим мешавад, хатост. Аз ин рӯ
     * даъваткунанда онро ҷудо аз ҷамъбаст мезанад ва тугмаи «Аз нав санҷидан»
     * медиҳад, на `setInterval`.
     */
    health(): Promise<PlatformHealth> {
      return http.get<PlatformHealth>(`${PLATFORM_OPERATIONS_ROOT}health/`);
    },
  };
}

export type PlatformOperationsApi = ReturnType<typeof createPlatformOperationsApi>;
